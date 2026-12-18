'use strict';

const ARENA_W = 360;
const ARENA_H = 640;
const TICK_HZ = 60;
const BROADCAST_EVERY = 2; // 30 fps snapshots
const WIN_SCORE = 5;
const MATCH_SECONDS = 99;
const COUNTDOWN_SECONDS = 3;
const POINT_PAUSE = 1.15;
const RECONNECT_MS = 20000;
const ROOM_IDLE_MS = 30 * 60 * 1000;

const BALL_R = 15;
const BALL_SPEED = 268;
const BALL_SPEED_MAX = 540;
const BALL_SPEED_GAIN = 1.048;

const PADDLE_H = 16;
const PADDLE_W = 86;
const PADDLE_W_WIDE = 128;
const PADDLE_INSET = 28;
const WIDE_MS = 8000;

const MODES = ['1v1', '2v2', '1cpu', '2cpu'];
const STYLES = ['challenge', 'coop'];
const SKINS = ['smile', 'football', 'star'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];

const HUMAN_COUNT = {
  '1v1': 2,
  '2v2': 4,
  '1cpu': 1,
  '2cpu': 2,
};

const POWERUPS = ['wide', 'multi', 'shield'];
const LEVEL_MIN = 1;
const LEVEL_MAX = 15;
const CLASSIC_MAX = 9;
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function clampLevel(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return LEVEL_MIN;
  return Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, n));
}

function isInferno(level) {
  return clampLevel(level) >= 10;
}

// Levels 1–9 keep the original 1–10 curve: t = (level - 1) / 9.
// Levels 10–15 do not use this slope.
function levelT(level) {
  const n = Math.min(clampLevel(level), CLASSIC_MAX);
  return (n - 1) / CLASSIC_MAX;
}

// 0 at level 10, 1 at level 15.
function infernoT(level) {
  const n = clampLevel(level);
  if (n < 10) return 0;
  return (n - 10) / (LEVEL_MAX - 10);
}

function arabicNum(n) {
  return String(n).replace(/\d/g, (d) => AR_DIGITS[d] || d);
}

function levelLabel(level) {
  return `المستوى ${arabicNum(clampLevel(level))}`;
}

module.exports = {
  ARENA_W,
  ARENA_H,
  TICK_HZ,
  BROADCAST_EVERY,
  WIN_SCORE,
  MATCH_SECONDS,
  COUNTDOWN_SECONDS,
  POINT_PAUSE,
  RECONNECT_MS,
  ROOM_IDLE_MS,
  BALL_R,
  BALL_SPEED,
  BALL_SPEED_MAX,
  BALL_SPEED_GAIN,
  PADDLE_H,
  PADDLE_W,
  PADDLE_W_WIDE,
  PADDLE_INSET,
  WIDE_MS,
  MODES,
  STYLES,
  SKINS,
  DIFFICULTIES,
  HUMAN_COUNT,
  POWERUPS,
  LEVEL_MIN,
  LEVEL_MAX,
  CLASSIC_MAX,
  clampLevel,
  isInferno,
  levelT,
  infernoT,
  arabicNum,
  levelLabel,
};
