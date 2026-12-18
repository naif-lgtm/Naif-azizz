(function (global) {
  const ARENA_W = 360;
  const ARENA_H = 640;
  let uiLang = 'ar';

  function arabicDigits(n) {
    return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d] || d);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function drawPattern(ctx, w, h) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#7af0ff');
    sky.addColorStop(0.55, '#4cc8ff');
    sky.addColorStop(1, '#3aa0ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const dots = ['#ffe14a', '#ff4d9a', '#7dff6a', '#8d5bff', '#ffffff'];
    for (let i = 0; i < 36; i += 1) {
      const x = (i * 97 + 24) % Math.max(1, w);
      const y = (i * 61 + 18) % Math.max(1, h);
      ctx.globalAlpha = i % 5 === 4 ? 0.7 : 0.92;
      ctx.fillStyle = dots[i % dots.length];
      ctx.beginPath();
      if (i % 3 === 0) {
        ctx.moveTo(x, y - 12);
        ctx.lineTo(x + 11, y + 8);
        ctx.lineTo(x - 11, y + 8);
        ctx.closePath();
      } else {
        ctx.arc(x, y, 8 + (i % 4) * 3, 0, Math.PI * 2);
      }
      ctx.fill();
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
    ctx.shadowColor = 'rgba(18, 90, 180, 0.28)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    roundRect(ctx, x, y, w, h, 28);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, x, y, w, h, 28);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 77, 90, 0.16)';
    ctx.fillRect(x, y, w, 54);
    ctx.fillStyle = 'rgba(0, 214, 255, 0.18)';
    ctx.fillRect(x, y + h - 54, w, 54);
    ctx.strokeStyle = 'rgba(255, 196, 0, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.moveTo(x + 18, y + h / 2);
    ctx.lineTo(x + w - 18, y + h / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    roundRect(ctx, x + 5, y + 5, w - 10, h - 10, 24);
    ctx.strokeStyle = '#12c6ff';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();
  }

  const ROCKETS = {
    smile: {
      body0: '#fff1a0',
      body1: '#ff8a1a',
      body2: '#ff3b1f',
      nose: '#ff2d55',
      fin: '#ffe14a',
      fin2: '#ff7a18',
      window: '#7cf6ff',
      flame: ['#fff7c2', '#ffd23a', '#ff6a00', '#ff1744'],
    },
    football: {
      body0: '#e7fbff',
      body1: '#3ad4ff',
      body2: '#1560ff',
      nose: '#b8f6ff',
      fin: '#7af0ff',
      fin2: '#1a6dff',
      window: '#fff4a8',
      flame: ['#fff7c2', '#ffd23a', '#ff6a00', '#ff3b1f'],
    },
    star: {
      body0: '#fff6c2',
      body1: '#ffd23a',
      body2: '#ff9f1c',
      nose: '#ff7a18',
      fin: '#ffe14a',
      fin2: '#ff5a12',
      window: '#7cf6ff',
      flame: ['#ffffff', '#ffe566', '#ff8a00', '#ff3d00'],
    },
  };

  function rocketPalette(skin) {
    return ROCKETS[skin] || ROCKETS.smile;
  }

  function drawFlameTrail(ctx, trail, ball, time) {
    const pal = rocketPalette(ball.skin);
    for (let i = 0; i < trail.length; i += 1) {
      const p = trail[i];
      const next = trail[Math.min(trail.length - 1, i + 1)];
      const a = (i + 1) / trail.length;
      const ang = Math.atan2(next.y - p.y, next.x - p.x);
      const bulk = ball.skin === 'star' ? 1.4 : ball.skin === 'football' ? 0.72 : 1;
      const flick = 0.78 + Math.sin(time * 34 + i * 1.3) * 0.2;
      const rad = ball.r * (0.28 + a * 0.85) * flick * bulk;
      ctx.globalAlpha = 0.12 + a * 0.72;
      ctx.fillStyle = a > 0.72 ? pal.flame[0] : a > 0.4 ? pal.flame[1] : pal.flame[2];
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad * 1.35, rad * 0.62, ang, 0, Math.PI * 2);
      ctx.fill();
      if (i % 3 === 0) {
        ctx.globalAlpha = 0.18 + a * 0.35;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawExhaust(ctx, r, time, pal, reach, spread) {
    const flick = 0.78 + Math.sin(time * 42) * 0.16 + Math.sin(time * 73) * 0.08;
    const len = reach * flick;
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, -spread);
    ctx.quadraticCurveTo(-len, -spread * 0.2, -len * 1.08, 0);
    ctx.quadraticCurveTo(-len, spread * 0.2, -r * 0.15, spread);
    ctx.quadraticCurveTo(-r * 0.55, 0, -r * 0.15, -spread);
    ctx.fillStyle = pal.flame[3];
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.05, -spread * 0.62);
    ctx.quadraticCurveTo(-len * 0.72, 0, -r * 0.05, spread * 0.62);
    ctx.quadraticCurveTo(-r * 0.4, 0, -r * 0.05, -spread * 0.62);
    ctx.fillStyle = pal.flame[1];
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.02, -spread * 0.28);
    ctx.quadraticCurveTo(-len * 0.42, 0, r * 0.02, spread * 0.28);
    ctx.fillStyle = pal.flame[0];
    ctx.fill();
  }

  function drawRocketFace(ctx, x, y, s) {
    ctx.fillStyle = '#1b2a78';
    ctx.beginPath();
    ctx.arc(x - s * 0.28, y - s * 0.08, s * 0.16, 0, Math.PI * 2);
    ctx.arc(x + s * 0.28, y - s * 0.08, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b2a78';
    ctx.lineWidth = Math.max(1.1, s * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y + s * 0.12, s * 0.36, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  function drawTiltedRocket(ctx, r, time, pal) {
    drawExhaust(ctx, r, time, pal, r * 2.05, r * 0.42);
    ctx.fillStyle = pal.fin;
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, -r * 0.42);
    ctx.lineTo(-r * 1.25, -r * 1.15);
    ctx.lineTo(r * 0.42, -r * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.fin2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.05, r * 0.4);
    ctx.lineTo(-r * 0.42, r * 0.78);
    ctx.lineTo(r * 0.28, r * 0.42);
    ctx.closePath();
    ctx.fill();
    const body = ctx.createLinearGradient(0, -r, 0, r);
    body.addColorStop(0, pal.body0);
    body.addColorStop(0.45, pal.body1);
    body.addColorStop(1, pal.body2);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.28);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.62, r * 0.55, -r * 0.48);
    ctx.lineTo(r * 0.72, r * 0.22);
    ctx.quadraticCurveTo(r * 0.1, r * 0.58, -r * 0.55, r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(r * 0.05, -r * 0.28, r * 0.38, r * 0.1, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.nose;
    ctx.beginPath();
    ctx.moveTo(r * 0.48, -r * 0.46);
    ctx.lineTo(r * 1.45, -r * 0.18);
    ctx.lineTo(r * 0.7, r * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.window;
    ctx.beginPath();
    ctx.ellipse(r * 0.12, -r * 0.02, r * 0.28, r * 0.24, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawRocketFace(ctx, r * 0.1, -r * 0.02, r * 0.55);
  }

  function drawTallRocket(ctx, r, time, pal) {
    drawExhaust(ctx, r, time, pal, r * 2.35, r * 0.22);
    ctx.fillStyle = pal.fin;
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, -r * 0.2);
    ctx.lineTo(-r * 0.85, -r * 0.72);
    ctx.lineTo(r * 0.35, -r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, r * 0.2);
    ctx.lineTo(-r * 0.85, r * 0.72);
    ctx.lineTo(r * 0.35, r * 0.18);
    ctx.closePath();
    ctx.fill();
    const body = ctx.createLinearGradient(0, -r, 0, r);
    body.addColorStop(0, pal.body0);
    body.addColorStop(0.5, pal.body1);
    body.addColorStop(1, pal.body2);
    ctx.fillStyle = body;
    roundRect(ctx, -r * 0.85, -r * 0.24, r * 2.15, r * 0.48, r * 0.24);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    roundRect(ctx, -r * 0.2, -r * 0.18, r * 0.9, r * 0.07, r * 0.04);
    ctx.fill();
    ctx.fillStyle = pal.nose;
    ctx.beginPath();
    ctx.moveTo(r * 1.15, -r * 0.16);
    ctx.lineTo(r * 2.35, 0);
    ctx.lineTo(r * 1.15, r * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.window;
    ctx.shadowColor = '#fff4a8';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(r * 0.35, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawRocketFace(ctx, r * 0.35, 0, r * 0.32);
  }

  function drawWideRocket(ctx, r, time, pal) {
    drawExhaust(ctx, r, time, pal, r * 2.15, r * 0.72);
    ctx.fillStyle = pal.fin;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.85, -r * 0.95, -r * 0.15, -r * 1.05);
    ctx.quadraticCurveTo(r * 0.15, -r * 0.85, r * 0.25, -r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, r * 0.55);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.95, -r * 0.15, r * 1.05);
    ctx.quadraticCurveTo(r * 0.15, r * 0.85, r * 0.25, r * 0.5);
    ctx.closePath();
    ctx.fill();
    const body = ctx.createLinearGradient(0, -r, 0, r);
    body.addColorStop(0, pal.body0);
    body.addColorStop(0.55, pal.body1);
    body.addColorStop(1, pal.body2);
    ctx.fillStyle = body;
    roundRect(ctx, -r * 0.72, -r * 0.62, r * 1.55, r * 1.24, r * 0.58);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    roundRect(ctx, -r * 0.15, -r * 0.48, r * 0.7, r * 0.16, r * 0.08);
    ctx.fill();
    ctx.fillStyle = pal.nose;
    ctx.beginPath();
    ctx.moveTo(r * 0.62, -r * 0.42);
    ctx.quadraticCurveTo(r * 1.25, 0, r * 0.62, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.window;
    ctx.beginPath();
    ctx.arc(r * 0.05, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawRocketFace(ctx, r * 0.05, 0, r * 0.7);
  }

  function drawRocket(ctx, ball, angle, time) {
    const pal = rocketPalette(ball.skin);
    const slant = ball.skin === 'smile' ? -0.52 : 0;
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(angle + slant);
    if (ball.skin === 'football') drawTallRocket(ctx, ball.r, time, pal);
    else if (ball.skin === 'star') drawWideRocket(ctx, ball.r, time, pal);
    else drawTiltedRocket(ctx, ball.r, time, pal);
    ctx.restore();
  }

  function drawPaddle(ctx, p) {
    const x = p.x - p.w / 2;
    const y = p.y - p.h / 2;
    roundRect(ctx, x, y, p.w, p.h, p.h / 2);
    const g = ctx.createLinearGradient(x, y, x, y + p.h);
    if (p.team === 'bottom') {
      g.addColorStop(0, '#b8fbff');
      g.addColorStop(0.45, '#00e5ff');
      g.addColorStop(1, '#0094ff');
    } else {
      g.addColorStop(0, '#ffe08a');
      g.addColorStop(0.4, '#ff7a3c');
      g.addColorStop(1, '#ff2d4a');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = p.team === 'bottom' ? '#0a6cff' : '#c41230';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    roundRect(ctx, x + 8, y + 2.5, p.w - 16, 4.5, 2);
    ctx.fill();
  }

  function face(ctx, x, y, r, mood, time, seed) {
    const blink = Math.sin(time * 2.1 + seed) > 0.93 ? 0.18 : 1;
    const wide = mood === 'angry' ? 1.15 : 1;
    ctx.fillStyle = '#1b2a78';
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
    ctx.fillStyle = 'rgba(255, 77, 154, 0.9)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.48, y + r * 0.12, r * 0.12, r * 0.07, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.48, y + r * 0.12, r * 0.12, r * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b2a78';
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
    const calmSets = [
      ['#e9fbff', '#14c8ff'],
      ['#fff6c2', '#ffc400'],
      ['#e8ffc8', '#3ee06a'],
      ['#ffe0f4', '#ff4d9a'],
    ];
    if (m.boss) {
      ctx.fillStyle = '#ffe14a';
      ctx.beginPath();
      ctx.moveTo(-18, -r + 6);
      ctx.lineTo(-10, -r - 16);
      ctx.lineTo(0, -r + 2);
      ctx.lineTo(10, -r - 16);
      ctx.lineTo(18, -r + 6);
      ctx.closePath();
      ctx.fill();
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 4, 0, 0, r);
      g.addColorStop(0, '#ffe0f6');
      g.addColorStop(1, '#ff2d8a');
      ctx.fillStyle = g;
    } else if (m.type === 'angry') {
      ctx.fillStyle = '#ffe14a';
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + time * 0.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
        ctx.lineTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8));
        ctx.lineTo(Math.cos(a + 0.28) * (r - 2), Math.sin(a + 0.28) * (r - 2));
        ctx.fill();
      }
      const g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, 3, 0, 0, r);
      g.addColorStop(0, '#fff1a8');
      g.addColorStop(1, '#ff5a12');
      ctx.fillStyle = g;
    } else {
      const pair = calmSets[Math.abs(Math.round((m.x || 0) / 17 + (m.jiggle || 0))) % calmSets.length];
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 3, 0, 0, r);
      g.addColorStop(0, pair[0]);
      g.addColorStop(1, pair[1]);
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    if (m.pattern === 'inferno') {
      ctx.strokeStyle = '#ff2d00';
      ctx.lineWidth = 3.5;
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
      ctx.fillStyle = '#ff3d00';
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
    g.addColorStop(1, b.type === 'shield' ? '#3d8bff' : b.type === 'multi' ? '#ffc400' : '#3ee06a');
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
    ctx.fillStyle = p.type === 'wide' ? '#3ee06a' : p.type === 'multi' ? '#ffc400' : '#3d8bff';
    ctx.fill();
    ctx.fillStyle = '#1b2a78';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = p.type === 'wide' ? '↔' : p.type === 'multi' ? '●●' : (uiLang === 'en' ? 'Shield' : 'درع');
    ctx.font = p.type === 'shield' && uiLang === 'en' ? 'bold 8px sans-serif' : 'bold 11px sans-serif';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

  function drawShield(ctx, team, arena) {
    ctx.save();
    ctx.strokeStyle = team === 'bottom' ? 'rgba(0,229,255,0.95)' : 'rgba(255,61,74,0.95)';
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
    ctx.fillStyle = '#ffe0f4';
    roundRect(ctx, x, y, w, 10, 6);
    ctx.fill();
    ctx.fillStyle = '#ff2d8a';
    roundRect(ctx, x, y, Math.max(8, w * (boss.hp / boss.maxHp)), 10, 6);
    ctx.fill();
    ctx.fillStyle = '#7a1b78';
    ctx.font = 'bold 12px "Noto Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(uiLang === 'en' ? 'Boss Energy' : 'شريط طاقة الزعيم', arena.x + arena.w / 2, y + 26);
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
    const headings = new Map();
    const motion = new Map();
    let confetti = [];
    let sparks = [];
    let exhaust = [];
    let boosts = [];
    let seenFx = 0;
    let lastDraw = 0;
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
        c: ['#ff4d9a', '#00e5ff', '#7a3cff', '#ffe14a', '#3ee06a'][Math.floor(Math.random() * 5)],
      }));
    }

    function spawnBoost(x, y, angle, pal) {
      boosts.push({ x, y, life: 0.28, max: 0.28, color: pal.flame[2] });
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        sparks.push({
          x,
          y,
          life: 0.32 + (i % 3) * 0.04,
          vx: Math.cos(a) * (120 + (i % 4) * 28),
          vy: Math.sin(a) * (120 + (i % 4) * 28),
          c: pal.flame[i % pal.flame.length],
        });
      }
      const back = angle + Math.PI;
      for (let i = 0; i < 6; i += 1) {
        sparks.push({
          x,
          y,
          life: 0.26,
          vx: Math.cos(back) * (80 + i * 18) + (Math.random() - 0.5) * 40,
          vy: Math.sin(back) * (80 + i * 18) + (Math.random() - 0.5) * 40,
          c: i % 2 ? '#fff7c2' : pal.flame[1],
        });
      }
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
                c: ['#fff', '#ffe14a', '#ff4d4d', '#7a3cff'][i % 4],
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

      const now = performance.now();
      const dt = Math.min(0.05, lastDraw ? (now - lastDraw) / 1000 : 0.016);
      lastDraw = now;
      const liveIds = new Set();
      const rockets = [];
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
        liveIds.add(ball.id);
        const pal = rocketPalette(drawn.skin);
        const speed = Math.hypot(drawn.vx, drawn.vy);
        const target = speed > 8 ? Math.atan2(drawn.vy, drawn.vx) : (headings.get(ball.id) || -Math.PI / 2);
        let heading = headings.has(ball.id) ? headings.get(ball.id) : target;
        let turn = target - heading;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        heading += turn * 0.38;
        headings.set(ball.id, heading);

        const prevMotion = motion.get(ball.id);
        const jumped = !prevMotion || Math.hypot(drawn.x - prevMotion.x, drawn.y - prevMotion.y) > 150;
        let kicked = false;
        if (prevMotion && !jumped) {
          const prevAng = Math.atan2(prevMotion.vy, prevMotion.vx);
          let delta = target - prevAng;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          const nearPaddle = (state.paddles || []).some((p) => Math.hypot(drawn.x - p.x, drawn.y - p.y) < p.w * 0.65 + drawn.r + 18);
          kicked = Math.abs(delta) > 0.5 && nearPaddle;
        }
        if (jumped || kicked) spawnBoost(drawn.x, drawn.y, heading + (drawn.skin === 'smile' ? -0.52 : 0), pal);
        motion.set(ball.id, { x: drawn.x, y: drawn.y, vx: drawn.vx, vy: drawn.vy });

        const trail = trails.get(ball.id) || [];
        if (jumped) trail.length = 0;
        const last = trail[trail.length - 1];
        if (!last || Math.hypot(drawn.x - last.x, drawn.y - last.y) > 2) trail.push({ x: drawn.x, y: drawn.y });
        if (trail.length > 28) trail.shift();
        trails.set(ball.id, trail);
        drawFlameTrail(ctx, trail, drawn, state.time || 0);

        if (exhaust.length < 110) {
          const slant = drawn.skin === 'smile' ? -0.52 : 0;
          const back = heading + slant + Math.PI;
          const ox = Math.cos(back) * drawn.r * 1.15;
          const oy = Math.sin(back) * drawn.r * 1.15;
          const spark = Math.random() < 0.62;
          exhaust.push({
            x: drawn.x + ox,
            y: drawn.y + oy,
            vx: Math.cos(back) * (50 + Math.random() * 70) + (Math.random() - 0.5) * 36,
            vy: Math.sin(back) * (50 + Math.random() * 70) + (Math.random() - 0.5) * 36,
            life: spark ? 0.22 + Math.random() * 0.16 : 0.38 + Math.random() * 0.22,
            max: spark ? 0.38 : 0.6,
            rad: spark ? 1.6 + Math.random() * 1.8 : 3.2 + Math.random() * 2.4,
            grow: spark ? 0 : 7,
            c: spark ? pal.flame[Math.floor(Math.random() * pal.flame.length)] : '#ffe9a0',
          });
        }
        rockets.push({ ball: drawn, heading });
      }
      for (const id of [...trails.keys()]) {
        if (!liveIds.has(id)) {
          trails.delete(id);
          headings.delete(id);
          motion.delete(id);
        }
      }
      exhaust = exhaust.filter((p) => p.life > 0);
      for (const p of exhaust) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rad += (p.grow || 0) * dt;
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const rocket of rockets) drawRocket(ctx, rocket.ball, rocket.heading, state.time || 0);
      boosts = boosts.filter((b) => b.life > 0);
      for (const b of boosts) {
        b.life -= dt;
        const t = 1 - b.life / b.max;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 8 + t * 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fff7c2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4 + t * 20, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (state.boss && state.boss.hp > 0) drawBossBar(ctx, state.boss, { x: 0, y: 0, w: ARENA_W, h: ARENA_H });

      if (state.style === 'coop') {
        ctx.fillStyle = '#5b18e0';
        ctx.font = 'bold 16px "Noto Sans Arabic", sans-serif';
        const ltr = uiLang === 'en';
        ctx.textAlign = ltr ? 'left' : 'right';
        const combo = state.combo || 0;
        ctx.fillText(ltr ? `Combo ${combo}` : `كومبو ${arabicDigits(combo)}`, ltr ? 18 : ARENA_W - 18, 28);
      }

      if (state.status === 'countdown') {
        ctx.fillStyle = '#5b18e0';
        ctx.font = 'bold 64px "Noto Sans Arabic", sans-serif';
        ctx.textAlign = 'center';
        const count = Math.ceil(state.countdown || 0) || 1;
        ctx.fillText(uiLang === 'en' ? String(count) : arabicDigits(count), ARENA_W / 2, ARENA_H / 2);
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

    function setLanguage(next) {
      uiLang = next === 'en' ? 'en' : 'ar';
    }

    return { resize, draw, toArena, setLanguage, view: () => view };
  }

  global.GameRender = { createRenderer, ARENA_W, ARENA_H };
})(window);
