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
import { GAME_ID, WIDTH, HEIGHT } from './config.js';
import { initSound } from './sound.js';
import { initSfx } from './sfx.js';
import { getSave, writeSave } from './save.js';
import { BootScene } from './scenes/Boot.js';
import { PreloadScene } from './scenes/Preload.js';
import { BaseScene } from './scenes/Base.js';
import { MineScene } from './scenes/Mine.js';
import { PauseScene } from './scenes/Pause.js';
import { ResultsScene } from './scenes/Results.js';
import './style.css';

async function boot() {
  await cg.init({ gameId: GAME_ID }); // never throws; falls back when the SDK is unavailable
  getSave();

  const game = new Phaser.Game({
    type: Phaser.AUTO, // WebGL, Canvas fallback
    parent: 'game',
    backgroundColor: '#0d1326',
    banner: false,
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.FIT, // letterboxed 16:9 at any window size
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: WIDTH,
      height: HEIGHT,
    },
    input: { activePointers: 2 },
    scene: [BootScene, PreloadScene, BaseScene, MineScene, PauseScene, ResultsScene],
  });
  initSound(game);
  initSfx(game);

  // lastSeen powers offline earnings: save when the tab is hidden or closed.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && writeSave());
  window.addEventListener('pagehide', () => writeSave());

  if (cg.env !== 'crazygames') window.cgDebug = { cg, game };
  cg.hasAdblock().then((blocked) => blocked && console.info('Adblock detected; the game keeps working without ads.'));
}

boot();
