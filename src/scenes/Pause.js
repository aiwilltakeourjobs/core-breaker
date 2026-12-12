import Phaser from 'phaser';
import cg from '@cg';
import { C, tapSize, isTouch } from '../config.js';
import { text, panel, button, switchRow } from '../ui.js';
import { isMuted, isSiteMuted, muteNote, toggleSound } from '../sound.js';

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
    const touch = isTouch() || cg.deviceType() !== 'desktop';
    // two short lines, each with an icon (Round-2 fix 17)
    const help = [
      { icon: 'pod', line: touch ? 'Tap where you want to dig. Tap the pod to stop.' : 'Arrow keys, or click where you want to dig.' },
      { icon: 'pips', line: 'Break blocks back to back for OVERDRIVE.' },
    ];
    const iconW = 40;
    const lineW = w - 56 - iconW - 12;
    const lines = help.map((hl) => text(this, 0, 0, hl.line, 20, C.text, { wordWrap: { width: lineW } }).setOrigin(0, 0.5).setDepth(1));
    const rowHs = lines.map((t) => Math.max(44, t.height + 8));
    const infoH = rowHs.reduce((a, b) => a + b, 0);
    const h = 28 + 56 + 24 + 72 + 14 + bh + 18 + infoH + 18 + bh + 26;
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
    // the help rows were made before the panel (to measure them), so they sit above it
    const left = cx - (w - 56) / 2;
    help.forEach((hl, i) => {
      const ry = y + rowHs[i] / 2;
      if (hl.icon === 'pod') this.add.image(left + iconW / 2, ry, 'pod').setDisplaySize(34, 34).setDepth(1);
      else for (let k = 0; k < 3; k++) this.add.rectangle(left + 8 + k * 12, ry, 8, 18, 0xffc83d).setDepth(1);
      lines[i].setPosition(left + iconW + 12, ry);
      y += rowHs[i];
    });
    y += 18;
    switchRow(this, cx, y + bh / 2, w - 56, bh, 'Sound', () => !isMuted(), () => toggleSound(), () => (isSiteMuted() ? muteNote() : ''));
    this.input.keyboard.on('keydown-ESC', (e) => !e.repeat && resume());
    this.input.keyboard.on('keydown-P', (e) => !e.repeat && resume());
  }
}
