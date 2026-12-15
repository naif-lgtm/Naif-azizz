import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const WIN_SCORE = 3;
const REVEAL_MS = 3000;
const EMPTY_TTL_MS = 15 * 60 * 1000;
const MAX_ROOMS = 500;

const MESSAGES = {
  full: 'الغرفة مليانة',
  not_found: 'ما لقينا الغرفة',
  name: 'اكتب اسمك',
  bad_code: 'الكود ٤ أرقام',
  busy: 'الغرف مليانة، حاول بعد شوي',
};

const MOVES = new Set(['rock', 'paper', 'scissors']);
const rooms = new Map();

function beats(a, b) {
  return (
    (a === 'rock' && b === 'scissors') ||
    (a === 'paper' && b === 'rock') ||
    (a === 'scissors' && b === 'paper')
  );
}

function sanitizeName(name) {
  if (typeof name !== 'string') return '';
  const cleaned = name.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(cleaned).slice(0, 16).join('');
}

function normalizeCode(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return '';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const mapped = String(input).trim().replace(/[٠-٩]/g, (digit) => String(arabic.indexOf(digit)));
  const digits = mapped.replace(/\D/g, '');
  return /^\d{4}$/.test(digits) ? digits : '';
}

function newCode() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return null;
}

function makePlayer(name, socketId) {
  return {
    token: randomBytes(18).toString('hex'),
    name,
    score: 0,
    choice: null,
    connected: true,
    socketId,
  };
}

function makeRoom(code, host) {
  return {
    code,
    players: [host, null],
    phase: 'wait',
    round: 1,
    roundResult: null,
    winnerSlot: null,
    timer: null,
    emptySince: null,
  };
}

function payloadOf(body) {
  return body && typeof body === 'object' ? body : {};
}

function clearTimer(room) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function refreshEmpty(room) {
  const anyone = room.players.some((player) => player && player.connected);
  if (anyone) room.emptySince = null;
  else if (!room.emptySince) room.emptySince = Date.now();
}

function viewFor(room, me) {
  const yourSlot = room.players.findIndex((player) => player && player.token === me.token);
  const showChoices = room.phase === 'reveal' || room.phase === 'done';
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    target: WIN_SCORE,
    revealMs: REVEAL_MS,
    yourSlot,
    token: me.token,
    winnerSlot: room.phase === 'done' ? room.winnerSlot : null,
    roundResult: showChoices ? room.roundResult : null,
    players: room.players.map((player, slot) => {
      if (!player) return { slot, empty: true };
      const isYou = player.token === me.token;
      return {
        slot,
        empty: false,
        name: player.name,
        score: player.score,
        connected: player.connected,
        isYou,
        picked: Boolean(player.choice),
        choice: isYou || showChoices ? player.choice : null,
      };
    }),
  };
}

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.get('/health', (_req, res) => {
  res.json({ ok: true });
});
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res) {
    res.setHeader('Cache-Control', 'no-cache');
  },
}));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  pingInterval: 5000,
  pingTimeout: 10000,
});

function broadcast(room) {
  if (!rooms.has(room.code)) return;
  for (const player of room.players) {
    if (!player?.connected || !player.socketId) continue;
    io.to(player.socketId).emit('state', viewFor(room, player));
  }
}

function finishReveal(room) {
  room.timer = null;
  if (!rooms.has(room.code)) return;
  const winnerSlot = room.players.findIndex((player) => player && player.score >= WIN_SCORE);
  for (const player of room.players) {
    if (player) player.choice = null;
  }
  if (winnerSlot >= 0) {
    room.phase = 'done';
    room.winnerSlot = winnerSlot;
  } else {
    room.round += 1;
    room.roundResult = null;
    room.winnerSlot = null;
    const bothConnected = room.players.every((player) => player && player.connected);
    room.phase = bothConnected ? 'play' : 'wait';
  }
  refreshEmpty(room);
  broadcast(room);
}

function resolveRound(room) {
  if (!rooms.has(room.code)) return;
  if (room.phase === 'reveal' || room.phase === 'done') return;
  const first = room.players[0];
  const second = room.players[1];
  if (!first?.choice || !second?.choice) return;

  let winnerSlot = null;
  if (first.choice !== second.choice) {
    if (beats(first.choice, second.choice)) {
      first.score += 1;
      winnerSlot = 0;
    } else {
      second.score += 1;
      winnerSlot = 1;
    }
  }

  room.roundResult = {
    choices: [first.choice, second.choice],
    winnerSlot,
    revealMs: REVEAL_MS,
  };
  room.phase = 'reveal';
  clearTimer(room);
  room.timer = setTimeout(() => finishReveal(room), REVEAL_MS);
  refreshEmpty(room);
  broadcast(room);
}

function presence(room) {
  if (!room || !rooms.has(room.code)) return;
  if (room.players.every((player) => !player)) {
    clearTimer(room);
    rooms.delete(room.code);
    console.log(`room ${room.code} closed`);
    return;
  }

  refreshEmpty(room);
  const seated = room.players.filter(Boolean).length;
  if (seated < 2) {
    clearTimer(room);
    room.phase = 'wait';
    for (const player of room.players) {
      if (player) player.choice = null;
    }
    broadcast(room);
    return;
  }

  if (room.phase === 'reveal' || room.phase === 'done') {
    broadcast(room);
    return;
  }

  const bothConnected = room.players.every((player) => player && player.connected);
  if (!bothConnected) {
    for (const player of room.players) {
      if (player) player.choice = null;
    }
    room.phase = 'wait';
    broadcast(room);
    return;
  }

  if (room.players.every((player) => player && player.choice)) {
    resolveRound(room);
    return;
  }

  room.phase = 'play';
  broadcast(room);
}

function sendError(socket, reason) {
  socket.emit('joinError', {
    reason,
    message: MESSAGES[reason] || 'صار شيء غلط',
  });
}

function welcome(socket, player, room) {
  socket.emit('welcome', {
    code: room.code,
    token: player.token,
    name: player.name,
  });
}

function bindPlayer(socket, room, player) {
  const previousId = player.socketId;
  if (previousId && previousId !== socket.id) {
    const previous = io.sockets.sockets.get(previousId);
    if (previous) {
      previous.data.roomCode = undefined;
      previous.data.token = undefined;
      previous.leave(room.code);
      previous.emit('replaced');
    }
  }
  player.socketId = socket.id;
  player.connected = true;
  socket.data.roomCode = room.code;
  socket.data.token = player.token;
  socket.join(room.code);
}

function detach(socket) {
  const code = socket.data.roomCode;
  const token = socket.data.token;
  if (!code || !token) return;
  const room = rooms.get(code);
  socket.data.roomCode = undefined;
  socket.data.token = undefined;
  socket.leave(code);
  if (!room) return;
  const player = room.players.find((item) => item && item.token === token && item.socketId === socket.id);
  if (!player) return;
  player.connected = false;
  player.socketId = null;
  presence(room);
}

function playerOf(socket) {
  const room = rooms.get(socket.data.roomCode);
  if (!room || !socket.data.token) return null;
  const player = room.players.find((item) => item && item.token === socket.data.token);
  if (!player || player.socketId !== socket.id) return null;
  return { room, player };
}

function resetScores(room) {
  clearTimer(room);
  room.round = 1;
  room.roundResult = null;
  room.winnerSlot = null;
  room.phase = 'wait';
  for (const player of room.players) {
    if (!player) continue;
    player.score = 0;
    player.choice = null;
  }
}

io.on('connection', (socket) => {
  socket.on('createRoom', (body) => {
    try {
      const name = sanitizeName(payloadOf(body).name);
      if (!name) return sendError(socket, 'name');
      if (rooms.size >= MAX_ROOMS) return sendError(socket, 'busy');
      detach(socket);
      const code = newCode();
      if (!code) return sendError(socket, 'busy');
      const player = makePlayer(name, socket.id);
      const room = makeRoom(code, player);
      rooms.set(code, room);
      bindPlayer(socket, room, player);
      welcome(socket, player, room);
      presence(room);
      console.log(`room ${code} created`);
    } catch (error) {
      console.error(error);
    }
  });

  socket.on('joinRoom', (body) => {
    try {
      const payload = payloadOf(body);
      const name = sanitizeName(payload.name);
      if (!name) return sendError(socket, 'name');
      const code = normalizeCode(payload.code || '');
      if (!code) return sendError(socket, 'bad_code');
      const room = rooms.get(code);
      if (!room) return sendError(socket, 'not_found');

      const already = room.players.find((player) => player && socket.data.token && player.token === socket.data.token);
      if (already) {
        bindPlayer(socket, room, already);
        welcome(socket, already, room);
        presence(room);
        return;
      }

      if (!room.players.some((player) => !player)) return sendError(socket, 'full');
      detach(socket);
      if (!rooms.has(code)) return sendError(socket, 'not_found');
      if (!room.players.some((player) => !player)) return sendError(socket, 'full');

      const slot = room.players.findIndex((player) => !player);
      const player = makePlayer(name, socket.id);
      room.players[slot] = player;
      resetScores(room);
      bindPlayer(socket, room, player);
      welcome(socket, player, room);
      presence(room);
      console.log(`room ${code} joined`);
    } catch (error) {
      console.error(error);
    }
  });

  socket.on('rejoin', (body) => {
    try {
      const payload = payloadOf(body);
      const code = normalizeCode(String(payload.code || ''));
      const token = typeof payload.token === 'string' ? payload.token : '';
      if (!code || !token) return sendError(socket, 'not_found');
      const room = rooms.get(code);
      if (!room) return sendError(socket, 'not_found');
      const player = room.players.find((item) => item && item.token === token);
      if (!player) return sendError(socket, 'not_found');
      if (socket.data.roomCode && (socket.data.roomCode !== code || socket.data.token !== token)) {
        detach(socket);
      }
      bindPlayer(socket, room, player);
      welcome(socket, player, room);
      presence(room);
    } catch (error) {
      console.error(error);
    }
  });

  socket.on('choose', (body) => {
    try {
      const found = playerOf(socket);
      if (!found) return;
      const { room, player } = found;
      const choice = payloadOf(body).choice;
      if (!MOVES.has(choice)) return;
      if (player.choice) return;
      if (room.phase !== 'play') return;
      if (!room.players.every((item) => item && item.connected)) return;
      player.choice = choice;
      if (room.players.every((item) => item && item.choice)) resolveRound(room);
      else broadcast(room);
    } catch (error) {
      console.error(error);
    }
  });

  socket.on('rematch', () => {
    try {
      const found = playerOf(socket);
      if (!found) return;
      if (found.room.phase !== 'done') return;
      resetScores(found.room);
      presence(found.room);
    } catch (error) {
      console.error(error);
    }
  });

  socket.on('leave', () => {
    try {
      const found = playerOf(socket);
      if (found) {
        const { room, player } = found;
        const index = room.players.findIndex((item) => item && item.token === player.token);
        if (index >= 0) room.players[index] = null;
        socket.data.roomCode = undefined;
        socket.data.token = undefined;
        socket.leave(room.code);
        resetScores(room);
        presence(room);
      }
      socket.emit('left');
    } catch (error) {
      console.error(error);
      socket.emit('left');
    }
  });

  socket.on('disconnect', () => {
    try {
      detach(socket);
    } catch (error) {
      console.error(error);
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.emptySince && now - room.emptySince > EMPTY_TTL_MS) {
      clearTimer(room);
      rooms.delete(code);
      console.log(`room ${code} expired`);
    }
  }
}, 30_000).unref();

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`حجرة ورقة مقص on http://localhost:${PORT}`);
});

function shutdown() {
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 800).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
