import Phaser from 'phaser';
import cg from '@cg';
import { C, tapSize } from '../config.js';
import { text, panel, button, switchRow } from '../ui.js';
import { isMuted, isSiteMuted, toggleSound } from '../sound.js';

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
    // sized from its content, so it fits any screen with no empty strips
    const bh = Math.max(64, tapSize());
    const w = Math.min(480, WIDTH - 24);
    const cx = WIDTH / 2;
    const bw = Math.min(320, w - 60);
    const touch = cg.deviceType() !== 'desktop';
    const help = [
      touch ? 'Tap below the pod to drill, beside it to steer, on it to stop. Or hold and drag.' : 'Arrow keys / WASD, or click below the pod to drill and on it to stop.',
      'Break blocks back to back to fill MOMENTUM. Full bar = OVERDRIVE: a faster drill and +25% gems for a few seconds.',
    ].join('\n\n');
    const info = text(this, cx, 0, help, 18, C.dim, { wordWrap: { width: w - 56 }, align: 'center' });
    const h = 28 + 56 + 24 + 72 + 14 + bh + 18 + info.height + 18 + bh + 26;
    let y = HEIGHT / 2 - h / 2 + 28;
    panel(this, cx, HEIGHT / 2, w, h);
    text(this, cx, y + 28, 'Paused', 52, C.text);
    y += 56 + 24;
    const resume = () => {
      this.scene.resume('Mine');
      this.scene.stop();
    };
    button(this, cx, y + 36, 'Resume', resume, { width: bw });
    y += 72 + 14;
    button(this, cx, y + bh / 2, 'Recall to base', () => {
      this.scene.stop();
      this.scene.resume('Mine');
      this.scene.get('Mine').endRun('recall');
    }, { width: bw, height: bh, size: 26, color: 0x2a3b5c, textColor: '#e8f0ff' });
    y += bh + 18;
    info.setOrigin(0.5, 0).setY(y).setDepth(1); // made before the panel (to measure it), so lift it above
    y += info.height + 18;
    switchRow(this, cx, y + bh / 2, w - 56, bh, 'Sound', () => !isMuted(), () => toggleSound(), () => (isSiteMuted() ? 'Muted by site' : ''));
    this.input.keyboard.on('keydown-ESC', (e) => !e.repeat && resume());
    this.input.keyboard.on('keydown-P', (e) => !e.repeat && resume());
  }
}
