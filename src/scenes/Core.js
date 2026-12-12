import Phaser from 'phaser';
import { C, tapSize } from '../config.js';
import { fmt, fmtTime } from '../format.js';
import { play } from '../sfx.js';
import { text, panel, button, fit } from '../ui.js';

// Core: the goal. Launched over the paused Mine scene the first time the pod reaches
// CORE_DEPTH. A screen worth a screenshot; "Keep digging" resumes the run (endless).
export class CoreScene extends Phaser.Scene {
  constructor() {
    super('Core');
  }

  init(data) {
    this.d = data;
  }

  create() {
    const relayout = () => this.scene.restart(this.d);
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    const W = this.scale.width;
    const H = this.scale.height;
    const cx = W / 2;
    this.add.rectangle(0, 0, W, H, 0x12041a, 0.82).setOrigin(0).setInteractive();
    // a glowing core behind the card
    const glow = this.add.image(cx, H * 0.42, 'glow').setTint(0xff4fd8).setBlendMode('ADD').setDisplaySize(Math.min(W, H) * 1.1, Math.min(W, H) * 1.1).setAlpha(0.55);
    this.tweens.add({ targets: glow, scale: glow.scale * 1.12, alpha: 0.8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const confetti = this.add.particles(0, 0, 'spark', {
      x: { min: 0, max: W }, y: -20, speedY: { min: 160, max: 320 }, speedX: { min: -60, max: 60 }, lifespan: 4000, frequency: 40,
      scale: { start: 0.9, end: 0.4 }, rotate: { min: 0, max: 360 }, tint: [0xff4fd8, 0xffd23f, 0x6ff2ff, 0xffffff], blendMode: 'ADD',
    });
    this.time.delayedCall(3500, () => confetti.stop());

    const w = Math.min(560, W - 24);
    const bh = Math.max(72, tapSize());
    const h = Math.min(H - 16, 470 + bh);
    const k = Math.min(1, (H - 16) / (470 + bh));
    const box = this.add.container(cx, H / 2).setScale(k);
    box.add(panel(this, 0, 0, w, 470 + bh, { tint: 0x2a1840 }));
    const top = -(470 + bh) / 2;
    box.add(fit(text(this, 0, top + 52, 'YOU REACHED THE CORE!', 40, '#ff9ae8', { stroke: '#3a0030', strokeThickness: 8 }), w - 40));
    box.add(fit(text(this, 0, top + 100, "You're in the 1%", 30, C.gold), w - 40));
    // the badge
    const badge = this.add.container(0, top + 196);
    badge.add(this.add.circle(0, 0, 62, 0xffc83d).setStrokeStyle(6, 0xffffff));
    badge.add(this.add.circle(0, 0, 48, 0xff4fd8).setStrokeStyle(3, 0x7a1060));
    badge.add(text(this, 0, -4, '1%', 40, '#ffffff', { stroke: '#7a1060', strokeThickness: 6 }));
    badge.add(text(this, 0, 76, 'CORE BREAKER', 20, C.gold));
    box.add(badge);
    badge.setScale(0.2).setAngle(-30);
    this.tweens.add({ targets: badge, scale: 1, angle: 0, duration: 600, ease: 'Back.out', delay: 200 });
    // stats, one centred stack
    const stats = [
      ['Best depth', `${fmt(this.d.best)} m`],
      ['Runs', `${this.d.runs}`],
      ['Time played', fmtTime(this.d.playSec)],
    ];
    stats.forEach(([kk, v], i) => {
      const y = top + 316 + i * 34;
      box.add(text(this, -10, y, kk, 22, C.dim).setOrigin(1, 0.5));
      box.add(text(this, 10, y, v, 24, C.text).setOrigin(0, 0.5));
    });
    box.add(fit(text(this, 0, top + 424, 'Digging goes on: how deep can you get?', 18, C.dim), w - 40));
    box.add(button(this, 0, top + 470 + bh / 2 - 6, 'Keep digging ▼', () => this.close(), { width: Math.min(320, w - 60), height: bh, size: 30 }));
    box.alpha = 0;
    this.tweens.add({ targets: box, alpha: 1, duration: 300 });
    play('chest');
    this.input.keyboard.on('keydown-ENTER', (e) => !e.repeat && this.close());
    this.h = h;
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    this.scene.resume('Mine');
    this.scene.stop();
  }
}
