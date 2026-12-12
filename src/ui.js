// Small UI helpers. Panels and buttons are nine-slices of Kenney "UI Pack: Sci-fi" (CC0)
// sprites, tinted to the game's palette.
import Phaser from 'phaser';
import { FONT, C, MIN_FONT, tapSize } from './config.js';
import { isMuted, isSiteMuted, toggleSound } from './sound.js';
import { play } from './sfx.js';

export function text(scene, x, y, str, size = 28, color = C.text, style = {}) {
  size = Math.max(MIN_FONT, size); // readable on a phone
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

/** A tinted sci-fi plate (screwed corners), centred on x, y. */
export function plate(scene, x, y, w, h, { tint = 0x1a2540, alpha = 0.92, key = 'ui-panel' } = {}) {
  return scene.add.nineslice(x, y, key, undefined, w, h, 18, 18, 18, 18).setTint(tint).setAlpha(alpha);
}

/** A big panel with a drop shadow (modals, shop). */
export function panel(scene, x, y, w, h, { tint = 0x24324f, alpha = 0.97 } = {}) {
  const c = scene.add.container(x, y);
  c.add(scene.add.nineslice(5, 8, 'ui-panel', undefined, w, h, 18, 18, 18, 18).setTint(0x000000).setAlpha(0.35));
  c.add(scene.add.nineslice(0, 0, 'ui-panel', undefined, w, h, 18, 18, 18, 18).setTint(tint).setAlpha(alpha));
  return c;
}

/** A chunky button. Returns a Container with setEnabled(bool), setLabel(str), pulse(on). */
export function button(scene, x, y, label, onClick, { width = 300, height = 72, color = C.accent, size = 30, textColor = '#1a1206', icon } = {}) {
  // never smaller than a fingertip (46 CSS px)
  const tap = tapSize();
  width = Math.max(width, tap);
  height = Math.max(height, tap);
  size = Math.max(MIN_FONT, size);
  const c = scene.add.container(x, y);
  // Kenney button_rectangle_depth: a light face with a darker 'depth' lip, tinted to the colour.
  const g = scene.add.nineslice(0, 0, 'ui-button', undefined, width, height, 16, 16, 14, 18);
  const draw = (col) => g.setTint(Phaser.Display.Color.IntegerToColor(col).lighten(8).color);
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
  // Only a press that started on this button counts: a drag or a tap elsewhere that
  // ends over it (a winch skip, touch steering, a shop scroll) must not click it.
  let pressed = false;
  const release = () => (pressed = false);
  scene.input.on('pointerup', release);
  scene.input.on('gameout', release);
  c.once('destroy', () => {
    scene.input.off('pointerup', release);
    scene.input.off('gameout', release);
  });
  hit.on('pointerover', () => enabled && scene.tweens.add({ targets: c, scale: 1.05, duration: 90 }));
  hit.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 90 }));
  hit.on('pointerdown', () => {
    pressed = true;
    if (enabled) c.setScale(0.95);
  });
  hit.on('pointerup', (p, lx, ly, ev) => {
    if (!pressed) return; // let the release reach the scene (it clears other buttons' press)
    pressed = false;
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
  size = Math.max(size, tapSize());
  return button(scene, x, y, '', onClick, { width: size, height: size, color: 0x2a3b5c, size: size * 0.6, icon: iconKey });
}

/** Shrink a text object to fit a width (keeps its font, scales it down if needed). */
export function fit(t, maxW) {
  t.setScale(1);
  if (t.width > maxW) t.setScale(maxW / t.width);
  return t;
}

/** Sound toggle. Shows as off when muted by the player or the site. */
export function soundToggle(scene, x, y, size) {
  // A drawn speaker with sound waves (on) or a red cross (off). It stays fully opaque:
  // a greyed-out speaker read as a broken "back" button to testers.
  const b = iconButton(scene, x, y, 'ic-sound-on', () => {
    toggleSound();
    refresh();
  }, size);
  const refresh = () => {
    b.setEnabled(!isSiteMuted());
    if (!isSiteMuted()) b.setAlpha(1);
    b.icon.setTexture(isMuted() ? 'ic-sound-off' : 'ic-sound-on');
  };
  refresh();
  scene.time.addEvent({ delay: 250, loop: true, callback: refresh });
  return b;
}

/** A short floating message. */
/**
 * A short message in the middle of the screen. Two lanes, so nothing prints over anything:
 * - 'flash' (short shouts like OVERDRIVE!, the default when hold < 1000): centred on y; a new
 *   flash replaces the one on screen
 * - 'msg' (tips, milestones, warnings): its top edge at y + `gap`, one at a time; later ones
 *   wait their turn (at most 3 waiting, no repeats)
 */
export function toast(scene, msg, opts = {}) {
  const { y = 120, color = C.text, size = 26, hold = 1600, gap = 0 } = opts;
  const lane = opts.lane || (hold < 1000 ? 'flash' : 'msg');
  const q = (scene._toastQ ||= { flash: null, showing: null, wait: [] });
  if (lane === 'msg' && q.showing?.active) {
    if (q.showing.text !== msg && q.wait.length < 3 && !q.wait.some((w) => w.msg === msg)) q.wait.push({ msg, opts });
    return null;
  }
  const flash = lane === 'flash';
  if (flash && q.flash?.active) q.flash.destroy();
  const ty = flash ? y : y + gap;
  const t = text(scene, scene.scale.width / 2, ty, msg, size, color, { wordWrap: { width: scene.scale.width - 40 } })
    .setOrigin(0.5, flash ? 0.5 : 0)
    .setDepth(1000)
    .setScrollFactor(0)
    .setAlpha(0);
  scene.hudify?.(t); // the run screen draws screen-fixed things with its HUD camera
  if (flash) q.flash = t;
  else q.showing = t;
  scene.tweens.add({ targets: t, alpha: 1, y: ty - 6, duration: 160 });
  scene.tweens.add({
    targets: t,
    alpha: 0,
    y: ty - 20,
    delay: hold,
    duration: flash ? 300 : 260,
    onComplete: () => {
      t.destroy();
      if (flash) return;
      q.showing = null;
      const next = q.wait.shift();
      if (next && scene.sys.isActive()) toast(scene, next.msg, next.opts);
    },
  });
  return t;
}

/** True while a 'msg' toast is on screen (the run hides its pod hint meanwhile). */
export const toastBusy = (scene) => !!scene._toastQ?.showing?.active;

/**
 * A settings row: label on the left, a real on/off switch on the right. The whole row
 * is the tap target. `get()` reads the value; `onChange(v)` stores it. `note()` may
 * return a short reason the switch is forced off (e.g. "muted").
 */
export function switchRow(scene, x, y, width, height, label, get, onChange, note) {
  height = Math.max(height, tapSize());
  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, width, height, 0x1b2a46, 0.9).setStrokeStyle(2, 0x3b5b8a);
  const t = text(scene, -width / 2 + 20, 0, label, 24, C.text).setOrigin(0, 0.5);
  const tw = 76;
  const th = 40;
  const tx = width / 2 - 20 - tw / 2;
  const track = scene.add.graphics();
  const knob = scene.add.circle(0, 0, th / 2 - 5, 0xffffff);
  const sub = text(scene, tx - tw / 2 - 12, 0, '', 17, C.dim).setOrigin(1, 0.5);
  c.add([bg, t, sub, track, knob]);
  const draw = () => {
    const forced = note?.();
    const on = !forced && get();
    track.clear().fillStyle(on ? 0x38e07b : 0x4a566e).fillRoundedRect(tx - tw / 2, -th / 2, tw, th, th / 2);
    track.lineStyle(2, 0x0a0f1c, 0.6).strokeRoundedRect(tx - tw / 2, -th / 2, tw, th, th / 2);
    scene.tweens.add({ targets: knob, x: on ? tx + tw / 2 - th / 2 : tx - tw / 2 + th / 2, duration: 120 });
    sub.setText(forced || (on ? 'On' : 'Off'));
    fit(t, width - tw - 60 - sub.width);
  };
  knob.x = get() ? tx + tw / 2 - th / 2 : tx - tw / 2 + th / 2;
  const hit = scene.add.zone(0, 0, width, height).setInteractive({ useHandCursor: true });
  c.add(hit);
  hit.on('pointerup', (p, lx, ly, ev) => {
    ev?.stopPropagation?.();
    if (note?.()) return play('deny');
    play('click');
    onChange(!get());
    draw();
  });
  draw();
  c.refresh = draw;
  return c;
}

/** A settings row with a segmented choice (e.g. Off / 50% / 100%). */
export function segmentRow(scene, x, y, width, height, label, options, getIndex, onChange) {
  height = Math.max(height, tapSize());
  const c = scene.add.container(x, y);
  c.add(scene.add.rectangle(0, 0, width, height, 0x1b2a46, 0.9).setStrokeStyle(2, 0x3b5b8a));
  const segW = Math.min(84, (width * 0.6) / options.length);
  const total = segW * options.length;
  const t = fit(text(scene, -width / 2 + 20, 0, label, 24, C.text).setOrigin(0, 0.5), width - total - 60);
  c.add(t);
  const segs = options.map((o, i) => {
    const sx = width / 2 - 20 - total + segW * (i + 0.5);
    const r = scene.add.rectangle(sx, 0, segW - 4, Math.min(44, height - 12), 0x4a566e).setStrokeStyle(2, 0x0a0f1c, 0.6);
    const l = fit(text(scene, sx, 0, o, 18, C.text), segW - 10);
    const hit = scene.add.zone(sx, 0, segW, height).setInteractive({ useHandCursor: true });
    hit.on('pointerup', (p, lx, ly, ev) => {
      ev?.stopPropagation?.();
      play('click');
      onChange(i);
      draw();
    });
    c.add([r, l, hit]);
    return r;
  });
  const draw = () => segs.forEach((r, i) => r.setFillStyle(i === getIndex() ? 0x38e07b : 0x4a566e));
  draw();
  return c;
}
