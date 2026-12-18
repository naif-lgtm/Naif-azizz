(function (global) {
  const AudioCtx = global.AudioContext || global.webkitAudioContext;
  let ctx = null;
  let muted = false;
  let unlocked = false;

  function ensure() {
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    unlocked = true;
    return ctx;
  }

  function envGain(duration, peak) {
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    g.connect(ctx.destination);
    return g;
  }

  function tone(freq, duration, type, peak, slideTo) {
    if (muted || !ensure()) return;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    osc.connect(envGain(duration, peak || 0.12));
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  function noiseBurst(duration, peak) {
    if (muted || !ensure()) return;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    src.connect(filter);
    filter.connect(envGain(duration, peak || 0.08));
    src.start();
  }

  const api = {
    unlock: ensure,
    isMuted() { return muted; },
    setMuted(value) { muted = Boolean(value); },
    toggle() {
      muted = !muted;
      return muted;
    },
    paddle() {
      tone(420, 0.12, 'square', 0.07, 680);
      tone(640, 0.1, 'sine', 0.05, 880);
    },
    wall() {
      tone(280, 0.07, 'triangle', 0.06, 220);
    },
    pop() {
      noiseBurst(0.16, 0.1);
      tone(520, 0.14, 'sine', 0.08, 180);
    },
    power() {
      tone(523, 0.1, 'sine', 0.08);
      setTimeout(() => tone(659, 0.1, 'sine', 0.08), 70);
      setTimeout(() => tone(784, 0.16, 'sine', 0.09), 140);
    },
    point() {
      tone(392, 0.16, 'triangle', 0.1, 196);
    },
    win() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => setTimeout(() => tone(n, 0.22, 'sine', 0.1), i * 140));
    },
    shield() {
      tone(300, 0.18, 'sawtooth', 0.05, 600);
    },
    playFx(type) {
      if (!unlocked && !ensure()) return;
      if (type === 'paddle') api.paddle();
      else if (type === 'wall') api.wall();
      else if (type === 'pop' || type === 'hit') api.pop();
      else if (type === 'power') api.power();
      else if (type === 'point') api.point();
      else if (type === 'win') api.win();
      else if (type === 'shield') api.shield();
    },
  };

  global.GameAudio = api;
})(window);
