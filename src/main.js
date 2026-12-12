// main.js: init the CrazyGames layer, then start Phaser.
//
// Scene flow: Boot -> Preload -> Base (surface + shop) -> Mine (+ Pause) -> Results -> Base ...
// CrazyGames hooks live where the state changes:
//   Preload   cg.loadingStart / loadingStop
//   Mine      cg.gameplayStart on create + resume, gameplayStop on pause/end/shutdown
//   Base      cg.gameplayStop; midgame ad when DIG is pressed (natural break)
//   Results   cg.gameplayStop; optional rewarded "2x gems"
//   sound.js  cg mute state -> game.sound.mute (sfx route through Phaser's master mute)

import Phaser from 'phaser';
import cg from '@cg';
import { GAME_ID, viewSize, view } from './config.js';
import { initSound } from './sound.js';
import { initSfx } from './sfx.js';
import { initMusic, musicState, pauseMusic } from './music.js';
import { getSave, writeSave } from './save.js';
import { BootScene } from './scenes/Boot.js';
import { PreloadScene } from './scenes/Preload.js';
import { BaseScene } from './scenes/Base.js';
import { MineScene } from './scenes/Mine.js';
import { PauseScene } from './scenes/Pause.js';
import { ResultsScene } from './scenes/Results.js';
import { CoreScene } from './scenes/Core.js';
import './style.css';

async function boot() {
  await cg.init({ gameId: GAME_ID }); // never throws; falls back when the SDK is unavailable
  const S = getSave();
  await loadFont();

  // Dev-only cover capture: /?capture=cover&w=1920&h=1080&name=cover-landscape
  const q = new URLSearchParams(location.search);
  // import.meta.env.DEV is false in `npm run build`, so the cover scene is not in the upload.
  const capture = import.meta.env.DEV && cg.env !== 'crazygames' && q.get('capture') === 'cover';
  const CoverScene = capture ? (await import('./scenes/Cover.js')).CoverScene : null;
  // Dev-only preview video: /?capture=video&w=1280&h=720&dir=landscape (see src/video.js).
  // Rendered at the game's own layout size; css 1.5 = how a 1080p screen shows it.
  const video = import.meta.env.DEV && cg.env !== 'crazygames' && q.get('capture') === 'video';
  const size = capture
    ? { width: Number(q.get('w')) || 1920, height: Number(q.get('h')) || 1080, css: 1 }
    : video
      ? { width: Number(q.get('w')) || 1280, height: Number(q.get('h')) || 720, css: Number(q.get('css')) || 1.5 }
      : viewSize();
  view.css = size.css;

  const game = new Phaser.Game({
    type: Phaser.AUTO, // WebGL, Canvas fallback
    parent: 'game',
    backgroundColor: '#0d1326',
    banner: false,
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.FIT, // the size already matches the screen's shape, so FIT only scales
      autoCenter: Phaser.Scale.CENTER_BOTH,
      ...size,
    },
    input: { activePointers: 2 },
    render: video ? { preserveDrawingBuffer: true } : undefined, // frames are read back
    scene: capture ? [BootScene, PreloadScene, CoverScene] : [BootScene, PreloadScene, BaseScene, MineScene, PauseScene, ResultsScene, CoreScene],
    callbacks: { preBoot: (g) => capture && g.registry.set('firstScene', 'Cover') },
  });
  initSound(game);
  if (video) (await import('./video.js')).runVideo(game, { dir: q.get('dir') || 'landscape' });

  // Rotate / resize: pick the game size for the new screen. Scenes listen for 'relayout'
  // and rebuild their layout in place (a run keeps all its state).
  let cur = size;
  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (capture || video) return;
      const s = viewSize();
      view.css = s.css;
      if (s.width === cur.width && Math.abs(s.height - cur.height) < 8) return;
      cur = s;
      game.scale.setGameSize(s.width, s.height);
      game.events.emit('relayout', s.height > s.width);
    }, 120);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  initSfx(game);
  initMusic(game, S.settings.music !== false);

  // lastSeen powers offline earnings: save when the tab is hidden or closed.
  // Also silence a hidden tab: Phaser only suspends audio on window blur.
  document.addEventListener('visibilitychange', () => {
    const hidden = document.visibilityState === 'hidden';
    const ctx = game.sound.context;
    if (hidden) {
      writeSave();
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    } else if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    pauseMusic(hidden);
  });
  window.addEventListener('pagehide', () => writeSave());

  if (cg.env !== 'crazygames') window.cgDebug = { cg, game, musicState };
  cg.hasAdblock().then((blocked) => blocked && console.info('Adblock detected; the game keeps working without ads.'));
}

// Lilita One (SIL OFL 1.1), bundled in public/assets/fonts. Phaser draws text on a canvas,
// so the font must be loaded before the first Text is created. Never waits more than 2.5 s.
async function loadFont() {
  if (!window.FontFace || !document.fonts) return;
  try {
    const face = new FontFace('Lilita One', 'url(assets/fonts/LilitaOne-Regular.ttf)');
    await Promise.race([face.load().then((f) => document.fonts.add(f)), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    // fall back to the system fonts in FONT
  }
}

boot();
