'use strict';

const STORAGE_KEY = 'hjm-session-v1';
const DIGIT_WORDS = ['صفر', 'واحد', 'اثنين', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const MOVE_INFO = {
  rock: { label: 'حجرة', emoji: '🪨' },
  paper: { label: 'ورقة', emoji: '📄' },
  scissors: { label: 'مقص', emoji: '✂️' },
};
const MOVE_ORDER = ['rock', 'paper', 'scissors'];

const $ = (id) => document.getElementById(id);

let mode = 'home';
let state = null;
let recovering = false;
let autoRejoin = false;
let takenOver = false;
let netOn = false;
let pending = false;
let pendingTimer = 0;
let soundOn = localStorage.getItem('hjm-sound') === '1';
let homeNote = '';
let createError = '';
let joinError = '';
let lastSig = '';
let lastPhase = null;
let resetArmed = false;
let suppressState = false;
let confettiFrame = 0;
let audioCtx = null;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function digitsOnly(input) {
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return String(input || '')
    .replace(/[٠-٩]/g, (digit) => String(arabic.indexOf(digit)))
    .replace(/\D/g, '');
}

function normalizeCode(input) {
  const digits = digitsOnly(input);
  return /^\d{4}$/.test(digits) ? digits : '';
}

function loadSession() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed.code !== 'string' || typeof parsed.token !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEY);
}

function starString(score, target) {
  const goal = target || 3;
  const full = Math.max(0, Math.min(Number(score) || 0, goal));
  return `${'★'.repeat(full)}${'☆'.repeat(goal - full)}`;
}

function showOnly(id) {
  for (const view of document.querySelectorAll('[data-view]')) {
    view.hidden = view.id !== id;
  }
}

function currentView() {
  if (recovering && !state) return 'view-recover';
  if (mode === 'create') return 'view-create';
  if (mode === 'join') return 'view-join';
  if (mode === 'room') return 'view-room';
  return 'view-home';
}

function signature(next) {
  return JSON.stringify({
    phase: next.phase,
    round: next.round,
    code: next.code,
    yourSlot: next.yourSlot,
    winnerSlot: next.winnerSlot,
    result: next.roundResult,
    players: next.players.map((player) => (
      player.empty
        ? null
        : {
          name: player.name,
          score: player.score,
          connected: player.connected,
          picked: player.picked,
          choice: player.choice,
          isYou: player.isYou,
        }
    )),
  });
}

function render() {
  document.body.dataset.mode = mode === 'room' && state ? 'room' : mode;
  document.body.dataset.phase = state?.phase || '';
  showOnly(currentView());

  const note = $('home-note');
  note.textContent = homeNote;
  note.hidden = !homeNote;

  const createAlert = $('create-error');
  createAlert.textContent = createError;
  createAlert.hidden = !createError;

  const joinWrap = $('join-alert');
  const joinAlert = $('join-error');
  joinAlert.textContent = joinError;
  joinWrap.hidden = !joinError;
  $('join-emoji').textContent = joinError === 'الغرفة مليانة' ? '😊' : '🔍';

  $('create-submit').textContent = pending && mode === 'create' ? 'لحظة...' : 'يلا نبدأ';
  $('join-submit').textContent = pending && mode === 'join' ? 'لحظة...' : 'يلا ادخل';
  $('create-submit').disabled = pending && mode === 'create';
  $('join-submit').disabled = pending && mode === 'join';

  const net = $('net');
  const showNet = !netOn && !(recovering && !state);
  net.hidden = !showNet;

  const sound = $('sound-btn');
  sound.textContent = 'صوت';
  sound.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
  sound.setAttribute('aria-label', soundOn ? 'الصوت شغال' : 'الصوت مطفي');

  if (mode === 'room' && state) renderRoom(state);
}

function renderRoom(next) {
  const roomEl = $('room');
  const sig = signature(next);
  const me = next.players[next.yourSlot] && !next.players[next.yourSlot].empty
    ? next.players[next.yourSlot]
    : null;
  const opp = next.players.find((player) => player && !player.empty && !player.isYou) || null;

  roomEl.dataset.phase = next.phase;
  roomEl.dataset.myScore = me ? String(me.score) : '';
  roomEl.dataset.oppScore = opp ? String(opp.score) : '';
  roomEl.dataset.myChoice = me?.choice || '';
  roomEl.dataset.opponentPicked = opp?.picked ? '1' : '0';

  if (next.phase === 'done') {
    roomEl.dataset.result = next.winnerSlot === next.yourSlot ? 'win' : 'lose';
    roomEl.dataset.showMe = '';
    roomEl.dataset.showOpp = '';
    roomEl.dataset.opponentChoice = 'hidden';
  } else if (next.phase === 'reveal' && next.roundResult) {
    const winner = next.roundResult.winnerSlot;
    roomEl.dataset.result = winner === null || winner === undefined
      ? 'tie'
      : (winner === next.yourSlot ? 'win' : 'lose');
    roomEl.dataset.showMe = next.roundResult.choices[next.yourSlot] || '';
    roomEl.dataset.showOpp = next.roundResult.choices[next.yourSlot === 0 ? 1 : 0] || '';
    roomEl.dataset.opponentChoice = roomEl.dataset.showOpp || 'hidden';
  } else {
    delete roomEl.dataset.result;
    roomEl.dataset.showMe = me?.choice || '';
    roomEl.dataset.showOpp = 'hidden';
    roomEl.dataset.opponentChoice = 'hidden';
  }

  if (sig === lastSig && roomEl.childElementCount) return;
  lastSig = sig;
  resetArmed = false;

  const seated = next.players.filter((player) => player && !player.empty).length;
  let html = '';
  if (next.phase === 'done') html = htmlDone(next, me, opp);
  else if (next.phase === 'reveal') html = htmlReveal(next, me, opp);
  else if (seated < 2) html = htmlLobby(next, me);
  else html = htmlBoard(next, me, opp);
  roomEl.innerHTML = html;
}

function htmlLobby(next, me) {
  const columns = String(next.code).split('').map((digit, index) => `
    <div class="digit-col c${index}">
      <div class="digit">${esc(digit)}</div>
      <div class="digit-word">${DIGIT_WORDS[Number(digit)] || ''}</div>
    </div>
  `).join('');
  return `
    <div class="panel lobby">
      <p class="ask">قول الكود لصاحبك</p>
      <div class="digits" dir="ltr" data-code="${esc(next.code)}">${columns}</div>
      <p class="banner">ننتظر صاحبك...</p>
      <p class="me-line">أنت: ${esc(me?.name || '')}</p>
      <button type="button" class="text-btn" id="leave-btn">رجوع</button>
    </div>
  `;
}

function htmlPlayer(player, target, role, extra, showStatus) {
  if (!player || player.empty) return '';
  const picked = showStatus && role === 'opponent' && player.connected && player.picked
    ? '<div class="picked-flag">اختار 🤔</div>'
    : '';
  return `
    <div class="player ${extra || ''} ${player.connected ? '' : 'offline'}" data-role="${role}">
      <span class="you-pill ${player.isYou ? '' : 'ghost'}">${player.isYou ? 'أنت' : 'صاحبك'}</span>
      <div class="player-name">${esc(player.name)}</div>
      <div class="score-num">${esc(player.score)}</div>
      <div class="stars" aria-hidden="true">${starString(player.score, target)}</div>
      ${picked}
    </div>
  `;
}

function htmlScoreRow(next, me, opp, winnerSlot, showStatus) {
  const meClass = winnerSlot === null || winnerSlot === undefined
    ? ''
    : (winnerSlot === next.yourSlot ? 'win' : 'lose');
  const oppClass = winnerSlot === null || winnerSlot === undefined
    ? ''
    : (winnerSlot === next.yourSlot ? 'lose' : 'win');
  return `
    <div class="score-row">
      ${htmlPlayer(me, next.target, 'me', meClass, showStatus)}
      <div class="vs-badge" aria-hidden="true">ضد</div>
      ${htmlPlayer(opp, next.target, 'opponent', oppClass, showStatus)}
    </div>
  `;
}

function htmlRoundLine(next) {
  return `
    <div class="round-line">
      <span>الجولة ${esc(next.round)}</span>
      <span class="mini-code">الغرفة <b dir="ltr">${esc(next.code)}</b></span>
    </div>
  `;
}

function htmlMoves(me, canPick) {
  return `<div class="moves">${MOVE_ORDER.map((id) => {
    const move = MOVE_INFO[id];
    const pressed = me?.choice === id;
    return `
      <button type="button" class="move m-${id}" data-move="${id}" aria-pressed="${pressed ? 'true' : 'false'}" ${canPick ? '' : 'disabled'}>
        <span class="move-emoji" aria-hidden="true">${move.emoji}</span>
        <span class="move-label">${move.label}</span>
      </button>
    `;
  }).join('')}</div>`;
}

function htmlBoard(next, me, opp) {
  const friendGone = !opp?.connected;
  const canPick = next.phase === 'play' && !friendGone && !me?.choice;
  const banner = friendGone ? '<p class="banner">ننتظر صاحبك...</p>' : '';
  const hello = !friendGone && next.round === 1 && !me?.choice && !opp?.picked
    ? '<p class="go">يلا نلعب!</p>'
    : '';
  const prompt = friendGone
    ? ''
    : `<p class="ask">${me?.choice ? 'تمام! صاحبك يختار' : 'اختار!'}</p>`;
  const reset = friendGone
    ? '<button type="button" class="text-btn" id="reset-ask">نبدأ من جديد</button>'
    : '';
  return `
    <div class="panel board">
      ${htmlRoundLine(next)}
      <p class="next-hint">أول ${esc(next.target)} نقاط</p>
      ${banner}
      <div class="play-layout">
        ${htmlScoreRow(next, me, opp, undefined, true)}
        <div class="picker">
          ${hello}
          ${prompt}
          ${htmlMoves(me, canPick)}
          ${reset}
        </div>
      </div>
    </div>
  `;
}

function htmlReveal(next, me, opp) {
  const choices = next.roundResult?.choices || [];
  const mine = MOVE_INFO[choices[next.yourSlot]] || MOVE_INFO.rock;
  const theirs = MOVE_INFO[choices[next.yourSlot === 0 ? 1 : 0]] || MOVE_INFO.rock;
  const winner = next.roundResult ? next.roundResult.winnerSlot : null;
  let result = 'tie';
  let title = 'تعادل!';
  if (winner === next.yourSlot) {
    result = 'win';
    title = 'فزت بالجولة!';
  } else if (winner !== null && winner !== undefined) {
    result = 'lose';
    title = 'صاحبك فاز بالجولة';
  }
  const willEnd = (me && me.score >= next.target) || (opp && opp.score >= next.target);
  const hint = willEnd ? 'لحظة...' : 'الجولة الجاية...';
  const gone = opp && !opp.connected ? '<p class="banner">ننتظر صاحبك...</p>' : '';
  return `
    <div class="panel reveal">
      ${htmlRoundLine(next)}
      ${gone}
      ${htmlScoreRow(next, me, opp, winner, false)}
      <div class="vs">
        <div class="shown">
          <div class="who">أنت</div>
          <div class="big-emoji">${mine.emoji}</div>
          <div class="move-label">${mine.label}</div>
        </div>
        <div class="result-pill r-${result}">${title}</div>
        <div class="shown">
          <div class="who">صاحبك</div>
          <div class="big-emoji">${theirs.emoji}</div>
          <div class="move-label">${theirs.label}</div>
        </div>
      </div>
      <div class="nextbar" style="--reveal:${Number(next.revealMs) || 3000}ms"></div>
      <p class="next-hint">${hint}</p>
    </div>
  `;
}

function htmlDone(next, me, opp) {
  const won = next.winnerSlot === next.yourSlot;
  const winner = next.players[next.winnerSlot];
  const gone = opp && !opp.connected ? '<p class="banner">ننتظر صاحبك...</p>' : '';
  if (won) {
    return `
      <div class="panel celebrate" data-match="win">
        <div class="trophy" aria-hidden="true">🏆</div>
        <h2>مبروك يا بطل!</h2>
        <p class="kind">أنت الفائز</p>
        <p class="winner-name">${esc(me?.name || '')}</p>
        ${gone}
        <button type="button" class="big-btn rematch" id="rematch">العب مرة ثانية</button>
      </div>
    `;
  }
  return `
    <div class="panel celebrate calm" data-match="lose">
      <div class="trophy" aria-hidden="true">💛</div>
      <h2>لعبة حلوة!</h2>
      <p class="kind">المرة الجاية تفوز</p>
      <p class="winner-name">الفائز: ${esc(winner?.name || '')}</p>
      ${gone}
      <button type="button" class="big-btn rematch" id="rematch">العب مرة ثانية</button>
    </div>
  `;
}

function announce(text) {
  $('live').textContent = text;
}

function reduceMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function burst() {
  if (reduceMotion()) return;
  cancelAnimationFrame(confettiFrame);
  const canvas = $('confetti');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = ['#ffd43b', '#ff6b6b', '#74c0fc', '#8ce99a', '#b197fc', '#ff922b', '#fff'];
  const parts = Array.from({ length: 80 }, () => ({
    x: Math.random() * width,
    y: -20 - Math.random() * height * 0.45,
    w: 7 + Math.random() * 8,
    h: 8 + Math.random() * 12,
    vy: 2.4 + Math.random() * 3.4,
    vx: -1.6 + Math.random() * 3.2,
    rot: Math.random() * Math.PI,
    vr: -0.18 + Math.random() * 0.36,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  const tick = (now) => {
    ctx.clearRect(0, 0, width, height);
    for (const part of parts) {
      part.y += part.vy;
      part.x += part.vx;
      part.rot += part.vr;
      ctx.save();
      ctx.translate(part.x, part.y);
      ctx.rotate(part.rot);
      ctx.fillStyle = part.color;
      ctx.fillRect(-part.w / 2, -part.h / 2, part.w, part.h);
      ctx.restore();
    }
    if (now - start < 4200) confettiFrame = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, width, height);
  };
  confettiFrame = requestAnimationFrame(tick);
}

function hearts() {
  if (reduceMotion()) return;
  const fx = $('fx');
  fx.replaceChildren();
  for (let index = 0; index < 14; index += 1) {
    const bit = document.createElement('span');
    bit.className = 'heart';
    bit.textContent = index % 2 ? '💛' : '⭐';
    const edge = index % 2 === 0 ? Math.random() * 10 : 90 + Math.random() * 10;
    bit.style.left = `${edge}%`;
    bit.style.animationDelay = `${Math.random() * 0.5}s`;
    fx.appendChild(bit);
  }
  setTimeout(() => fx.replaceChildren(), 2800);
}

function audio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function tone(freq, start, duration, type, gainValue) {
  const ctx = audio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration);
}

function blip() {
  if (!soundOn) return;
  try {
    const ctx = audio();
    tone(520, ctx.currentTime, 0.12, 'triangle', 0.08);
  } catch {
    /* sound is optional */
  }
}

function playRevealSound(result) {
  if (!soundOn) return;
  let ctx;
  try {
    ctx = audio();
  } catch {
    return;
  }
  const now = ctx.currentTime;
  if (result === 'win') {
    tone(523, now, 0.12, 'triangle', 0.07);
    tone(659, now + 0.1, 0.12, 'triangle', 0.07);
    tone(784, now + 0.2, 0.18, 'triangle', 0.07);
  } else if (result === 'tie') {
    tone(440, now, 0.16, 'sine', 0.05);
  } else {
    tone(392, now, 0.16, 'sine', 0.05);
  }
}

function playMatchSound(won) {
  if (!soundOn) return;
  let ctx;
  try {
    ctx = audio();
  } catch {
    return;
  }
  const now = ctx.currentTime;
  if (won) {
    [523, 659, 784, 1046].forEach((freq, index) => {
      tone(freq, now + index * 0.12, 0.2, 'triangle', 0.07);
    });
  } else {
    tone(494, now, 0.18, 'sine', 0.05);
    tone(392, now + 0.16, 0.22, 'sine', 0.04);
  }
}

function onPhase(nextPhase) {
  if (!state || nextPhase === lastPhase) return;
  const previous = lastPhase;
  lastPhase = nextPhase;
  if (nextPhase === 'reveal') {
    const result = $('room').dataset.result || '';
    const line = result === 'win' ? 'فزت بالجولة!' : result === 'lose' ? 'صاحبك فاز بالجولة' : 'تعادل!';
    announce(line);
    playRevealSound(result);
  }
  if (nextPhase === 'done' && previous !== 'done') {
    const won = state.winnerSlot === state.yourSlot;
    announce(won ? 'مبروك يا بطل!' : 'لعبة حلوة! المرة الجاية تفوز');
    if (won) burst();
    else hearts();
    playMatchSound(won);
  }
  if (nextPhase !== 'done') $('fx').replaceChildren();
}

function armPending() {
  pending = true;
  clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    if (!pending) return;
    pending = false;
    const message = 'ما صارت. حاول مرة ثانية';
    if (mode === 'create') createError = message;
    else if (mode === 'join') joinError = message;
    render();
  }, 8000);
}

function clearPending() {
  pending = false;
  clearTimeout(pendingTimer);
}

function exitRoom() {
  const finish = () => {
    autoRejoin = false;
    suppressState = true;
    clearSession();
    state = null;
    lastSig = '';
    lastPhase = null;
    mode = 'home';
    recovering = false;
    const roomEl = $('room');
    roomEl.innerHTML = '';
    delete roomEl.dataset.phase;
    delete roomEl.dataset.result;
    render();
  };
  if (!socket.connected) {
    finish();
    return;
  }
  let settled = false;
  const done = () => {
    if (settled) return;
    settled = true;
    finish();
  };
  socket.once('left', done);
  setTimeout(done, 1500);
  socket.emit('leave');
}

const socket = typeof io === 'function'
  ? io({
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 400,
    reconnectionDelayMax: 2500,
  })
  : null;

if (!socket) {
  homeNote = 'ما فتحت اللعبة. حدّث الصفحة';
  render();
} else {
  const existing = loadSession();
  if (existing?.code && existing.token) {
    recovering = true;
    autoRejoin = true;
    mode = 'room';
  }

  socket.on('connect', () => {
    netOn = true;
    if (!takenOver && autoRejoin) {
      const session = loadSession();
      if (session?.code && session.token) {
        socket.emit('rejoin', { code: session.code, token: session.token });
      }
    }
    render();
  });

  socket.on('disconnect', () => {
    netOn = false;
    render();
  });

  socket.on('welcome', (info) => {
    clearPending();
    if (info?.code && info.token) {
      saveSession({ code: info.code, token: info.token, name: info.name || '' });
      autoRejoin = true;
      recovering = false;
      mode = 'room';
      takenOver = false;
    }
  });

  socket.on('state', (next) => {
    if (takenOver || suppressState || !next) return;
    clearPending();
    const me = next.players?.[next.yourSlot];
    if (next.token && next.code) {
      saveSession({ code: next.code, token: next.token, name: me?.name || '' });
    }
    autoRejoin = true;
    recovering = false;
    mode = 'room';
    state = next;
    render();
    onPhase(next.phase);
  });

  socket.on('joinError', (payload) => {
    clearPending();
    const message = payload?.message || 'صار شيء غلط';
    if (mode === 'room' && state) return;
    if (recovering || mode === 'room') {
      autoRejoin = false;
      recovering = false;
      clearSession();
      state = null;
      lastSig = '';
      mode = 'home';
      homeNote = payload?.reason === 'not_found' ? 'الغرفة خلصت. ابدأ غرفة جديدة!' : message;
      render();
      return;
    }
    if (mode === 'join') joinError = message;
    else if (mode === 'create') createError = message;
    else homeNote = message;
    render();
  });

  socket.on('replaced', () => {
    autoRejoin = false;
    takenOver = true;
    recovering = false;
    state = null;
    lastSig = '';
    lastPhase = null;
    mode = 'home';
    homeNote = 'اللعبة مفتوحة في صفحة ثانية';
    socket.disconnect();
    render();
  });

  $('go-create').addEventListener('click', () => {
    mode = 'create';
    createError = '';
    homeNote = '';
    render();
    $('create-name').focus();
  });

  $('go-join').addEventListener('click', () => {
    mode = 'join';
    joinError = '';
    homeNote = '';
    render();
    $('join-code').focus();
  });

  $('create-back').addEventListener('click', () => {
    mode = 'home';
    createError = '';
    pending = false;
    render();
  });

  $('join-back').addEventListener('click', () => {
    mode = 'home';
    joinError = '';
    pending = false;
    render();
  });

  $('create-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('create-name').value.trim();
    if (!name) {
      createError = 'اكتب اسمك';
      render();
      return;
    }
    if (!socket.connected) {
      createError = 'لحظة، نتصل...';
      socket.connect();
      render();
      return;
    }
    autoRejoin = false;
    takenOver = false;
    suppressState = false;
    clearSession();
    createError = '';
    armPending();
    render();
    socket.emit('createRoom', { name });
  });

  $('join-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('join-name').value.trim();
    const code = normalizeCode($('join-code').value);
    if (!code) {
      joinError = 'الكود ٤ أرقام';
      render();
      return;
    }
    if (!name) {
      joinError = 'اكتب اسمك';
      render();
      return;
    }
    if (!socket.connected) {
      joinError = 'لحظة، نتصل...';
      socket.connect();
      render();
      return;
    }
    autoRejoin = false;
    takenOver = false;
    suppressState = false;
    clearSession();
    joinError = '';
    armPending();
    render();
    socket.emit('joinRoom', { code, name });
  });

  $('join-code').addEventListener('input', () => {
    const next = digitsOnly($('join-code').value).slice(0, 4);
    if ($('join-code').value !== next) $('join-code').value = next;
  });

  $('room').addEventListener('click', (event) => {
    const move = event.target.closest('[data-move]');
    if (move && !move.disabled) {
      for (const button of $('room').querySelectorAll('[data-move]')) button.disabled = true;
      move.setAttribute('aria-pressed', 'true');
      socket.emit('choose', { choice: move.dataset.move });
      blip();
    }
    if (event.target.closest('#rematch')) {
      socket.emit('rematch');
    }
    if (event.target.closest('#leave-btn')) {
      exitRoom();
    }
    const reset = event.target.closest('#reset-ask');
    if (reset) {
      if (!resetArmed) {
        resetArmed = true;
        reset.textContent = 'متأكد؟ اضغط مرة ثانية';
        return;
      }
      exitRoom();
    }
  });

  $('sound-btn').addEventListener('click', () => {
    soundOn = !soundOn;
    localStorage.setItem('hjm-sound', soundOn ? '1' : '0');
    if (soundOn) {
      try {
        const ctx = audio();
        if (ctx.state === 'suspended') ctx.resume();
        blip();
      } catch {
        /* sound is optional */
      }
    }
    render();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !socket.connected && !takenOver) socket.connect();
  });

  window.addEventListener('pageshow', () => {
    if (!socket.connected && !takenOver) socket.connect();
  });

  render();
}
