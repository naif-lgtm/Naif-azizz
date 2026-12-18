(function () {
  const socket = io({ transports: ['websocket', 'polling'] });
  const canvas = document.getElementById('game-canvas');
  const renderer = GameRender.createRenderer(canvas);

  const ui = {
    screens: {
      home: document.getElementById('screen-home'),
      online: document.getElementById('screen-online'),
      lobby: document.getElementById('screen-lobby'),
      game: document.getElementById('screen-game'),
    },
    styleHint: document.getElementById('style-hint'),
    onlineTitle: document.getElementById('online-title'),
    onlineSub: document.getElementById('online-sub'),
    onlineError: document.getElementById('online-error'),
    roomCode: document.getElementById('room-code'),
    lobbyCode: document.getElementById('lobby-code'),
    lobbyMeta: document.getElementById('lobby-meta'),
    playerList: document.getElementById('player-list'),
    lobbyWait: document.getElementById('lobby-wait'),
    btnStart: document.getElementById('btn-start'),
    lobbyHost: document.getElementById('lobby-host-controls'),
    lobbyDiff: document.getElementById('lobby-diff'),
    hudTimer: document.getElementById('hud-timer'),
    hudScore: document.getElementById('hud-score'),
    hudStage: document.getElementById('hud-stage'),
    banner: document.getElementById('game-banner'),
    overlay: document.getElementById('game-overlay'),
    overlayTitle: document.getElementById('overlay-title'),
    overlayText: document.getElementById('overlay-text'),
    mute: document.getElementById('btn-mute'),
  };

  function modeName(mode) {
    const key = { '1v1': 'mode1', '2v2': 'mode2', '1cpu': 'modeCpu', '2cpu': 'mode2cpu' }[mode] || 'mode1';
    return GameI18n.t(key);
  }

  function syncMute() {
    const muted = GameAudio.isMuted ? GameAudio.isMuted() : false;
    document.querySelectorAll('.mute-btn').forEach((btn) => {
      btn.textContent = muted ? '🔇' : '🔊';
      btn.setAttribute('aria-label', GameI18n.t(muted ? 'soundOn' : 'mute'));
    });
  }

  function refreshLiveCopy() {
    updateStyleHint();
    if (ui.screens.online.classList.contains('active')) {
      ui.onlineTitle.textContent = modeName(state.mode);
      ui.onlineSub.textContent = state.mode === '2v2' ? GameI18n.t('onlineSub2') : GameI18n.t('onlineSub1');
    }
    if (state.room) renderLobby(state.room);
    if (state.curr) {
      updateHud(state.curr, state.room);
      if (state.curr.status === 'ended') {
        const copy = resultCopy(state.curr, state.room);
        ui.overlayTitle.textContent = copy.title;
        ui.overlayText.textContent = copy.text;
      }
    }
    if (state.bannerRaw && !ui.banner.hidden) showBanner(state.bannerRaw);
    syncMute();
  }

  function applyLanguage(next) {
    const lang = next ? GameI18n.set(next) : GameI18n.lang();
    if (!next) GameI18n.apply();
    renderer.setLanguage(lang);
    refreshLiveCopy();
  }

  const state = {
    style: 'challenge',
    skin: 'smile',
    difficulty: 'medium',
    level: 1,
    autoLevel: true,
    mode: '1v1',
    room: null,
    playerId: null,
    slot: 0,
    token: null,
    code: null,
    prev: null,
    curr: null,
    lastStateAt: 0,
    localX: null,
    keys: { left: false, right: false },
    lastFx: 0,
    bannerTimer: 0,
    bannerRaw: '',
  };

  function show(name) {
    Object.entries(ui.screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
    if (name === 'game') {
      requestAnimationFrame(() => renderer.resize());
    }
  }

  function unlockAudio() {
    GameAudio.unlock();
  }

  function saveSession() {
    if (!state.code || !state.token) return;
    sessionStorage.setItem('aziz-room', JSON.stringify({
      code: state.code,
      token: state.token,
    }));
  }

  function clearSession() {
    sessionStorage.removeItem('aziz-room');
  }

  function setError(msg) {
    ui.onlineError.hidden = !msg;
    ui.onlineError.textContent = msg || '';
  }

  function showBanner(msg) {
    state.bannerRaw = msg || '';
    const text = GameI18n.trMessage(state.bannerRaw);
    ui.banner.hidden = !text;
    ui.banner.textContent = text;
    clearTimeout(state.bannerTimer);
    if (msg) {
      state.bannerTimer = setTimeout(() => {
        ui.banner.hidden = true;
      }, 2600);
    }
  }

  function updateStyleHint() {
    ui.styleHint.textContent = state.style === 'coop'
      ? GameI18n.t('styleCoop')
      : GameI18n.t('styleChallenge');
  }

  document.querySelectorAll('[data-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      state.style = btn.dataset.style;
      document.querySelectorAll('[data-style]').forEach((b) => b.classList.toggle('active', b === btn));
      updateStyleHint();
    });
  });

  document.querySelectorAll('[data-skin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      state.skin = btn.dataset.skin;
      document.querySelectorAll('[data-skin]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      state.difficulty = btn.dataset.diff;
      document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('[data-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      state.level = Number(btn.dataset.level);
      document.querySelectorAll('[data-level]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('btn-auto-level').addEventListener('click', (e) => {
    unlockAudio();
    state.autoLevel = !state.autoLevel;
    e.currentTarget.classList.toggle('active', state.autoLevel);
    e.currentTarget.setAttribute('aria-pressed', state.autoLevel ? 'true' : 'false');
  });

  document.querySelectorAll('.mode-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      const mode = btn.dataset.mode;
      state.mode = mode;
      if (mode === '1cpu') {
        startSolo();
        return;
      }
      ui.onlineTitle.textContent = modeName(mode);
      ui.onlineSub.textContent = mode === '2v2' ? GameI18n.t('onlineSub2') : GameI18n.t('onlineSub1');
      setError('');
      show('online');
    });
  });

  document.querySelectorAll('[data-back]').forEach((btn) => {
    btn.addEventListener('click', () => goHome());
  });

  document.getElementById('btn-create').addEventListener('click', () => {
    unlockAudio();
    socket.emit('createRoom', {
      mode: state.mode,
      style: state.style,
      skin: state.skin,
      difficulty: state.difficulty,
      level: state.level,
      autoLevel: state.autoLevel,
    }, (res) => {
      if (!res || !res.ok) {
        setError(GameI18n.trMessage((res && res.error) || 'تعذّر إنشاء الغرفة.'));
        return;
      }
      enterRoom(res);
      show('lobby');
    });
  });

  document.getElementById('btn-join').addEventListener('click', joinFromInput);
  ui.roomCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinFromInput();
  });

  function joinFromInput() {
    unlockAudio();
    const code = String(ui.roomCode.value || '').replace(/\D/g, '').slice(0, 4);
    if (code.length !== 4) {
      setError(GameI18n.t('errCode'));
      return;
    }
    socket.emit('joinRoom', { code }, (res) => {
      if (!res || !res.ok) {
        setError(GameI18n.trMessage((res && res.error) || 'تعذّر الانضمام.'));
        return;
      }
      enterRoom(res);
      show('lobby');
    });
  }

  function startSolo() {
    socket.emit('startSolo', {
      style: state.style,
      skin: state.skin,
      difficulty: state.difficulty,
      level: state.level,
      autoLevel: state.autoLevel,
    }, (res) => {
      if (!res || !res.ok) return;
      enterRoom(res);
      show('game');
    });
  }

  function enterRoom(res) {
    state.code = res.code;
    state.token = res.token;
    state.playerId = res.playerId;
    state.slot = res.slot;
    state.room = res.room;
    saveSession();
    renderLobby(res.room);
  }

  function renderLobby(room) {
    if (!room) return;
    state.room = room;
    ui.lobbyCode.textContent = room.code;
    const styleName = room.style === 'coop' ? GameI18n.t('coop') : GameI18n.t('challenge');
    ui.lobbyMeta.textContent = `${modeName(room.mode)} · ${styleName} · ${GameI18n.levelLabel(room.level || 1)}`;
    ui.playerList.innerHTML = room.players.map((p) => {
      const team = room.style === 'coop' || p.slot < (room.mode === '2v2' || room.mode === '2cpu' ? 2 : 1)
        ? GameI18n.t('blueTeam')
        : GameI18n.t('orangeTeam');
      const name = GameI18n.playerName(p.name);
      const host = p.host ? ` · ${GameI18n.t('hostTag')}` : '';
      return `<li><span>${name}${host}</span><span>${team}</span></li>`;
    }).join('');
    const isHost = room.hostId === state.playerId;
    ui.lobbyHost.hidden = !isHost;
    ui.lobbyDiff.hidden = room.mode !== '2cpu';
    document.querySelectorAll('[data-lobby-style]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lobbyStyle === room.style);
    });
    document.querySelectorAll('[data-lobby-diff]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lobbyDiff === room.difficulty);
    });
    document.querySelectorAll('[data-lobby-level]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.lobbyLevel) === Number(room.level || 1));
    });
    const autoBtn = document.getElementById('lobby-auto');
    if (autoBtn) {
      const on = room.autoLevel !== false;
      autoBtn.classList.toggle('active', on);
      autoBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const ready = room.players.filter((p) => p.connected).length >= room.needed;
    ui.btnStart.disabled = !isHost || !ready;
    ui.btnStart.hidden = !isHost;
    ui.lobbyWait.textContent = ready
      ? (isHost ? GameI18n.t('readyHost') : GameI18n.t('readyGuest'))
      : GameI18n.waitText(room.players.length, room.needed);
    if (room.status === 'playing' || room.status === 'ended') show('game');
  }

  document.querySelectorAll('[data-lobby-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      socket.emit('configure', { style: btn.dataset.lobbyStyle });
    });
  });
  document.querySelectorAll('[data-lobby-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      socket.emit('configure', { difficulty: btn.dataset.lobbyDiff });
    });
  });
  document.querySelectorAll('[data-lobby-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      socket.emit('configure', { level: Number(btn.dataset.lobbyLevel) });
    });
  });
  document.getElementById('lobby-auto').addEventListener('click', () => {
    const next = document.getElementById('lobby-auto').getAttribute('aria-pressed') !== 'true';
    socket.emit('configure', { autoLevel: next });
  });

  ui.btnStart.addEventListener('click', () => {
    unlockAudio();
    socket.emit('startGame', {}, (res) => {
      if (res && !res.ok) showBanner(res.error || 'المضيف فقط يبدأ اللعب.');
    });
  });

  function goHome() {
    socket.emit('leaveRoom');
    state.room = null;
    state.curr = null;
    state.prev = null;
    state.code = null;
    state.token = null;
    clearSession();
    ui.overlay.hidden = true;
    show('home');
  }

  document.getElementById('btn-menu').addEventListener('click', goHome);
  document.getElementById('btn-home').addEventListener('click', goHome);
  document.getElementById('btn-restart').addEventListener('click', () => {
    unlockAudio();
    socket.emit('restart');
    ui.overlay.hidden = true;
  });
  document.getElementById('btn-rematch').addEventListener('click', () => {
    unlockAudio();
    socket.emit('rematch');
    showBanner('بانتظار موافقة الأصدقاء…');
    ui.overlayText.textContent = GameI18n.t('waitRematch');
  });
  document.querySelectorAll('.mute-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      GameAudio.toggle();
      syncMute();
    });
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      applyLanguage(GameI18n.lang() === 'en' ? 'ar' : 'en');
    });
  });

  function myPaddle(game) {
    return game && game.paddles.find((p) => p.slot === state.slot);
  }

  function sendPaddleFromClientX(clientX) {
    if (!state.curr) return;
    const paddle = myPaddle(state.curr);
    if (!paddle) return;
    const pos = renderer.toArena(clientX, 0);
    const span = Math.max(1, paddle.maxX - paddle.minX);
    const nx = Math.max(0, Math.min(1, (pos.x - paddle.minX) / span));
    state.localX = paddle.minX + nx * span;
    socket.emit('paddle', { x: nx });
  }

  function onPointer(e) {
    if (!ui.screens.game.classList.contains('active')) return;
    if (e.target.closest && e.target.closest('.hud, .overlay, .credit')) return;
    e.preventDefault();
    sendPaddleFromClientX(e.clientX);
  }

  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    canvas.setPointerCapture(e.pointerId);
    onPointer(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons || e.pressure > 0 || e.pointerType === 'touch') onPointer(e);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      unlockAudio();
      if (e.key === 'ArrowLeft') state.keys.left = true;
      if (e.key === 'ArrowRight') state.keys.right = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') state.keys.left = false;
    if (e.key === 'ArrowRight') state.keys.right = false;
  });

  function stepKeys() {
    if (!state.curr || (!state.keys.left && !state.keys.right)) return;
    const paddle = myPaddle(state.curr);
    if (!paddle) return;
    const current = state.localX == null ? paddle.x : state.localX;
    // RTL: ArrowRight should still move paddle right on screen.
    const dir = (state.keys.right ? 1 : 0) + (state.keys.left ? -1 : 0);
    const next = Math.max(paddle.minX, Math.min(paddle.maxX, current + dir * 10));
    state.localX = next;
    const span = Math.max(1, paddle.maxX - paddle.minX);
    socket.emit('paddle', { x: (next - paddle.minX) / span });
  }

  function updateHud(game, room) {
    if (!game) return;
    ui.hudTimer.textContent = String(game.timer);
    if (game.style === 'coop') {
      ui.hudScore.textContent = `${'♥'.repeat(Math.max(0, game.hearts))}${'♡'.repeat(Math.max(0, 3 - game.hearts))}`;
    } else {
      ui.hudScore.textContent = `${game.score.bottom} - ${game.score.top}`;
    }
    ui.hudStage.textContent = GameI18n.levelLabel(game.level || 1);
    if (room && room.paused) showBanner(room.pauseReason === 'disconnect' ? 'ننتظر عودة الصديق…' : 'اللعب متوقف مؤقتاً');
  }

  function resultCopy(game, room) {
    if (game.style === 'coop') {
      if (game.winner === 'bottom') {
        return { title: GameI18n.t('winCoopTitle'), text: GameI18n.t('winCoopText') };
      }
      return { title: GameI18n.t('loseCoopTitle'), text: GameI18n.t('loseCoopText') };
    }
    const mine = myPaddle(game);
    const myTeam = mine ? mine.team : 'bottom';
    if (game.winner === myTeam) return { title: GameI18n.t('winTitle'), text: GameI18n.t('winText') };
    if (game.winner === 'bottom' || game.winner === 'top') {
      return { title: GameI18n.t('loseTitle'), text: GameI18n.t('loseText') };
    }
    return { title: GameI18n.t('gameOver'), text: room && room.winReason === 'time' ? GameI18n.t('timeUp') : '' };
  }

  function playNewFx(game) {
    if (!game || !game.fx) return;
    for (const ev of game.fx) {
      if (ev.seq > state.lastFx) {
        GameAudio.playFx(ev.type);
        if (ev.type === 'level') showBanner('المستوى التالي! أحسنتم!');
        state.lastFx = ev.seq;
      }
    }
  }

  socket.on('room', (room) => {
    if (!room) {
      goHome();
      return;
    }
    state.room = room;
    if (room.status === 'lobby') {
      renderLobby(room);
      show('lobby');
    } else {
      renderLobby(room);
      show('game');
      if (room.status === 'ended' && state.curr) {
        const copy = resultCopy(state.curr, room);
        ui.overlay.hidden = false;
        ui.overlayTitle.textContent = copy.title;
        ui.overlayText.textContent = copy.text;
      }
      if (room.status === 'playing') ui.overlay.hidden = true;
    }
  });

  socket.on('state', (game) => {
    state.prev = state.curr;
    state.curr = game;
    state.lastStateAt = performance.now();
    playNewFx(game);
    updateHud(game, state.room);
    const paddle = myPaddle(game);
    if (paddle && state.localX == null) state.localX = paddle.x;
    if (game.status === 'ended') {
      const copy = resultCopy(game, state.room);
      ui.overlay.hidden = false;
      ui.overlayTitle.textContent = copy.title;
      ui.overlayText.textContent = copy.text;
    } else if (game.status === 'playing' || game.status === 'countdown') {
      ui.overlay.hidden = true;
    }
    if (!ui.screens.game.classList.contains('active') && state.room && state.room.status !== 'lobby') {
      show('game');
    }
  });

  socket.on('notice', (note) => {
    if (note && note.message) showBanner(note.message);
  });

  socket.on('connect', () => {
    const raw = sessionStorage.getItem('aziz-room');
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      socket.emit('rejoin', saved, (res) => {
        if (!res || !res.ok) {
          clearSession();
          return;
        }
        enterRoom(res);
        if (res.state) {
          state.curr = res.state;
          show('game');
        } else {
          show(res.room.status === 'lobby' ? 'lobby' : 'game');
        }
      });
    } catch (_err) {
      clearSession();
    }
  });

  function frame(now) {
    stepKeys();
    if (ui.screens.game.classList.contains('active')) {
      const elapsed = now - state.lastStateAt;
      const interp = Math.max(0, Math.min(1.15, elapsed / 34));
      renderer.draw(state.curr, {
        prev: state.prev,
        interp,
        localSlot: state.slot,
        localX: state.localX,
      });
    }
    requestAnimationFrame(frame);
  }

  function preventRubber(e) {
    if (e.target && (e.target.closest('input') || e.target.closest('.screen.active') === ui.screens.home)) {
      if (e.target.closest('input')) return;
    }
    if (e.target && e.target.closest && e.target.closest('#screen-home, #screen-lobby, #screen-online')) return;
    e.preventDefault();
  }

  document.addEventListener('touchmove', preventRubber, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => renderer.resize(), 250));

  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => {
    window.addEventListener(ev, unlockAudio, { once: false, passive: true });
  });

  renderer.resize();
  applyLanguage();
  requestAnimationFrame(frame);

  window.__abdulaziz = {
    getState: () => state.curr,
    getRoom: () => state.room,
    getLang: () => GameI18n.lang(),
    show,
  };
})();
