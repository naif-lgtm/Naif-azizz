'use strict';

const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const {
  TICK_HZ,
  BROADCAST_EVERY,
  RECONNECT_MS,
  ROOM_IDLE_MS,
  MODES,
  STYLES,
  SKINS,
  DIFFICULTIES,
  HUMAN_COUNT,
  clampLevel,
} = require('./src/constants');
const {
  createGame,
  tickGame,
  serializeGame,
  setPaddleTarget,
  restartGame,
} = require('./src/engine');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingInterval: 8000,
  pingTimeout: 20000,
  cors: { origin: false },
});

app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  maxAge: 0,
  setHeaders(res) {
    res.setHeader('Cache-Control', 'no-cache');
  },
}));

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const rooms = new Map();
const sockets = new Map();

function now() {
  return Date.now();
}

function token() {
  return crypto.randomBytes(12).toString('hex');
}

function makeCode() {
  for (let i = 0; i < 80; i += 1) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

function sanitizeChoice(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function publicPlayer(player) {
  return {
    id: player.id,
    slot: player.slot,
    name: player.name,
    connected: player.connected,
    host: player.host,
    rematch: player.rematch,
  };
}

function publicRoom(room) {
  return {
    code: room.code,
    mode: room.mode,
    style: room.style,
    skin: room.skin,
    difficulty: room.difficulty,
    level: room.level,
    autoLevel: room.autoLevel,
    status: room.status,
    needed: HUMAN_COUNT[room.mode],
    hostId: room.hostId,
    paused: Boolean(room.paused),
    pauseReason: room.pauseReason || null,
    players: room.players.map(publicPlayer),
    winner: room.game ? room.game.winner : null,
    winReason: room.game ? room.game.winReason : null,
  };
}

function emitRoom(room) {
  io.to(room.code).emit('room', publicRoom(room));
}

function emitState(room) {
  if (!room.game) return;
  io.to(room.code).emit('state', serializeGame(room.game));
}

function connectedHumans(room) {
  return room.players.filter((p) => p.connected);
}

function findPlayer(room, socketId) {
  return room.players.find((p) => p.socketId === socketId);
}

function nextSlot(room) {
  const used = new Set(room.players.map((p) => p.slot));
  const max = HUMAN_COUNT[room.mode];
  for (let i = 0; i < max; i += 1) {
    if (!used.has(i)) return i;
  }
  return -1;
}

function defaultName(slot) {
  return `لاعب ${slot + 1}`;
}

function attachSocket(socket, room, player) {
  socket.join(room.code);
  socket.data.roomCode = room.code;
  socket.data.playerId = player.id;
  player.socketId = socket.id;
  player.connected = true;
  player.disconnectedAt = 0;
  sockets.set(socket.id, { roomCode: room.code, playerId: player.id });
}

function leaveRoom(socket, { silent } = {}) {
  const meta = sockets.get(socket.id);
  if (!meta) return;
  const room = rooms.get(meta.roomCode);
  sockets.delete(socket.id);
  socket.leave(meta.roomCode);
  socket.data.roomCode = null;
  socket.data.playerId = null;
  if (!room) return;

  const player = room.players.find((p) => p.id === meta.playerId);
  if (!player) return;

  if (room.status === 'lobby' || room.mode === '1cpu') {
    room.players = room.players.filter((p) => p.id !== player.id);
    if (room.players.length === 0) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === player.id) {
      room.hostId = room.players[0].id;
      room.players[0].host = true;
    }
    if (!silent) emitRoom(room);
    return;
  }

  player.connected = false;
  player.socketId = null;
  player.disconnectedAt = now();
  room.paused = true;
  room.pauseReason = 'disconnect';
  room.pausedAt = now();
  if (!silent) {
    emitRoom(room);
    io.to(room.code).emit('notice', {
      type: 'disconnect',
      message: 'انقطع اتصال أحد الأصدقاء. ننتظره قليلاً…',
    });
  }
}

function closeRoom(room, message) {
  io.to(room.code).emit('notice', { type: 'closed', message: message || 'أُغلقت الغرفة.' });
  io.to(room.code).emit('room', null);
  for (const player of room.players) {
    if (player.socketId) {
      const sock = io.sockets.sockets.get(player.socketId);
      if (sock) {
        sock.leave(room.code);
        sock.data.roomCode = null;
        sock.data.playerId = null;
      }
      sockets.delete(player.socketId);
    }
  }
  rooms.delete(room.code);
}

function maybeResume(room) {
  if (!room.paused) return;
  const missing = room.players.filter((p) => !p.connected);
  if (missing.length === 0) {
    room.paused = false;
    room.pauseReason = null;
    emitRoom(room);
    io.to(room.code).emit('notice', { type: 'resume', message: 'عاد الصديق! نكمل اللعب.' });
  }
}

function startMatch(room) {
  room.status = 'playing';
  room.paused = false;
  room.pauseReason = null;
  room.game = createGame({
    mode: room.mode,
    style: room.style,
    skin: room.skin,
    difficulty: room.difficulty,
    level: room.level,
    autoLevel: room.autoLevel,
  });
  for (const p of room.players) p.rematch = false;
  emitRoom(room);
  emitState(room);
}

function createRoomFor(socket, payload, { solo } = {}) {
  const mode = sanitizeChoice(payload.mode, MODES, '1v1');
  const style = sanitizeChoice(payload.style, STYLES, 'challenge');
  const skin = sanitizeChoice(payload.skin, SKINS, 'smile');
  const difficulty = sanitizeChoice(payload.difficulty, DIFFICULTIES, 'medium');
  const level = clampLevel(payload.level);
  const autoLevel = payload.autoLevel === false ? false : true;
  const code = solo ? `S${socket.id.slice(0, 7)}` : makeCode();
  const player = {
    id: token(),
    token: token(),
    socketId: socket.id,
    slot: 0,
    name: defaultName(0),
    connected: true,
    host: true,
    rematch: false,
    disconnectedAt: 0,
  };
  const room = {
    code,
    mode: solo ? '1cpu' : mode,
    style,
    skin,
    difficulty,
    level,
    autoLevel,
    status: 'lobby',
    hostId: player.id,
    players: [player],
    game: null,
    paused: false,
    pauseReason: null,
    pausedAt: 0,
    createdAt: now(),
    touchedAt: now(),
    tick: 0,
    solo: Boolean(solo),
  };
  rooms.set(code, room);
  attachSocket(socket, room, player);
  if (solo) startMatch(room);
  return { room, player };
}

io.on('connection', (socket) => {
  socket.data.roomCode = null;
  socket.data.playerId = null;

  socket.on('createRoom', (payload = {}, ack) => {
    try {
      leaveRoom(socket, { silent: true });
      const { room, player } = createRoomFor(socket, payload, { solo: false });
      const reply = { ok: true, code: room.code, token: player.token, playerId: player.id, slot: player.slot, room: publicRoom(room) };
      if (typeof ack === 'function') ack(reply);
      emitRoom(room);
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: 'تعذّر إنشاء الغرفة.' });
    }
  });

  socket.on('startSolo', (payload = {}, ack) => {
    try {
      leaveRoom(socket, { silent: true });
      const { room, player } = createRoomFor(socket, { ...payload, mode: '1cpu' }, { solo: true });
      const reply = { ok: true, code: room.code, token: player.token, playerId: player.id, slot: player.slot, room: publicRoom(room) };
      if (typeof ack === 'function') ack(reply);
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: 'تعذّر بدء اللعب.' });
    }
  });

  socket.on('joinRoom', (payload = {}, ack) => {
    const code = String(payload.code || '').replace(/\D/g, '').slice(0, 4);
    const room = rooms.get(code);
    if (!room || room.solo) {
      if (typeof ack === 'function') ack({ ok: false, error: 'لا توجد غرفة بهذا الرمز.' });
      return;
    }
    if (room.status !== 'lobby') {
      if (typeof ack === 'function') ack({ ok: false, error: 'اللعب بدأ في هذه الغرفة.' });
      return;
    }
    if (room.players.length >= HUMAN_COUNT[room.mode]) {
      if (typeof ack === 'function') ack({ ok: false, error: 'الغرفة ممتلئة.' });
      return;
    }
    leaveRoom(socket, { silent: true });
    const slot = nextSlot(room);
    const player = {
      id: token(),
      token: token(),
      socketId: socket.id,
      slot,
      name: defaultName(slot),
      connected: true,
      host: false,
      rematch: false,
      disconnectedAt: 0,
    };
    room.players.push(player);
    room.touchedAt = now();
    attachSocket(socket, room, player);
    const reply = { ok: true, code: room.code, token: player.token, playerId: player.id, slot: player.slot, room: publicRoom(room) };
    if (typeof ack === 'function') ack(reply);
    emitRoom(room);
  });

  socket.on('rejoin', (payload = {}, ack) => {
    const code = String(payload.code || '');
    const room = rooms.get(code);
    const player = room && room.players.find((p) => p.token === payload.token);
    if (!room || !player) {
      if (typeof ack === 'function') ack({ ok: false, error: 'تعذّرت العودة إلى الغرفة.' });
      return;
    }
    attachSocket(socket, room, player);
    room.touchedAt = now();
    maybeResume(room);
    if (typeof ack === 'function') {
      ack({
        ok: true,
        code: room.code,
        token: player.token,
        playerId: player.id,
        slot: player.slot,
        room: publicRoom(room),
        state: serializeGame(room.game),
      });
    }
    emitRoom(room);
    emitState(room);
  });

  socket.on('configure', (payload = {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.status !== 'lobby') return;
    const player = findPlayer(room, socket.id);
    if (!player || player.id !== room.hostId) return;
    if (payload.style) room.style = sanitizeChoice(payload.style, STYLES, room.style);
    if (payload.skin) room.skin = sanitizeChoice(payload.skin, SKINS, room.skin);
    if (payload.difficulty) room.difficulty = sanitizeChoice(payload.difficulty, DIFFICULTIES, room.difficulty);
    if (payload.level != null) room.level = clampLevel(payload.level);
    if (payload.autoLevel === true || payload.autoLevel === false) room.autoLevel = payload.autoLevel;
    room.touchedAt = now();
    emitRoom(room);
  });

  socket.on('startGame', (_payload, ack) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'لست داخل غرفة.' });
      return;
    }
    const player = findPlayer(room, socket.id);
    if (!player || player.id !== room.hostId) {
      if (typeof ack === 'function') ack({ ok: false, error: 'المضيف فقط يبدأ اللعب.' });
      return;
    }
    if (room.players.filter((p) => p.connected).length < HUMAN_COUNT[room.mode]) {
      if (typeof ack === 'function') ack({ ok: false, error: 'ننتظر اكتمال اللاعبين.' });
      return;
    }
    startMatch(room);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('paddle', (payload = {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !room.game || room.paused) return;
    const player = findPlayer(room, socket.id);
    if (!player || !player.connected) return;
    const x = Number(payload.x);
    if (!Number.isFinite(x)) return;
    setPaddleTarget(room.game, player.slot, x);
    room.touchedAt = now();
  });

  socket.on('restart', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !room.game) return;
    const player = findPlayer(room, socket.id);
    if (!player) return;
    if (room.mode !== '1cpu' && player.id !== room.hostId) return;
    restartGame(room);
    room.paused = false;
    emitRoom(room);
    emitState(room);
  });

  socket.on('rematch', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !room.game || room.game.status !== 'ended') return;
    const player = findPlayer(room, socket.id);
    if (!player) return;
    player.rematch = true;
    const humans = room.players.filter((p) => p.connected);
    if (humans.length && humans.every((p) => p.rematch)) {
      restartGame(room);
      emitRoom(room);
      emitState(room);
      return;
    }
    emitRoom(room);
  });

  socket.on('leaveRoom', () => {
    leaveRoom(socket);
  });

  socket.on('disconnect', () => {
    leaveRoom(socket);
  });
});

const dt = 1 / TICK_HZ;
setInterval(() => {
  const t = now();
  for (const room of rooms.values()) {
    if (t - room.touchedAt > ROOM_IDLE_MS && room.status === 'lobby') {
      closeRoom(room, 'انتهت مهلة الغرفة.');
      continue;
    }

    if (room.paused && room.pauseReason === 'disconnect') {
      const expired = room.players.filter((p) => !p.connected && t - p.disconnectedAt > RECONNECT_MS);
      if (expired.length) {
        if (connectedHumans(room).length === 0) {
          closeRoom(room, 'خرج جميع اللاعبين.');
          continue;
        }
        for (const player of expired) {
          const paddle = room.game && room.game.paddles.find((p) => p.slot === player.slot);
          if (paddle) paddle.ai = true;
          room.players = room.players.filter((p) => p.id !== player.id);
        }
        if (room.players.length && !room.players.some((p) => p.id === room.hostId)) {
          room.hostId = room.players[0].id;
          room.players[0].host = true;
        }
        room.paused = false;
        room.pauseReason = null;
        emitRoom(room);
        io.to(room.code).emit('notice', {
          type: 'ai',
          message: 'أكمل الحاسوب مكان اللاعب الذي خرج.',
        });
      }
    }

    if (!room.game || room.status !== 'playing' || room.paused) continue;
    tickGame(room.game, dt);
    room.tick += 1;
    if (room.game.status === 'ended') {
      room.status = 'ended';
      emitRoom(room);
    }
    if (room.tick % BROADCAST_EVERY === 0 || room.game.status === 'ended') {
      emitState(room);
    }
  }
}, 1000 / TICK_HZ);

server.listen(PORT, HOST, () => {
  console.log(`Abdulaziz paddle game listening on http://${HOST}:${PORT}`);
});

function shutdown(signal) {
  console.log(`Shutting down (${signal})`);
  io.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = { app, server, io, rooms };
