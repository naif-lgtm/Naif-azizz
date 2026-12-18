'use strict';

const {
  ARENA_W,
  ARENA_H,
  WIN_SCORE,
  MATCH_SECONDS,
  COUNTDOWN_SECONDS,
  POINT_PAUSE,
  BALL_R,
  BALL_SPEED,
  BALL_SPEED_MAX,
  BALL_SPEED_GAIN,
  PADDLE_H,
  PADDLE_W,
  PADDLE_W_WIDE,
  PADDLE_INSET,
  WIDE_MS,
  HUMAN_COUNT,
  clampLevel,
  levelT,
  levelLabel,
  isInferno,
  infernoT,
  LEVEL_MAX,
} = require('./constants');
const { updateAi } = require('./ai');

let nextId = 1;
function uid(prefix) {
  nextId += 1;
  return `${prefix}${nextId}`;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function paddleLayout(mode, style) {
  if (style === 'coop') {
    const lanes = HUMAN_COUNT[mode];
    return Array.from({ length: lanes }, (_, i) => ({
      slot: i,
      team: 'bottom',
      lane: i,
      lanes,
      ai: false,
    }));
  }
  if (mode === '1v1' || mode === '1cpu') {
    return [
      { slot: 0, team: 'bottom', lane: 0, lanes: 1, ai: false },
      { slot: 1, team: 'top', lane: 0, lanes: 1, ai: mode === '1cpu' },
    ];
  }
  return [
    { slot: 0, team: 'bottom', lane: 0, lanes: 2, ai: false },
    { slot: 1, team: 'bottom', lane: 1, lanes: 2, ai: false },
    { slot: 2, team: 'top', lane: 0, lanes: 2, ai: mode === '2cpu' },
    { slot: 3, team: 'top', lane: 1, lanes: 2, ai: mode === '2cpu' },
  ];
}

function laneBounds(lane, lanes, width) {
  const pad = 10;
  const span = (ARENA_W - pad * 2) / lanes;
  const minX = pad + lane * span + width / 2;
  const maxX = pad + (lane + 1) * span - width / 2;
  return { minX, maxX: Math.max(minX, maxX) };
}

function widthFor(spec, level) {
  const base = spec.lanes === 1 ? PADDLE_W + 8 : PADDLE_W - 6;
  const lvl = clampLevel(level);
  if (!isInferno(lvl)) {
    const bonus = Math.round(26 - levelT(lvl) * 42);
    return Math.max(54, base + bonus);
  }
  const bonus = Math.round(-18 - infernoT(lvl) * 14);
  return Math.max(52, base + bonus);
}

function makePaddle(spec, level) {
  const width = widthFor(spec, level);
  const { minX, maxX } = laneBounds(spec.lane, spec.lanes, width);
  const y = spec.team === 'bottom' ? ARENA_H - PADDLE_INSET : PADDLE_INSET;
  return {
    id: `p${spec.slot}`,
    slot: spec.slot,
    team: spec.team,
    lane: spec.lane,
    lanes: spec.lanes,
    ai: spec.ai,
    x: (minX + maxX) / 2,
    y,
    w: width,
    baseW: width,
    h: PADDLE_H,
    minX,
    maxX,
    wideUntil: 0,
    targetX: (minX + maxX) / 2,
    aiClock: 0,
  };
}

function tunedSpeed(game) {
  const level = clampLevel(game.level);
  let speed;
  if (!isInferno(level)) {
    speed = BALL_SPEED * (0.66 + levelT(level) * 0.9);
  } else {
    speed = BALL_SPEED * (1.95 + infernoT(level) * 0.9);
  }
  if (game.style === 'coop') speed *= 0.94;
  if (game.difficulty === 'easy') speed *= 0.9;
  if (game.difficulty === 'hard') speed *= 1.1;
  return speed;
}

function tunedGain(game) {
  const level = clampLevel(game.level);
  if (!isInferno(level)) {
    return game.style === 'challenge' ? 1.01 + levelT(level) * 0.06 : 1.012;
  }
  const e = infernoT(level);
  return game.style === 'challenge' ? 1.11 + e * 0.05 : 1.045 + e * 0.03;
}

function tunedMax(game) {
  const level = clampLevel(game.level);
  if (!isInferno(level)) return 330 + levelT(level) * 300;
  return 820 + infernoT(level) * 380;
}

function serveBall(game, dir) {
  const angle = rand(-0.45, 0.45);
  const speed = tunedSpeed(game);
  const goingDown = dir === 'down' || (dir !== 'up' && Math.random() < 0.5);
  const vy = (goingDown ? 1 : -1) * Math.cos(angle) * speed;
  const vx = Math.sin(angle) * speed;
  return {
    id: uid('b'),
    x: ARENA_W / 2 + rand(-24, 24),
    y: ARENA_H / 2,
    vx,
    vy,
    r: BALL_R,
    skin: game.skin,
    lastHit: null,
  };
}

function patternFor(level, index, boss) {
  if (isInferno(level)) return 'inferno';
  if (boss) {
    if (level >= 8) return 'dash';
    if (level >= 5) return 'weave';
    if (level >= 3) return 'bounce';
    return 'drift';
  }
  if (level <= 2) return 'drift';
  if (level <= 4) return 'bounce';
  if (level <= 6) return 'sine';
  if (level <= 8) return 'patrol';
  return index % 2 === 0 ? 'weave' : 'dash';
}

function motionSpeed(level) {
  if (isInferno(level)) return 240 + infernoT(level) * 160;
  return 58 + levelT(level) * 110;
}

function makeMonster({ type, x, y, hp, boss, level, index, kind }) {
  const lvl = clampLevel(level);
  const dir = index % 2 === 0 ? 1 : -1;
  const speed = motionSpeed(lvl) * (boss ? 1.15 : 1);
  const pattern = patternFor(lvl, index || 0, boss);
  return {
    id: uid(kind === 'bonus' ? 'o' : 'm'),
    kind: kind || 'monster',
    type: boss ? 'boss' : type,
    x,
    y,
    baseY: y,
    vx: dir * speed,
    vy: (index % 3 === 0 ? 1 : -1) * speed * (pattern === 'drift' ? 0.15 : 0.72),
    r: boss ? 46 : type === 'angry' ? 22 : kind === 'bonus' ? 16 : 20,
    hp,
    maxHp: hp,
    hitFlash: 0,
    squash: 0,
    jiggle: Math.random() * Math.PI * 2,
    phase: Math.random() * Math.PI * 2,
    boss: Boolean(boss),
    pattern,
    dashTimer: 0.4 + Math.random() * 0.6,
    flipTimer: isInferno(lvl) ? 0.22 + Math.random() * 0.28 : 0,
    power: kind === 'bonus' ? ['wide', 'multi', 'shield'][index % 3] : null,
  };
}

function challengeCount(level) {
  if (!isInferno(level)) return 2 + Math.floor((level - 1) / 2);
  return 7 + (level - 10);
}

function monsterHp(level, angry) {
  if (!isInferno(level)) return angry ? (level >= 8 ? 3 : 2) : 1;
  if (!angry) return 2;
  return 3 + Math.floor((level - 10) / 2);
}

function spawnChallengeMonsters(game) {
  const level = clampLevel(game.level);
  game.monsters = [];
  if (!isInferno(level)) {
    const count = 2 + Math.floor((level - 1) / 2);
    for (let i = 0; i < count; i += 1) {
      const angry = i > 0 && (i + level) % Math.max(2, 6 - Math.floor(level / 2)) === 0;
      const hp = angry ? (level >= 8 ? 3 : 2) : 1;
      game.monsters.push(makeMonster({
        type: angry || (level >= 9 && i % 2 === 1) ? 'angry' : 'calm',
        x: 48 + (i * 70) % (ARENA_W - 90),
        y: 230 + (i % 3) * 70,
        hp: angry || (level >= 9 && i % 2 === 1) ? hp : 1,
        level,
        index: i,
      }));
    }
    return;
  }
  const count = challengeCount(level);
  for (let i = 0; i < count; i += 1) {
    const angry = i % 3 !== 2 || level >= 13;
    game.monsters.push(makeMonster({
      type: angry ? 'angry' : 'calm',
      x: 48 + (i * 47) % (ARENA_W - 90),
      y: 190 + (i % 4) * 62,
      hp: monsterHp(level, angry),
      level,
      index: i,
    }));
  }
}

function wavesNeeded(level) {
  if (level <= 3) return 1;
  if (level <= 7) return 2;
  if (level <= 12) return 3;
  return 4;
}

function bonusGoal(level) {
  if (level <= 3) return 1;
  if (level <= 7) return 2;
  if (level <= 9) return 3;
  return 4;
}

function spawnBonus(game, index) {
  const level = clampLevel(game.level);
  return makeMonster({
    type: 'orb',
    kind: 'bonus',
    x: 70 + ((index * 110) % (ARENA_W - 120)),
    y: 200 + (index % 2) * 90,
    hp: 1,
    level,
    index: index + 3,
  });
}

function ensureBonuses(game) {
  const goal = bonusGoal(clampLevel(game.level));
  while (game.bonuses.length < goal) {
    game.bonuses.push(spawnBonus(game, game.bonuses.length));
  }
}

function spawnCoopWave(game) {
  const level = clampLevel(game.level);
  const wave = game.wave;
  const count = isInferno(level)
    ? 7 + (level - 10) + (wave - 1)
    : 2 + Math.floor(level / 2) + (wave - 1);
  game.monsters = [];
  game.boss = null;
  game.bossPhase = false;
  for (let i = 0; i < count; i += 1) {
    const angry = isInferno(level)
      ? i % 3 !== 2 || level >= 13
      : i % Math.max(2, 5 - Math.floor(level / 3)) === 1 || (level >= 6 && i % 2 === 1);
    const hp = isInferno(level) ? monsterHp(level, angry) : (angry ? (level >= 8 ? 3 : 2) : 1);
    game.monsters.push(makeMonster({
      type: angry ? 'angry' : 'calm',
      x: 46 + ((i * 73) % (ARENA_W - 92)),
      y: 180 + (i % 3) * 62,
      hp,
      level,
      index: i + wave,
    }));
  }
  game.timer = MATCH_SECONDS;
  game.stageLabel = levelLabel(level);
  ensureBonuses(game);
}

function spawnBoss(game) {
  const level = clampLevel(game.level);
  let hp = isInferno(level) ? 34 + (level - 10) * 8 : 6 + level * 2;
  if (game.difficulty === 'easy') hp -= 2;
  if (game.difficulty === 'hard') hp += isInferno(level) ? 8 : 4;
  const boss = makeMonster({
    type: 'boss',
    x: ARENA_W / 2,
    y: 160,
    hp,
    level,
    index: 1,
    boss: true,
  });
  game.monsters = [boss];
  game.boss = { hp, maxHp: hp };
  game.bossPhase = true;
  game.timer = MATCH_SECONDS;
  game.stageLabel = levelLabel(level);
  pushFx(game, 'boss');
}

function pushFx(game, type, extra) {
  game.fxSeq += 1;
  game.fx.push({ seq: game.fxSeq, type, ...(extra || {}) });
  if (game.fx.length > 24) game.fx.splice(0, game.fx.length - 24);
}

function applyLevelToPaddles(game) {
  for (const paddle of game.paddles) {
    paddle.baseW = widthFor(paddle, game.level);
    refreshPaddleWidth(paddle, game.time);
  }
}

function advanceLevel(game) {
  game.level = clampLevel(game.level + 1);
  game.stage = game.level;
  game.wave = 1;
  game.boss = null;
  game.bossPhase = false;
  game.stageLabel = levelLabel(game.level);
  applyLevelToPaddles(game);
  spawnCoopWave(game);
  game.pause = 1.25;
  game.status = 'point';
  pushFx(game, 'level', { level: game.level });
}

function createGame({ mode, style, skin, difficulty, level, autoLevel }) {
  const layout = paddleLayout(mode, style);
  const startLevel = clampLevel(level);
  const game = {
    mode,
    style,
    skin,
    difficulty: difficulty || 'medium',
    level: startLevel,
    autoLevel: autoLevel !== false,
    status: 'countdown',
    countdown: COUNTDOWN_SECONDS,
    pause: 0,
    time: 0,
    frame: 0,
    timer: MATCH_SECONDS,
    stage: startLevel,
    wave: 1,
    stageLabel: levelLabel(startLevel),
    score: { bottom: 0, top: 0 },
    hearts: 3,
    combo: 0,
    maxCombo: 0,
    winner: null,
    winReason: null,
    balls: [],
    paddles: layout.map((spec) => makePaddle(spec, startLevel)),
    monsters: [],
    bonuses: [],
    powerups: [],
    shields: { bottom: 0, top: 0 },
    fx: [],
    fxSeq: 0,
    lastMonsterSpawn: 0,
    bossPhase: false,
    bonusTimer: 0,
  };
  game.balls = [serveBall(game, style === 'coop' ? 'up' : undefined)];
  if (style === 'challenge') spawnChallengeMonsters(game);
  else spawnCoopWave(game);
  ensureBonuses(game);
  return game;
}

function refreshPaddleWidth(paddle, now) {
  const wide = paddle.wideUntil > now;
  const nextW = wide ? Math.min(PADDLE_W_WIDE, paddle.baseW + 36) : paddle.baseW;
  if (nextW !== paddle.w) {
    paddle.w = nextW;
    const bounds = laneBounds(paddle.lane, paddle.lanes, paddle.w);
    paddle.minX = bounds.minX;
    paddle.maxX = bounds.maxX;
    paddle.x = clamp(paddle.x, paddle.minX, paddle.maxX);
  }
}

function setPaddleTarget(game, slot, nx) {
  const paddle = game.paddles.find((p) => p.slot === slot && !p.ai);
  if (!paddle) return;
  const t = clamp(Number(nx), 0, 1);
  if (!Number.isFinite(t)) return;
  paddle.targetX = paddle.minX + t * (paddle.maxX - paddle.minX);
}

function moveHumanPaddles(game, dt) {
  for (const paddle of game.paddles) {
    if (paddle.ai) continue;
    const target = paddle.targetX == null ? paddle.x : paddle.targetX;
    const maxStep = 980 * dt;
    const dx = target - paddle.x;
    if (Math.abs(dx) <= maxStep) paddle.x = target;
    else paddle.x += Math.sign(dx) * maxStep;
    paddle.x = clamp(paddle.x, paddle.minX, paddle.maxX);
  }
}

function circleRect(ball, paddle) {
  const hw = paddle.w / 2;
  const hh = paddle.h / 2;
  const cx = clamp(ball.x, paddle.x - hw, paddle.x + hw);
  const cy = clamp(ball.y, paddle.y - hh, paddle.y + hh);
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  return dx * dx + dy * dy <= ball.r * ball.r;
}

function bouncePaddle(game, ball, paddle) {
  const hit = clamp((ball.x - paddle.x) / (paddle.w / 2), -1, 1);
  const speed = Math.min(
    Math.hypot(ball.vx, ball.vy) * tunedGain(game),
    tunedMax(game),
  );
  const angle = hit * 0.95;
  const dir = paddle.team === 'bottom' ? -1 : 1;
  ball.vx = Math.sin(angle) * speed;
  ball.vy = dir * Math.cos(angle) * speed;
  if (Math.abs(ball.vy) < 90) ball.vy = dir * 90;
  ball.y = paddle.team === 'bottom'
    ? paddle.y - paddle.h / 2 - ball.r - 0.5
    : paddle.y + paddle.h / 2 + ball.r + 0.5;
  ball.lastHit = paddle.team;
  pushFx(game, 'paddle');
}

function hitMonster(game, ball, monster) {
  monster.hp -= 1;
  monster.hitFlash = 0.22;
  monster.squash = 0.22;
  game.combo += 1;
  game.maxCombo = Math.max(game.maxCombo, game.combo);
  const nx = ball.x - monster.x;
  const ny = ball.y - monster.y;
  const len = Math.hypot(nx, ny) || 1;
  const speed = Math.hypot(ball.vx, ball.vy);
  ball.vx = (nx / len) * speed;
  ball.vy = (ny / len) * speed;
  ball.x = monster.x + (nx / len) * (monster.r + ball.r + 0.6);
  ball.y = monster.y + (ny / len) * (monster.r + ball.r + 0.6);
  if (monster.hp <= 0) {
    pushFx(game, 'pop', { x: monster.x, y: monster.y });
    if (game.style === 'challenge' && Math.random() < 0.55) {
      dropPowerup(game, monster, ball.lastHit || 'bottom');
    }
    if (monster.boss) {
      game.boss = { hp: 0, maxHp: monster.maxHp };
      game.monsters = [];
      if (game.style === 'coop' && game.autoLevel && game.level < LEVEL_MAX) {
        advanceLevel(game);
      } else {
        endGame(game, 'bottom', 'boss');
      }
      return;
    }
    game.monsters = game.monsters.filter((m) => m.id !== monster.id);
  } else {
    pushFx(game, 'hit');
    if (monster.boss) game.boss = { hp: monster.hp, maxHp: monster.maxHp };
  }
}

function dropPowerup(game, monster, team) {
  const types = ['wide', 'multi', 'shield'];
  const type = types[Math.floor(Math.random() * types.length)];
  const towardBottom = team !== 'top';
  game.powerups.push({
    id: uid('u'),
    type,
    x: monster.x,
    y: monster.y,
    vy: towardBottom ? 92 : -92,
    team: towardBottom ? 'bottom' : 'top',
    r: 13,
  });
}

function applyPowerup(game, power, paddle) {
  if (power.type === 'wide') {
    paddle.wideUntil = game.time + WIDE_MS / 1000;
    refreshPaddleWidth(paddle, game.time);
  } else if (power.type === 'multi') {
    if (game.balls.length < 4) {
      const extra = serveBall(game, paddle.team === 'bottom' ? 'up' : 'down');
      extra.x = paddle.x;
      extra.y = paddle.team === 'bottom' ? paddle.y - 28 : paddle.y + 28;
      game.balls.push(extra);
    }
  } else if (power.type === 'shield') {
    game.shields[paddle.team] = 1;
  }
  pushFx(game, 'power', { kind: power.type });
}

function resetBalls(game, dir) {
  game.balls = [serveBall(game, dir)];
  game.powerups = [];
}

function loseHeart(game) {
  if (game.shields.bottom > 0) {
    game.shields.bottom = 0;
    pushFx(game, 'shield');
    resetBalls(game, 'up');
    game.pause = 0.7;
    game.status = 'point';
    return;
  }
  game.hearts -= 1;
  game.combo = 0;
  pushFx(game, 'point');
  if (game.hearts <= 0) {
    endGame(game, 'monsters', 'hearts');
    return;
  }
  resetBalls(game, 'up');
  game.pause = POINT_PAUSE;
  game.status = 'point';
}

function scorePoint(game, team) {
  if (game.shields[team === 'bottom' ? 'top' : 'bottom'] > 0) {
    const defender = team === 'bottom' ? 'top' : 'bottom';
    game.shields[defender] = 0;
    pushFx(game, 'shield');
    resetBalls(game, defender === 'bottom' ? 'up' : 'down');
    game.pause = 0.7;
    game.status = 'point';
    return;
  }
  game.score[team] += 1;
  game.combo = 0;
  pushFx(game, 'point');
  if (game.score[team] >= WIN_SCORE) {
    endGame(game, team, 'score');
    return;
  }
  resetBalls(game, team === 'bottom' ? 'up' : 'down');
  game.pause = POINT_PAUSE;
  game.status = 'point';
  game.timer = MATCH_SECONDS;
}

function endGame(game, winner, reason) {
  game.status = 'ended';
  game.winner = winner;
  game.winReason = reason;
  game.pause = 0;
  pushFx(game, 'win');
}

function targetBounds(m) {
  const left = 16 + m.r;
  const right = ARENA_W - 16 - m.r;
  if (m.boss) return { left, right, top: 96, bottom: 250 };
  if (m.kind === 'bonus') return { left, right, top: 150, bottom: 460 };
  return { left, right, top: 150, bottom: 470 };
}

function bounceAxis(m, b) {
  if (m.x < b.left) {
    m.x = b.left;
    m.vx = Math.abs(m.vx);
  } else if (m.x > b.right) {
    m.x = b.right;
    m.vx = -Math.abs(m.vx);
  }
  if (m.y < b.top) {
    m.y = b.top;
    m.vy = Math.abs(m.vy);
  } else if (m.y > b.bottom) {
    m.y = b.bottom;
    m.vy = -Math.abs(m.vy);
  }
}

function stepInferno(m, dt, level, balls) {
  const e = infernoT(level);
  const box = targetBounds(m);
  m.flipTimer -= dt;
  if (m.flipTimer <= 0) {
    m.flipTimer = Math.max(0.16, (0.72 - e * 0.46) * (0.55 + Math.random() * 0.7));
    const burst = (240 + e * 280) * (m.boss ? 1.28 : 1);
    const ang = Math.random() * Math.PI * 2;
    m.vx = Math.cos(ang) * burst;
    m.vy = Math.sin(ang) * burst * (m.boss ? 0.7 : 0.92);
  }
  const jukeX = Math.sin(m.phase * (6.2 + e * 7.5) + m.jiggle) * (90 + e * 150);
  const jukeY = Math.cos(m.phase * (4.4 + e * 5.2) + 1.1) * (70 + e * 120);
  m.x += (m.vx + jukeX) * dt;
  m.y += (m.vy + jukeY) * dt;

  let nearest = null;
  let reach = (m.boss ? 92 : 74) + e * 40;
  for (const ball of balls || []) {
    const dx = m.x - ball.x;
    const dy = m.y - ball.y;
    const dist = Math.hypot(dx, dy);
    if (dist < reach && (!nearest || dist < nearest.dist)) nearest = { dx, dy, dist, ball };
  }
  if (nearest && nearest.dist > 1) {
    const nx = nearest.dx / nearest.dist;
    const ny = nearest.dy / nearest.dist;
    const closing = nearest.ball.vx * -nx + nearest.ball.vy * -ny;
    const boost = closing > 40 ? 1.55 : 0.8;
    const dodge = (280 + e * 340) * dt * (m.boss ? 1.2 : 1) * boost;
    m.x += nx * dodge;
    m.y += ny * dodge;
    m.vx += nx * (90 + e * 110);
    m.vy += ny * (70 + e * 90);
  }
  const cap = (m.boss ? 340 : 300) + e * 180;
  const sp = Math.hypot(m.vx, m.vy) || 1;
  if (sp > cap) {
    m.vx = (m.vx / sp) * cap;
    m.vy = (m.vy / sp) * cap;
  }
  bounceAxis(m, box);
}

function stepTarget(m, dt, level, balls) {
  const lvl = clampLevel(level);
  m.phase += dt;
  m.jiggle += dt * (m.type === 'angry' || m.boss || m.pattern === 'inferno' ? 9 : 3.4);
  if (m.hitFlash > 0) m.hitFlash -= dt;
  if (m.squash > 0) m.squash -= dt;
  if (m.pattern === 'inferno') {
    stepInferno(m, dt, lvl, balls);
    return;
  }
  const box = targetBounds(m);
  const scale = 0.85 + levelT(lvl) * 1.25;

  if (m.pattern === 'drift') {
    m.x += m.vx * dt * scale;
    m.y = m.baseY + Math.sin(m.phase * 1.3) * (5 + lvl * 0.6);
    m.y = clamp(m.y, box.top, box.bottom);
    bounceAxis(m, box);
    m.y = clamp(m.baseY + Math.sin(m.phase * 1.3) * (5 + lvl * 0.6), box.top, box.bottom);
  } else if (m.pattern === 'sine') {
    m.x += m.vx * dt * scale;
    const amp = 26 + lvl * 4.2;
    m.y = clamp(m.baseY + Math.sin(m.phase * (1.15 + lvl * 0.12)) * amp, box.top, box.bottom);
    bounceAxis(m, box);
    m.y = clamp(m.baseY + Math.sin(m.phase * (1.15 + lvl * 0.12)) * amp, box.top, box.bottom);
  } else if (m.pattern === 'weave') {
    m.x += m.vx * dt * scale;
    const amp = 32 + lvl * 3.2;
    const wave = Math.sin(m.phase * 2.3) * amp + Math.sin(m.phase * 0.85) * amp * 0.4;
    m.y = clamp(m.baseY + wave, box.top, box.bottom);
    bounceAxis(m, box);
    m.y = clamp(m.baseY + wave, box.top, box.bottom);
  } else if (m.pattern === 'dash') {
    m.dashTimer -= dt;
    if (m.dashTimer <= 0) {
      m.dashTimer = Math.max(0.38, 1.55 - lvl * 0.1);
      m.vx = (Math.random() < 0.5 ? -1 : 1) * (100 + lvl * 16);
      m.vy = (Math.random() < 0.5 ? -1 : 1) * (48 + lvl * 9);
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    bounceAxis(m, box);
  } else {
    m.x += m.vx * dt * scale;
    m.y += m.vy * dt * scale;
    bounceAxis(m, box);
  }
  if (Math.abs(m.vx) < 24) m.vx = (m.vx < 0 ? -1 : 1) * 48;
}

function updateTargets(game, dt) {
  const level = clampLevel(game.level);
  for (const m of game.monsters) stepTarget(m, dt, level, game.balls);
  for (const b of game.bonuses) stepTarget(b, dt, level, game.balls);

  if (game.style === 'challenge' && game.status === 'playing') {
    const floor = level <= 3 ? 2 : isInferno(level) ? 5 + Math.floor((level - 10) / 2) : 3;
    if (game.monsters.length < floor && game.time - game.lastMonsterSpawn > (isInferno(level) ? 1.35 : 2.2)) {
      game.lastMonsterSpawn = game.time;
      const angry = isInferno(level) ? Math.random() < 0.82 : level >= 5 && Math.random() < 0.45 + levelT(level) * 0.4;
      game.monsters.push(makeMonster({
        type: angry ? 'angry' : 'calm',
        x: rand(60, ARENA_W - 60),
        y: rand(210, 420),
        hp: isInferno(level) ? monsterHp(level, angry) : (angry ? (level >= 8 ? 3 : 2) : 1),
        level,
        index: game.monsters.length + 1,
      }));
    }
  }

  if (game.bonusTimer > 0) game.bonusTimer -= dt;
  if (game.bonusTimer <= 0 && game.bonuses.length < bonusGoal(level)) {
    game.bonuses.push(spawnBonus(game, game.bonuses.length + Math.floor(game.time)));
    game.bonusTimer = 1.6;
  }

  if (game.style === 'coop' && game.status === 'playing' && game.monsters.length === 0) {
    if (!game.bossPhase) {
      if (game.wave < wavesNeeded(level)) {
        game.wave += 1;
        spawnCoopWave(game);
        pushFx(game, 'wave');
      } else {
        spawnBoss(game);
      }
    }
  }
}

function collectBonus(game, ball, bonus) {
  game.bonuses = game.bonuses.filter((b) => b.id !== bonus.id);
  game.bonusTimer = 2.4;
  const team = ball.lastHit || 'bottom';
  const paddle = game.paddles.find((p) => p.team === team) || game.paddles[0];
  if (paddle) applyPowerup(game, { type: bonus.power || 'wide' }, paddle);
  pushFx(game, 'power', { x: bonus.x, y: bonus.y, kind: bonus.power });
}

function updatePowerups(game, dt) {
  for (const p of game.powerups) {
    p.y += p.vy * dt;
    p.x += Math.sin(game.time * 4 + p.y * 0.02) * 18 * dt;
  }
  const kept = [];
  for (const p of game.powerups) {
    let collected = false;
    for (const paddle of game.paddles) {
      if (paddle.team !== p.team) continue;
      if (Math.abs(p.x - paddle.x) < paddle.w / 2 + p.r && Math.abs(p.y - paddle.y) < paddle.h / 2 + p.r + 4) {
        applyPowerup(game, p, paddle);
        collected = true;
        break;
      }
    }
    if (!collected && p.y > 8 && p.y < ARENA_H - 8) kept.push(p);
  }
  game.powerups = kept;
}

function updateBalls(game, dt) {
  const survivors = [];
  for (const ball of game.balls) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.x < ball.r + 6) {
      ball.x = ball.r + 6;
      ball.vx = Math.abs(ball.vx);
      pushFx(game, 'wall');
    } else if (ball.x > ARENA_W - ball.r - 6) {
      ball.x = ARENA_W - ball.r - 6;
      ball.vx = -Math.abs(ball.vx);
      pushFx(game, 'wall');
    }

    if (game.style === 'coop' && ball.y < ball.r + 8) {
      ball.y = ball.r + 8;
      ball.vy = Math.abs(ball.vy);
      pushFx(game, 'wall');
    }

    for (const paddle of game.paddles) {
      if (!circleRect(ball, paddle)) continue;
      if (paddle.team === 'bottom' && ball.vy > 0) bouncePaddle(game, ball, paddle);
      else if (paddle.team === 'top' && ball.vy < 0) bouncePaddle(game, ball, paddle);
    }

    for (const monster of [...game.monsters]) {
      const dx = ball.x - monster.x;
      const dy = ball.y - monster.y;
      const rr = ball.r + monster.r;
      if (dx * dx + dy * dy <= rr * rr) {
        hitMonster(game, ball, monster);
        if (game.status !== 'playing') return;
      }
    }

    for (const bonus of [...(game.bonuses || [])]) {
      const dx = ball.x - bonus.x;
      const dy = ball.y - bonus.y;
      const rr = ball.r + bonus.r;
      if (dx * dx + dy * dy <= rr * rr) collectBonus(game, ball, bonus);
    }

    let alive = true;
    if (ball.y > ARENA_H + ball.r) {
      if (game.style === 'coop') {
        if (game.balls.length <= 1) {
          loseHeart(game);
          return;
        }
        alive = false;
      } else {
        if (game.balls.length <= 1) {
          scorePoint(game, 'top');
          return;
        }
        alive = false;
      }
    } else if (game.style === 'challenge' && ball.y < -ball.r) {
      if (game.balls.length <= 1) {
        scorePoint(game, 'bottom');
        return;
      }
      alive = false;
    }
    if (alive) survivors.push(ball);
  }
  game.balls = survivors.length ? survivors : [serveBall(game)];
}

function tickGame(game, dt) {
  if (!game || game.status === 'ended') return game;
  game.time += dt;
  game.frame = (game.frame || 0) + 1;
  game.fx = game.fx.filter((e) => e.seq > game.fxSeq - 12);

  for (const paddle of game.paddles) refreshPaddleWidth(paddle, game.time);
  moveHumanPaddles(game, dt);
  updateAi(game, dt);
  updateTargets(game, dt);

  if (game.status === 'countdown') {
    game.countdown -= dt;
    if (game.countdown <= 0) {
      game.status = 'playing';
      game.countdown = 0;
      pushFx(game, 'go');
    }
    return game;
  }

  if (game.status === 'point') {
    game.pause -= dt;
    if (game.pause <= 0) {
      game.status = 'playing';
      game.pause = 0;
    }
    return game;
  }

  if (game.status !== 'playing') return game;

  game.timer -= dt;
  if (game.timer <= 0) {
    game.timer = 0;
    if (game.style === 'challenge') {
      if (game.score.bottom === game.score.top) {
        game.timer = 15;
      } else {
        endGame(game, game.score.bottom > game.score.top ? 'bottom' : 'top', 'time');
        return game;
      }
    } else {
      loseHeart(game);
      if (game.status !== 'ended') game.timer = MATCH_SECONDS;
      return game;
    }
  }

  updatePowerups(game, dt);
  updateBalls(game, dt);
  return game;
}

function serializeGame(game) {
  if (!game) return null;
  return {
    mode: game.mode,
    style: game.style,
    skin: game.skin,
    difficulty: game.difficulty,
    level: game.level,
    autoLevel: game.autoLevel,
    frame: game.frame,
    status: game.status,
    countdown: Math.max(0, game.countdown),
    pause: game.pause,
    time: game.time,
    timer: Math.max(0, Math.ceil(game.timer)),
    stage: game.stage,
    wave: game.wave,
    stageLabel: game.stageLabel,
    score: game.score,
    hearts: game.hearts,
    combo: game.combo,
    winner: game.winner,
    winReason: game.winReason,
    shields: game.shields,
    boss: game.boss,
    fxSeq: game.fxSeq,
    fx: game.fx,
    balls: game.balls.map((b) => ({
      id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r, skin: b.skin,
    })),
    paddles: game.paddles.map((p) => ({
      id: p.id,
      slot: p.slot,
      team: p.team,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      minX: p.minX,
      maxX: p.maxX,
      ai: p.ai,
      wide: p.wideUntil > game.time,
    })),
    monsters: game.monsters.map((m) => ({
      id: m.id,
      type: m.type,
      x: m.x,
      y: m.y,
      vx: m.vx,
      vy: m.vy,
      r: m.r,
      hp: m.hp,
      maxHp: m.maxHp,
      hitFlash: m.hitFlash,
      squash: m.squash,
      jiggle: m.jiggle,
      boss: m.boss,
      pattern: m.pattern,
    })),
    bonuses: (game.bonuses || []).map((m) => ({
      id: m.id,
      type: m.power || 'wide',
      x: m.x,
      y: m.y,
      r: m.r,
      hitFlash: m.hitFlash,
      squash: m.squash,
      jiggle: m.jiggle,
      pattern: m.pattern,
    })),
    powerups: game.powerups.map((p) => ({
      id: p.id, type: p.type, x: p.x, y: p.y, r: p.r, team: p.team,
    })),
  };
}

function restartGame(room) {
  room.game = createGame({
    mode: room.mode,
    style: room.style,
    skin: room.skin,
    difficulty: room.difficulty,
    level: room.level,
    autoLevel: room.autoLevel,
  });
  room.status = 'playing';
}

module.exports = {
  createGame,
  tickGame,
  serializeGame,
  setPaddleTarget,
  restartGame,
  paddleLayout,
  HUMAN_COUNT,
};
