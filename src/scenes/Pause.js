import Phaser from 'phaser';
import { C, tapSize } from '../config.js';
import { text, panel, button, soundToggle } from '../ui.js';

// Pause: launched on top of the paused Mine scene. Mine listens for its own
// 'pause'/'resume' events to call cg.gameplayStop/Start.
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create() {
    const WIDTH = this.scale.width;
    const HEIGHT = this.scale.height;
    const relayout = () => this.scene.restart();
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x05070f, 0.7).setOrigin(0).setInteractive();
    // sized from the buttons, so it fits any screen
    const bh = Math.max(64, tapSize());
    const w = Math.min(460, WIDTH - 24);
    const h = 90 + 72 + bh + bh + 3 * 16 + 30;
    const cx = WIDTH / 2;
    let y = HEIGHT / 2 - h / 2;
    panel(this, cx, HEIGHT / 2, w, h);
    text(this, cx, y + 54, 'Paused', 56, C.text);
    y += 90;
    const resume = () => {
      this.scene.resume('Mine');
      this.scene.stop();
    };
    button(this, cx, y + 36, 'Resume', resume, { width: Math.min(300, w - 60) });
    y += 72 + 16;
    button(this, cx, y + bh / 2, 'Recall to base', () => {
      this.scene.stop();
      this.scene.resume('Mine');
      this.scene.get('Mine').endRun('recall');
    }, { width: Math.min(300, w - 60), height: bh, size: 26, color: 0x2a3b5c, textColor: '#e8f0ff' });
    y += bh + 16;
    soundToggle(this, cx, y + bh / 2, bh);
    this.input.keyboard.on('keydown-ESC', (e) => !e.repeat && resume());
    this.input.keyboard.on('keydown-P', (e) => !e.repeat && resume());
  }
}
