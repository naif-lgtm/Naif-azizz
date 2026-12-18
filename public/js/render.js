(function (global) {
  const ARENA_W = 360;
  const ARENA_H = 640;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function drawPattern(ctx, w, h) {
    ctx.fillStyle = '#f7e4ee';
    ctx.fillRect(0, 0, w, h);
    const colors = ['#f3cfe0', '#e4d4f4', '#f8d7c8', '#d9eef6'];
    for (let y = -20; y < h + 40; y += 46) {
      for (let x = -20; x < w + 40; x += 46) {
        const i = ((x + y) / 46) % 4;
        ctx.fillStyle = colors[Math.abs(i) % colors.length];
        ctx.globalAlpha = 0.55;
        if ((x + y) % 92 === 0) {
          ctx.beginPath();
          ctx.moveTo(x, y + 18);
          ctx.lineTo(x + 18, y);
          ctx.lineTo(x + 36, y + 18);
          ctx.closePath();
          ctx.fill();
        } else if ((x * 3 + y) % 5 === 0) {
          ctx.beginPath();
          ctx.arc(x + 10, y + 10, 10, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(x + 6, y + 6, 16, 16);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawArena(ctx, x, y, w, h) {
    ctx.save();
    ctx.shadowColor = 'rgba(120, 70, 110, 0.16)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundRect(ctx, x, y, w, h, 28);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, x, y, w, h, 28);
    ctx.clip();
    ctx.strokeStyle = 'rgba(180, 160, 190, 0.18)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const lx = x + (w * i) / 6;
      ctx.beginPath();
      ctx.moveTo(lx, y + 10);
      ctx.lineTo(lx, y + h - 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSmileBall(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r);
    g.addColorStop(0, '#efe4fb');
    g.addColorStop(1, '#c4aee6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2a4a';
    ctx.beginPath();
    ctx.arc(x - r * 0.32, y - r * 0.12, r * 0.12, 0, Math.PI * 2);
    ctx.arc(x + r * 0.32, y - r * 0.12, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b2a4a';
    ctx.lineWidth = Math.max(1.6, r * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y + r * 0.08, r * 0.38, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  function drawFootball(ctx, x, y, r) {
    ctx.fillStyle = '#f7f7f7';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const px = x + Math.cos(a) * r * 0.38;
      const py = y + Math.sin(a) * r * 0.38;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawStarBall(ctx, x, y, r) {
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0b429';
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 0.72 : r * 0.32;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawBall(ctx, ball, trail) {
    for (let i = 0; i < trail.length; i += 1) {
      const p = trail[i];
      const a = (i + 1) / trail.length;
      const radius = ball.r * (0.22 + a * 0.42);
      ctx.fillStyle = `rgba(214, 190, 236, ${0.18 + a * 0.42})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + a * 0.4})`;
      ctx.beginPath();
      ctx.arc(p.x - radius * 0.28, p.y - radius * 0.28, radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ball.skin === 'football') drawFootball(ctx, ball.x, ball.y, ball.r);
    else if (ball.skin === 'star') drawStarBall(ctx, ball.x, ball.y, ball.r);
    else drawSmileBall(ctx, ball.x, ball.y, ball.r);
  }

  function drawPaddle(ctx, p) {
    const x = p.x - p.w / 2;
    const y = p.y - p.h / 2;
    roundRect(ctx, x, y, p.w, p.h, p.h / 2);
    ctx.fillStyle = p.team === 'bottom' ? '#7ec8e3' : '#f4a08a';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRect(ctx, x + 6, y + 3, p.w - 12, 4, 2);
    ctx.fill();
  }

  function face(ctx, x, y, r, mood, time, seed) {
    const blink = Math.sin(time * 2.1 + seed) > 0.93 ? 0.18 : 1;
    const wide = mood === 'angry' ? 1.15 : 1;
    ctx.fillStyle = '#3b2a4a';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.12, r * 0.13 * wide, r * 0.16 * blink, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.32, y - r * 0.12, r * 0.13 * wide, r * 0.16 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    if (blink > 0.5) {
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.16, r * 0.045, 0, Math.PI * 2);
      ctx.arc(x + r * 0.36, y - r * 0.16, r * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 150, 170, 0.85)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.48, y + r * 0.12, r * 0.12, r * 0.07, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.48, y + r * 0.12, r * 0.12, r * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b2a4a';
    ctx.lineWidth = Math.max(1.6, r * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (mood === 'calm' || mood === 'orb') {
      ctx.arc(x, y + r * 0.16, r * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
    } else {
      ctx.moveTo(x - r * 0.34, y - r * 0.34);
      ctx.lineTo(x - r * 0.12, y - r * 0.2);
      ctx.moveTo(x + r * 0.34, y - r * 0.34);
      ctx.lineTo(x + r * 0.12, y - r * 0.2);
      ctx.moveTo(x - r * 0.22, y + r * 0.34);
      ctx.quadraticCurveTo(x, y + r * 0.16, x + r * 0.22, y + r * 0.34);
    }
    ctx.stroke();
  }

  function drawMonster(ctx, m, time) {
    const wobble = Math.sin((m.jiggle || 0) + time * (m.type === 'angry' ? 8 : 3)) * (m.type === 'angry' ? 0.12 : 0.06);
    const squash = m.squash > 0 ? 1.22 : 1;
    const stretch = m.squash > 0 ? 0.78 : 1 + Math.sin(time * 4 + (m.jiggle || 0)) * 0.04;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(wobble);
    ctx.scale(squash, stretch);
    if (m.hitFlash > 0) ctx.globalAlpha = 0.72;
    const r = m.r;
    if (m.boss) {
      ctx.fillStyle = '#f0c14a';
      ctx.beginPath();
      ctx.moveTo(-18, -r + 6);
      ctx.lineTo(-10, -r - 16);
      ctx.lineTo(0, -r + 2);
      ctx.lineTo(10, -r - 16);
      ctx.lineTo(18, -r + 6);
      ctx.closePath();
      ctx.fill();
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 4, 0, 0, r);
      g.addColorStop(0, '#f7c6ef');
      g.addColorStop(1, '#d98ad6');
      ctx.fillStyle = g;
    } else if (m.type === 'angry') {
      ctx.fillStyle = '#f0a15a';
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + time * 0.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
        ctx.lineTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8));
        ctx.lineTo(Math.cos(a + 0.28) * (r - 2), Math.sin(a + 0.28) * (r - 2));
        ctx.fill();
      }
      const g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, 3, 0, 0, r);
      g.addColorStop(0, '#ffd0a2');
      g.addColorStop(1, '#f09a4e');
      ctx.fillStyle = g;
    } else {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 3, 0, 0, r);
      g.addColorStop(0, '#d7f0ff');
      g.addColorStop(1, '#7eb7e4');
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    if (m.pattern === 'inferno') {
      ctx.strokeStyle = '#ff6a45';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.32, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
    face(ctx, 0, 0, r, m.type === 'angry' || m.boss ? 'angry' : 'calm', time, m.jiggle || 0);
    if (m.hitFlash > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    if (m.maxHp > 1 && !m.boss) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(m.x - 12, m.y + m.r + 6, 24, 4);
      ctx.fillStyle = '#ef7d57';
      ctx.fillRect(m.x - 12, m.y + m.r + 6, 24 * (m.hp / m.maxHp), 4);
    }
  }

  function drawBonus(ctx, b, time) {
    const squash = b.squash > 0 ? 1.18 : 1;
    ctx.save();
    ctx.translate(b.x, b.y + Math.sin(time * 5 + (b.jiggle || 0)) * 2);
    ctx.scale(squash, 2 - squash);
    const r = b.r;
    const g = ctx.createRadialGradient(-3, -4, 2, 0, 0, r);
    g.addColorStop(0, '#fff6c8');
    g.addColorStop(1, b.type === 'shield' ? '#8eb6f5' : b.type === 'multi' ? '#f2c14e' : '#8ed7a4');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    face(ctx, 0, 0, r, 'orb', time, b.jiggle || 1);
    ctx.restore();
  }

  function drawPowerup(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    roundRect(ctx, -14, -14, 28, 28, 8);
    ctx.fillStyle = p.type === 'wide' ? '#9ad7a8' : p.type === 'multi' ? '#f2d27a' : '#9bb7f0';
    ctx.fill();
    ctx.fillStyle = '#3b2a4a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = p.type === 'wide' ? '↔' : p.type === 'multi' ? '●●' : 'درع';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

  function drawShield(ctx, team, arena) {
    ctx.save();
    ctx.strokeStyle = team === 'bottom' ? 'rgba(126,200,227,0.9)' : 'rgba(244,160,138,0.9)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    const y = team === 'bottom' ? arena.y + arena.h - 10 : arena.y + 10;
    ctx.beginPath();
    ctx.moveTo(arena.x + 24, y);
    ctx.lineTo(arena.x + arena.w - 24, y);
    ctx.stroke();
    ctx.restore();
  }

  function drawBossBar(ctx, boss, arena) {
    if (!boss) return;
    const w = arena.w * 0.62;
    const x = arena.x + (arena.w - w) / 2;
    const y = arena.y + 16;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    roundRect(ctx, x - 4, y - 4, w + 8, 18, 8);
    ctx.fill();
    ctx.fillStyle = '#f0d0ea';
    roundRect(ctx, x, y, w, 10, 6);
    ctx.fill();
    ctx.fillStyle = '#d45bb5';
    roundRect(ctx, x, y, Math.max(8, w * (boss.hp / boss.maxHp)), 10, 6);
    ctx.fill();
    ctx.fillStyle = '#6a3d72';
    ctx.font = 'bold 12px "Noto Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('شريط طاقة الزعيم', arena.x + arena.w / 2, y + 26);
  }

  function drawConfetti(ctx, bits, w, h) {
    for (const b of bits) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.fillStyle = b.c;
      ctx.fillRect(-4, -6, 8, 12);
      ctx.restore();
    }
  }

  function createRenderer(canvas) {
    const ctx = canvas.getContext('2d');
    const trails = new Map();
    let confetti = [];
    let sparks = [];
    let seenFx = 0;
    let view = { x: 0, y: 0, w: 0, h: 0, scale: 1 };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function layout(cssW, cssH) {
      const pad = 8;
      const scale = Math.min((cssW - pad * 2) / ARENA_W, (cssH - pad * 2) / ARENA_H);
      const w = ARENA_W * scale;
      const h = ARENA_H * scale;
      view = {
        x: (cssW - w) / 2,
        y: (cssH - h) / 2,
        w,
        h,
        scale,
      };
    }

    function toArena(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = (clientX - rect.left - view.x) / view.scale;
      const y = (clientY - rect.top - view.y) / view.scale;
      return { x, y };
    }

    function spawnConfetti(cssW) {
      confetti = Array.from({ length: 80 }, () => ({
        x: Math.random() * cssW,
        y: -20 - Math.random() * 80,
        v: 1.6 + Math.random() * 2.4,
        r: Math.random() * Math.PI,
        c: ['#f4a08a', '#7ec8e3', '#cbb6ea', '#f0c14a', '#9ad7a8'][Math.floor(Math.random() * 5)],
      }));
    }

    function draw(state, opts) {
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      layout(cssW, cssH);
      drawPattern(ctx, cssW, cssH);
      if (!state) return view;
      drawArena(ctx, view.x, view.y, view.w, view.h);

      ctx.save();
      ctx.beginPath();
      roundRect(ctx, view.x, view.y, view.w, view.h, 28);
      ctx.clip();
      ctx.translate(view.x, view.y);
      ctx.scale(view.scale, view.scale);

      const interp = opts && opts.interp != null ? opts.interp : 1;
      const prev = opts && opts.prev;

      if (state.shields) {
        if (state.shields.bottom) drawShield(ctx, 'bottom', { x: 0, y: 0, w: ARENA_W, h: ARENA_H });
        if (state.shields.top) drawShield(ctx, 'top', { x: 0, y: 0, w: ARENA_W, h: ARENA_H });
      }

      const monsters = (state.monsters || []).map((m) => {
        if (!prev) return m;
        const old = (prev.monsters || []).find((p) => p.id === m.id);
        if (!old) return m;
        return { ...m, x: lerp(old.x, m.x, Math.min(1, interp)), y: lerp(old.y, m.y, Math.min(1, interp)) };
      });
      const bonuses = (state.bonuses || []).map((m) => {
        if (!prev) return m;
        const old = (prev.bonuses || []).find((p) => p.id === m.id);
        if (!old) return m;
        return { ...m, x: lerp(old.x, m.x, Math.min(1, interp)), y: lerp(old.y, m.y, Math.min(1, interp)) };
      });
      for (const m of monsters) drawMonster(ctx, m, state.time || 0);
      for (const b of bonuses) drawBonus(ctx, b, state.time || 0);
      for (const p of state.powerups || []) drawPowerup(ctx, p);
      if ((state.fxSeq || 0) > seenFx) {
        for (const ev of state.fx || []) {
          if (ev.seq > seenFx && (ev.type === 'pop' || ev.type === 'power' || ev.type === 'hit') && ev.x != null) {
            for (let i = 0; i < 8; i += 1) {
              sparks.push({
                x: ev.x, y: ev.y, life: 0.45,
                vx: Math.cos((i / 8) * Math.PI * 2) * 70,
                vy: Math.sin((i / 8) * Math.PI * 2) * 70,
                c: ['#fff', '#ffe08a', '#f4a08a', '#cbb6ea'][i % 4],
              });
            }
          }
        }
        seenFx = state.fxSeq;
      }
      sparks = sparks.filter((s) => s.life > 0);
      for (const s of sparks) {
        s.life -= 0.016;
        s.x += s.vx * 0.016;
        s.y += s.vy * 0.016;
        ctx.globalAlpha = Math.max(0, s.life * 2);
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      for (const paddle of state.paddles || []) {
        let drawn = paddle;
        if (opts && opts.localSlot === paddle.slot && opts.localX != null) {
          drawn = { ...paddle, x: opts.localX };
        } else if (prev) {
          const old = (prev.paddles || []).find((p) => p.id === paddle.id);
          if (old) drawn = { ...paddle, x: lerp(old.x, paddle.x, interp) };
        }
        drawPaddle(ctx, drawn);
      }

      for (const ball of state.balls || []) {
        let drawn = ball;
        if (prev) {
          const old = (prev.balls || []).find((b) => b.id === ball.id);
          if (old) {
            drawn = {
              ...ball,
              x: lerp(old.x, ball.x, interp),
              y: lerp(old.y, ball.y, interp),
            };
          }
        }
        const trail = trails.get(ball.id) || [];
        trail.push({ x: drawn.x, y: drawn.y });
        if (trail.length > 18) trail.shift();
        trails.set(ball.id, trail);
        drawBall(ctx, drawn, trail);
      }

      if (state.boss && state.boss.hp > 0) drawBossBar(ctx, state.boss, { x: 0, y: 0, w: ARENA_W, h: ARENA_H });

      if (state.style === 'coop') {
        ctx.fillStyle = '#6a3d72';
        ctx.font = 'bold 16px "Noto Sans Arabic", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`كومبو ${state.combo || 0}`, ARENA_W - 18, 28);
      }

      if (state.status === 'countdown') {
        ctx.fillStyle = 'rgba(74,53,88,0.82)';
        ctx.font = 'bold 64px "Noto Sans Arabic", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(Math.ceil(state.countdown || 0) || 1), ARENA_W / 2, ARENA_H / 2);
      }

      ctx.restore();

      if (state.status === 'ended') {
        if (!confetti.length) spawnConfetti(cssW);
        for (const b of confetti) {
          b.y += b.v;
          b.r += 0.08;
          if (b.y > cssH + 20) b.y = -10;
        }
        drawConfetti(ctx, confetti, cssW, cssH);
      } else {
        confetti = [];
      }

      return view;
    }

    return { resize, draw, toArena, view: () => view };
  }

  global.GameRender = { createRenderer, ARENA_W, ARENA_H };
})(window);
