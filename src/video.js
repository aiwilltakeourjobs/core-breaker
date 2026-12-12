// Preview video for the CrazyGames listing: a scripted highlight reel, captured
// frame-exact. Dev only (never in `npm run build`):
//   npm run dev, then open /?capture=video&w=1280&h=720&dir=landscape
//   (portrait: w=720&h=1080&dir=portrait), then run `node scripts/encode-video.mjs`.
//
// Phaser's own loop is put to sleep and the game is stepped by exactly 1/30 s per
// frame, so tab throttling never changes the pacing. Frames are read synchronously
// (toDataURL) and POSTed to the dev server in batches, which saves
// videos/frames/<dir>/f00000.png (gitignored). Batching keeps a background tab fast:
// it may delay every async hop by up to a second.
//
// The reel is a run of clean cuts, each a fresh run started at a set depth with a
// strong drill, the same seed every time (so captures repeat):
//   1. drop-in and auto-drill through the Crust
//   2. Overdrive, into Prism Caverns at 50 m with the milestone reward
//   3. into Cinder Veins at 170 m (new zone, milestone, new upgrade)
//   4. the Heartcore, breaking into the core at 800 m, and the core screen
import { CFG, zoneIndex } from './data/balance.js';
import { getSave } from './save.js';

const FPS = 30;
const SHOTS = [
  { startRow: 0, seconds: 3.8, breakTime: 0.14, runs: 41 },
  { startRow: 43, seconds: 4.4, breakTime: 0.12, runs: 42, overdrive: true },
  { startRow: 164, seconds: 4.2, breakTime: 0.11, runs: 43 },
  { startRow: 789, seconds: 5.6, breakTime: 0.13, runs: 44, overdrive: true },
];
export const VIDEO_SECONDS = SHOTS.reduce((t, s) => t + s.seconds, 0);

export async function runVideo(game, { dir }) {
  game.loop.sleep(); // we step it ourselves
  game.sound.mute = true;
  const dt = 1000 / FPS;
  let t = performance.now();
  let frame = 0;
  const step = () => {
    t += dt;
    game.step(t, dt);
  };
  let batch = [];
  const flush = async () => {
    if (!batch.length) return;
    const res = await fetch(`__frame?dir=${dir}`, { method: 'POST', body: JSON.stringify(batch) });
    if (!res.ok) throw new Error(`frames up to ${frame}: ${res.status}`);
    batch = [];
    window.videoProgress = frame;
  };
  const grab = async () => {
    batch.push({ i: frame++, png: game.canvas.toDataURL('image/png').split(',')[1] });
    if (batch.length >= 10) await flush();
  };

  // boot (not recorded), then a moment of real time so every texture has decoded
  for (let i = 0; i < 900 && !game.scene.isActive('Base'); i++) step();
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 100));
    step();
  }
  const S = getSave();
  for (const shot of SHOTS) {
    // a seasoned player: no tutorial or one-time tips, this zone seen, the next one new
    S.stats.runs = shot.runs; // fixes the world seed, so every capture is the same
    S.tutorial.step = 99;
    S.tips = { ...S.tips, overdrive: true, geode: true, bedrock: true, daily: true };
    S.bestDepth = shot.startRow; // milestones past here pay out on screen
    S.zonesSeen = zoneIndex(shot.startRow) + 1;
    S.core = null;
    game.registry.set('video', { startRow: shot.startRow });
    for (const k of ['Base', 'Results', 'Pause', 'Core', 'Mine']) if (game.scene.isActive(k) || game.scene.isPaused(k)) game.scene.stop(k);
    step();
    game.scene.start('Mine');
    step(); // create() runs here; the cut lands on the next frame
    const m = game.scene.getScene('Mine');
    const n = Math.round(shot.seconds * FPS);
    for (let i = 0; i < n; i++) {
      drive(m, shot, i);
      step();
      await grab();
    }
  }
  await flush();
  window.videoDone = `${frame} frames`;
}

// The "player": taps to auto-drill just after the drop-in, steers around bedrock,
// never runs dry, and drills each block in about `breakTime` (Overdrive is faster).
function drive(m, shot, i) {
  if (!m.sys.isActive() || m.over) return;
  m.fuel = m.tank;
  if (i === 5) m.sticky = 'down';
  if (shot.overdrive && i === 8) m.momentum = CFG.momentumPips - 2;
  const target = m.drillCell && m.drillCell.maxHp ? m.drillCell : m.get(m.gx, m.gy + 1);
  if (target && target !== 'wall' && Number.isFinite(target.maxHp)) m.power = target.maxHp / shot.breakTime;
  // bedrock below: steer to the nearest gap
  if (m.clock - (m.blockedAt ?? -9) < 0.2 && m.steerCol == null) {
    const row = m.rows.get(m.gy + 1) || [];
    const gaps = [...row.keys()].filter((c) => row[c] && row[c] !== 'wall' && row[c].kind !== 'bedrock');
    gaps.sort((a, b) => Math.abs(a - m.gx) - Math.abs(b - m.gx));
    if (gaps.length) m.steerCol = gaps[0];
  }
}
