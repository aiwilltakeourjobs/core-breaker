import Phaser from 'phaser';
import { C } from '../config.js';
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
    panel(this, WIDTH / 2, HEIGHT / 2, 460, 380);
    text(this, WIDTH / 2, HEIGHT / 2 - 130, 'Paused', 56, C.text);
    const resume = () => {
      this.scene.resume('Mine');
      this.scene.stop();
    };
    button(this, WIDTH / 2, HEIGHT / 2 - 30, 'Resume', resume);
    button(this, WIDTH / 2, HEIGHT / 2 + 60, 'Recall to base', () => {
      this.scene.stop();
      this.scene.resume('Mine');
      this.scene.get('Mine').endRun('recall');
    }, { width: 300, height: 64, size: 26, color: 0x2a3b5c, textColor: '#e8f0ff' });
    soundToggle(this, WIDTH / 2, HEIGHT / 2 + 140);
    this.input.keyboard.once('keydown-ESC', resume);
    this.input.keyboard.once('keydown-P', resume);
  }
}
