'use strict';

const { ARENA_W, ARENA_H, levelT, isInferno, infernoT, clampLevel } = require('./constants');

const PROFILES = {
  easy: { react: 0.38, speed: 170, error: 46, predict: 0.05 },
  medium: { react: 0.16, speed: 290, error: 18, predict: 0.22 },
  hard: { react: 0.05, speed: 430, error: 6, predict: 0.55 },
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function nearestBall(paddle, balls) {
  let best = null;
  let bestScore = Infinity;
  for (const ball of balls) {
    const approaching =
      paddle.team === 'top' ? ball.vy < 0 || ball.y < ARENA_H * 0.55 : ball.vy > 0 || ball.y > ARENA_H * 0.45;
    const dist = Math.abs(ball.x - paddle.x) + Math.abs(ball.y - paddle.y) * 0.35;
    const score = approaching ? dist : dist + 180;
    if (score < bestScore) {
      bestScore = score;
      best = ball;
    }
  }
  return best;
}

function updateAi(game, dt) {
  const profile = PROFILES[game.difficulty] || PROFILES.medium;
  const level = clampLevel(game.level);
  const extreme = isInferno(level);
  const e = infernoT(level);
  const speedScale = extreme ? 1.85 + e * 0.7 : 0.72 + levelT(level) * 0.85;
  const reactScale = extreme ? Math.max(0.22, 0.55 - e * 0.28) : 1;
  const errorScale = extreme ? Math.max(0.18, 0.45 - e * 0.25) : 1;
  for (const paddle of game.paddles) {
    if (!paddle.ai) continue;
    paddle.aiClock = (paddle.aiClock || 0) + dt;
    if (paddle.aiClock >= profile.react * reactScale) {
      paddle.aiClock = 0;
      const ball = nearestBall(paddle, game.balls);
      if (!ball) {
        paddle.targetX = (paddle.minX + paddle.maxX) / 2;
      } else {
        const look = profile.predict * (extreme ? 1.25 + e * 0.35 : 1);
        const predicted = ball.x + ball.vx * look;
        const wobble = (Math.random() * 2 - 1) * profile.error * errorScale;
        paddle.targetX = clamp(predicted + wobble, paddle.minX, paddle.maxX);
      }
    }
    const target = paddle.targetX == null ? paddle.x : paddle.targetX;
    const dx = target - paddle.x;
    const step = profile.speed * speedScale * dt;
    if (Math.abs(dx) <= step) paddle.x = target;
    else paddle.x += Math.sign(dx) * step;
    paddle.x = clamp(paddle.x, paddle.minX, paddle.maxX);
  }
}

module.exports = { updateAi, PROFILES };
