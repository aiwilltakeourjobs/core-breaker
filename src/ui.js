// Small UI helpers built from plain Phaser objects (flat sci-fi panels).
import Phaser from 'phaser';
import { FONT, C } from './config.js';
import { isMuted, isSiteMuted, toggleSound } from './sound.js';
import { play } from './sfx.js';

export function text(scene, x, y, str, size = 28, color = C.text, style = {}) {
  return scene.add
    .text(x, y, str, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      align: 'center',
      stroke: '#0a0f1c',
      strokeThickness: Math.max(2, Math.round(size / 7)),
      ...style,
    })
    .setOrigin(0.5)
    .setResolution(Math.min(2, window.devicePixelRatio || 1));
}

/** A rounded panel drawn into a Graphics object. */
export function panel(scene, x, y, w, h, { fill = C.panel, alpha = 0.94, edge = C.edge, radius = 14 } = {}) {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, radius);
  g.fillStyle(fill, alpha).fillRoundedRect(-w / 2, -h / 2, w, h, radius);
  g.lineStyle(3, edge, 0.9).strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
  return g;
}

/** A chunky button. Returns a Container with setEnabled(bool), setLabel(str), pulse(on). */
export function button(scene, x, y, label, onClick, { width = 300, height = 72, color = C.accent, size = 30, textColor = '#1a1206', icon } = {}) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (col) => {
    g.clear();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(-width / 2 + 3, -height / 2 + 6, width, height, 14);
    g.fillStyle(Phaser.Display.Color.IntegerToColor(col).darken(25).color).fillRoundedRect(-width / 2, -height / 2, width, height, 14);
    g.fillStyle(col).fillRoundedRect(-width / 2, -height / 2, width, height - 6, 14);
    g.fillStyle(0xffffff, 0.18).fillRoundedRect(-width / 2 + 6, -height / 2 + 4, width - 12, (height - 6) / 2.4, 10);
  };
  draw(color);
  const t = scene.add
    .text(icon ? 18 : 0, -3, label, { fontFamily: FONT, fontSize: `${size}px`, color: textColor, align: 'center' })
    .setOrigin(0.5)
    .setResolution(Math.min(2, window.devicePixelRatio || 1));
  c.add([g, t]);
  if (icon) {
    const im = scene.add.image(label ? -t.width / 2 - 4 : 0, -3, icon).setDisplaySize(size * 1.1, size * 1.1);
    c.add(im);
    c.icon = im;
  }
  const hit = scene.add.zone(0, 0, width, height).setInteractive({ useHandCursor: true });
  c.add(hit);
  let enabled = true;
  hit.on('pointerover', () => enabled && scene.tweens.add({ targets: c, scale: 1.05, duration: 90 }));
  hit.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 90 }));
  hit.on('pointerdown', () => enabled && c.setScale(0.95));
  hit.on('pointerup', (p, lx, ly, ev) => {
    ev?.stopPropagation?.();
    if (!enabled) {
      play('deny');
      return;
    }
    c.setScale(1.05);
    play('click');
    onClick();
  });
  c.setEnabled = (v) => {
    enabled = v;
    c.setAlpha(v ? 1 : 0.55);
    return c;
  };
  c.setLabel = (s) => {
    t.setText(s);
    if (c.icon) c.icon.x = -t.width / 2 - 4;
    return c;
  };
  c.setColor = (col) => (draw(col), c);
  let pulseTween = null;
  c.pulse = (on) => {
    if (on && !pulseTween) pulseTween = scene.tweens.add({ targets: c, scale: 1.07, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    if (!on && pulseTween) {
      pulseTween.stop();
      pulseTween = null;
      c.setScale(1);
    }
    return c;
  };
  c.hit = hit;
  return c;
}

/** Square icon button (sound, settings, pause) with a Kenney Game Icons glyph. */
export function iconButton(scene, x, y, iconKey, onClick, size = 56) {
  return button(scene, x, y, '', onClick, { width: size, height: size, color: 0x2a3b5c, size: size * 0.6, icon: iconKey });
}

/** Sound toggle. Shows as off when muted by the player or the site. */
export function soundToggle(scene, x, y) {
  const b = iconButton(scene, x, y, 'ui-audioOn', () => {
    toggleSound();
    refresh();
  });
  const refresh = () => {
    b.setEnabled(!isSiteMuted()).setAlpha(isMuted() ? 0.6 : 1);
    b.icon.setTexture(isMuted() ? 'ui-audioOff' : 'ui-audioOn');
  };
  refresh();
  scene.time.addEvent({ delay: 250, loop: true, callback: refresh });
  return b;
}

/** A short floating message. */
export function toast(scene, msg, { y = 120, color = C.text, size = 26, hold = 1600 } = {}) {
  // stack toasts that are still on screen instead of drawing them on top of each other
  scene._toasts = (scene._toasts || []).filter((o) => o.active);
  y += scene._toasts.length * 44;
  const t = text(scene, scene.scale.width / 2, y, msg, size, color).setDepth(1000).setScrollFactor(0).setAlpha(0);
  scene._toasts.push(t);
  scene.tweens.add({ targets: t, alpha: 1, y: y - 10, duration: 180 });
  scene.tweens.add({ targets: t, alpha: 0, y: y - 30, delay: hold, duration: 400, onComplete: () => t.destroy() });
  return t;
}
