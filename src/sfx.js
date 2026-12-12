// Sound effects. Each effect plays a loaded audio file if one is registered
// (Kenney packs, see FILES), otherwise a small WebAudio synth voice made in
// code. Everything is routed through Phaser's master mute node, so the
// CrazyGames mute setting, ads and the player's toggle all apply.

let game = null;
let ctx = null;
let out = null;
let noiseBuf = null;
let volume = 0.55;

// name -> array of audio cache keys (picked at random). Filled from Preload
// with whatever audio files are present.
const FILES = {};

export function initSfx(g) {
  game = g;
  const sm = g.sound;
  if (!sm || !sm.context) return; // NoAudio / HTML5 audio: synth disabled
  ctx = sm.context;
  out = ctx.createGain();
  out.gain.value = volume;
  out.connect(sm.masterMuteNode || sm.destination || ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function registerFiles(name, keys) {
  FILES[name] = keys;
}

const now = () => ctx.currentTime;

function env(node, t0, a, peak, dur) {
  node.gain.setValueAtTime(0.0001, t0);
  node.gain.exponentialRampToValueAtTime(peak, t0 + a);
  node.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

function osc(type, freq, dur, peak = 0.3, { t = 0, slideTo, attack = 0.005 } = {}) {
  const t0 = now() + t;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  env(g, t0, attack, peak, dur);
  o.connect(g).connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise(dur, peak, { type = 'bandpass', freq = 1000, q = 1, t = 0, sweepTo, attack = 0.002 } = {}) {
  const t0 = now() + t;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.7 + Math.random() * 0.6;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  src.connect(f).connect(g).connect(out);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
}

const r = (a, b) => a + Math.random() * (b - a);

const SYNTH = {
  crunch: ({ material = 'soft', rate = 1 } = {}) => {
    const f = { soft: 500, mid: 800, hard: 1300, wall: 1000, crystal: 3200, ice: 2600, metal: 1800, vein: 700 }[material] || 800;
    noise(0.12, 0.5, { freq: f * rate * r(0.85, 1.15), q: 0.9 });
    osc('sine', 110 * r(0.9, 1.1), 0.12, 0.35, { slideTo: 50 });
    if (material === 'crystal' || material === 'ice') {
      osc('sine', 1800 * rate * r(0.95, 1.05), 0.25, 0.08);
      osc('triangle', 2700 * rate * r(0.95, 1.05), 0.2, 0.05, { t: 0.02 });
    }
  },
  ding: ({ rate = 1 } = {}) => {
    osc('sine', 1046 * rate, 0.22, 0.16);
    osc('triangle', 2093 * rate, 0.12, 0.05);
  },
  tick: ({ rate = 1 } = {}) => osc('square', 600 * rate, 0.04, 0.05),
  click: () => osc('triangle', 900, 0.05, 0.12, { slideTo: 600 }),
  buy: () => {
    osc('square', 523, 0.08, 0.08);
    osc('square', 784, 0.1, 0.08, { t: 0.06 });
    osc('sine', 1568, 0.25, 0.08, { t: 0.12 });
    noise(0.08, 0.15, { freq: 2500, t: 0 });
  },
  deny: () => osc('square', 140, 0.14, 0.12, { slideTo: 100 }),
  beep: ({ rate = 1 } = {}) => osc('square', 980 * rate, 0.09, 0.08),
  whoosh: ({ dur = 0.7 } = {}) => noise(dur, 0.4, { type: 'lowpass', freq: 300, sweepTo: 4000, q: 2, attack: 0.15 }),
  boom: () => {
    noise(0.7, 0.8, { type: 'lowpass', freq: 900, sweepTo: 120, q: 0.7 });
    osc('sine', 70, 0.6, 0.6, { slideTo: 30 });
  },
  fanfare: () => {
    [523, 659, 784, 1046].forEach((f, i) => osc('triangle', f, 0.28, 0.14, { t: i * 0.09 }));
    osc('sine', 1568, 0.6, 0.08, { t: 0.36 });
  },
  overdrive: () => {
    noise(0.5, 0.35, { type: 'bandpass', freq: 400, sweepTo: 5000, q: 3, attack: 0.05 });
    osc('sawtooth', 110, 0.4, 0.12, { slideTo: 440 });
  },
  thump: () => {
    osc('sine', 60, 0.18, 0.5, { slideTo: 40 });
    osc('sine', 55, 0.2, 0.35, { t: 0.22, slideTo: 38 });
  },
  sizzle: () => noise(0.35, 0.25, { type: 'highpass', freq: 2500, q: 0.5 }),
  hurt: () => {
    noise(0.15, 0.3, { freq: 1500, q: 2 });
    osc('square', 220, 0.12, 0.08, { slideTo: 120 });
  },
  glug: () => {
    for (let i = 0; i < 3; i++) osc('sine', 300 + i * 120, 0.08, 0.15, { t: i * 0.07, slideTo: 500 + i * 140 });
  },
  winch: () => {
    osc('sawtooth', 90, 0.25, 0.1, { slideTo: 45 });
    osc('triangle', 220, 0.6, 0.08, { t: 0.15, slideTo: 880 });
  },
  chest: () => {
    noise(0.1, 0.2, { freq: 900 });
    [784, 988, 1175, 1568].forEach((f, i) => osc('sine', f, 0.3, 0.1, { t: 0.08 + i * 0.07 }));
  },
};

export function play(name, opts = {}) {
  if (!game) return;
  let files = FILES[name];
  if (name === 'crunch') {
    const m = opts.material || 'soft';
    const group = { soft: 'soft', mid: 'mid', hard: 'hard', wall: 'hard', crystal: 'crystal', ice: 'crystal', vein: 'vein', metal: 'metal' }[m] || 'soft';
    files = FILES[`crunch_${group}`];
  }
  if (files && files.length) {
    const key = files[(Math.random() * files.length) | 0];
    const vary = name === 'crunch' || name === 'ding' ? 0.92 + Math.random() * 0.16 : 1;
    game.sound.play(key, { volume: (opts.volume ?? 0.7) * volume * 1.5, rate: (opts.rate ?? 1) * vary });
    return;
  }
  if (!ctx || ctx.state !== 'running') return;
  try {
    SYNTH[name]?.(opts);
  } catch {
    /* audio is never allowed to break the game */
  }
}

// ---------------------------------------------------------------- drill loop
let drill = null;

export function drillLoop(on, intensity = 1) {
  if (!ctx) return;
  if (!drill) {
    if (!on) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 62;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 124.5;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 1400;
    nf.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.value = 0;
    const ng = ctx.createGain();
    ng.gain.value = 0.35;
    o.connect(f);
    o2.connect(f);
    src.connect(nf).connect(ng).connect(f);
    f.connect(g).connect(out);
    o.start();
    o2.start();
    src.start();
    drill = { o, o2, src, f, g, key: null, offTimer: 0 };
  }
  // Mine calls this every frame: only touch the nodes when the sound should change.
  const key = on ? Math.round(Math.min(1.5, intensity) * 20) : -1;
  if (drill.key === key) return;
  drill.key = key;
  clearTimeout(drill.offTimer);
  const t = now();
  const target = on ? 0.07 + 0.05 * Math.min(1, intensity) : 0;
  drill.g.gain.setTargetAtTime(target, t, on ? 0.03 : 0.08);
  drill.o.frequency.setTargetAtTime(on ? 58 + 30 * intensity : 50, t, 0.1);
  drill.o2.frequency.setTargetAtTime(on ? 117 + 60 * intensity : 100, t, 0.1);
  drill.f.frequency.setTargetAtTime(on ? 700 + 900 * intensity : 400, t, 0.1);
  // silent for a while: stop the oscillators instead of running them forever
  if (!on) drill.offTimer = setTimeout(stopDrillNodes, 1500);
}

function stopDrillNodes() {
  if (!drill) return;
  const d = drill;
  drill = null;
  try {
    d.o.stop();
    d.o2.stop();
    d.src.stop();
    d.g.disconnect();
  } catch {
    /* already stopped */
  }
}

export function stopAll() {
  drillLoop(false);
}
