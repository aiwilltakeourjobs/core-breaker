// The depth gauge: the road to the core. Five named zones, the core at CORE_DEPTH,
// a gold tick at the best depth and a marker for the pod. Vertical in the landscape
// HUD, horizontal in portrait, and a compact strip (no labels) on the surface.
import Phaser from 'phaser';
import { C } from './config.js';
import { ZONES, UPGRADES, CORE_DEPTH, MILESTONES, milestoneGems } from './data/balance.js';
import { fmt } from './format.js';
import { text, fit } from './ui.js';

export const SHORT_NAMES = { crust: 'Crust', prism: 'Prism', cinder: 'Cinder', rime: 'Rime', heart: 'Heart' };
const CORE_COLOR = 0xff4fd8;

/** The next depth worth aiming for: a milestone, a zone border or the core. */
export function nextMilestone(depth) {
  const marks = [...MILESTONES, ...ZONES.map((z) => z.from), CORE_DEPTH].filter((m) => m > depth).sort((a, b) => a - b);
  if (marks.length) return marks[0];
  return Math.ceil((depth + 1) / 100) * 100; // past the core: every 100 m
}

/** The milestone before `m` (0 for the first). */
export function prevMilestone(m) {
  const marks = [0, ...MILESTONES, ...ZONES.map((z) => z.from)].filter((x) => x < m);
  return marks.length ? Math.max(...marks) : 0;
}

/** What reaching milestone `m` gives: a new zone, a new upgrade, or gems. `short` for narrow HUDs. */
export function milestoneReward(m, short = false) {
  if (m === CORE_DEPTH) return short ? 'CORE' : 'THE CORE';
  const zone = ZONES.find((z) => z.from === m && m > 0);
  if (zone) return short ? SHORT_NAMES[zone.id] : `${SHORT_NAMES[zone.id]} zone`;
  const up = UPGRADES.find((u) => u.unlock === m);
  if (up) return short ? 'Upgrade' : up.name;
  if (m > CORE_DEPTH) return 'new best';
  return `+${fmt(milestoneGems(m))} gems`;
}

/**
 * @param scene
 * @param o { x, y, len, vertical, labels, best, add } x/y = start of the bar (top or left).
 *          `add(obj)` registers each object (e.g. the HUD list); returns the object.
 */
export function depthGauge(scene, { x, y, len, vertical = true, labels = true, best = 0, thick = 16, narrow = false, add = (o) => o }) {
  const parts = [];
  const put = (o) => (parts.push(o), add(o));
  const pos = (d) => (Phaser.Math.Clamp(d, 0, CORE_DEPTH) / CORE_DEPTH) * len;
  const g = put(scene.add.graphics());
  const at = (d) => (vertical ? { x, y: y + pos(d) } : { x: x + pos(d), y });
  // zone segments
  const labelObjs = [];
  ZONES.forEach((z, i) => {
    const a = pos(z.from);
    const b = pos(i + 1 < ZONES.length ? ZONES[i + 1].from : CORE_DEPTH);
    g.fillStyle(z.glow, 0.85);
    if (vertical) g.fillRect(x, y + a, thick, b - a - 1);
    else g.fillRect(x + a, y, b - a - 1, thick);
    if (labels) {
      // the last label keeps clear of the CORE label at the end of the bar
      const mid = (a + b) / 2;
      const t = vertical
        ? text(scene, x + thick + 8, y + mid, SHORT_NAMES[z.id] || z.name, 17, C.dim).setOrigin(0, 0.5)
        : text(scene, x + mid, y + thick + 12, SHORT_NAMES[z.id] || z.name, 17, C.dim);
      t.zoneIndex = i;
      labelObjs.push(put(t));
    }
  });
  // short zones (Crust is 50 m of 800): keep vertical labels a line apart, and clear of CORE at the end
  if (labels && vertical && labelObjs.length) {
    const gap = labelObjs[0].height + 2;
    for (let i = 1; i < labelObjs.length; i++) labelObjs[i].y = Math.max(labelObjs[i].y, labelObjs[i - 1].y + gap);
    let limit = y + len - gap;
    for (let i = labelObjs.length - 1; i >= 0; i--) {
      labelObjs[i].y = Math.min(labelObjs[i].y, limit);
      limit = labelObjs[i].y - gap;
    }
  }
  if (labels && !vertical && labelObjs.length) {
    // full-size labels, nudged apart left to right, and kept inside the bar's ends
    for (let i = 1; i < labelObjs.length; i++) {
      const p = labelObjs[i - 1];
      labelObjs[i].x = Math.max(labelObjs[i].x, p.x + p.width / 2 + 8 + labelObjs[i].width / 2);
    }
    let limit = x + len + 6;
    for (let i = labelObjs.length - 1; i >= 0; i--) {
      const t = labelObjs[i];
      t.x = Math.min(t.x, limit - t.width / 2);
      limit = t.x - t.width / 2 - 8;
    }
    labelObjs[0].x = Math.max(labelObjs[0].x, x - 10 + labelObjs[0].width / 2);
  }
  // milestone ticks: small notches, so progress shows between zones
  g.lineStyle(2, 0x0a0f1c, 0.55);
  for (const m of MILESTONES) {
    if (m >= CORE_DEPTH) continue;
    const q = pos(m);
    if (vertical) g.lineBetween(x, y + q, x + thick * 0.6, y + q);
    else g.lineBetween(x + q, y, x + q, y + thick * 0.6);
  }
  g.lineStyle(2, 0x0a0f1c, 0.9).strokeRect(x, y, vertical ? thick : len, vertical ? len : thick);
  // the core: a glowing cap at the end of the bar
  const cp = at(CORE_DEPTH);
  const coreDot = put(scene.add.circle(vertical ? x + thick / 2 : cp.x, vertical ? cp.y : y + thick / 2, thick * 0.75, CORE_COLOR).setStrokeStyle(3, 0xffffff));
  scene.tweens.add({ targets: coreDot, scale: 1.2, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  if (labels) {
    put(
      vertical
        ? text(scene, x + thick + 8, cp.y + 2, narrow ? 'CORE' : `CORE ${CORE_DEPTH} m`, 17, '#ff9ae8').setOrigin(0, 0.5)
        : text(scene, cp.x, y - 14, 'CORE', 17, '#ff9ae8'),
    );
  }
  // best depth: a gold tick; the pod: a white arrow
  const bestTick = put(scene.add.rectangle(0, 0, vertical ? thick + 8 : 4, vertical ? 4 : thick + 8, 0xffd23f));
  const pod = put(scene.add.triangle(0, 0, 0, 0, 14, 8, 0, 16, 0xffffff).setStrokeStyle(2, 0x0a0f1c));
  if (!vertical) pod.setAngle(90);
  if (!labels) pod.setVisible(false); // the compact strip shows the best depth only

  const api = {
    parts,
    best,
    setBest(d) {
      api.best = d;
      const p = at(d);
      bestTick.setPosition(vertical ? x + thick / 2 : p.x, vertical ? p.y : y + thick / 2);
      return api;
    },
    setDepth(d) {
      const p = at(d);
      if (vertical) pod.setPosition(x - 12, p.y);
      else pod.setPosition(p.x, y - 10);
      const zi = ZONES.reduce((k, z, i) => (d >= z.from ? i : k), 0);
      for (const t of labelObjs) t.setColor(t.zoneIndex === zi ? C.text : C.dim);
      return api;
    },
    destroy() {
      for (const o of parts) o.destroy();
    },
  };
  api.setBest(best).setDepth(0);
  return api;
}
