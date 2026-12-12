import Phaser from 'phaser';
import { FONT } from '../config.js';
import { ZONES } from '../data/balance.js';
import { make, drawPod, drawDrill } from '../textures.js';

// Cover art for the CrazyGames listing, rendered from the game's own sprites.
// Dev only:  /?capture=cover&concept=a&w=1920&h=1080&name=cover-a-landscape
// The game is created at exactly w×h; once the burst is mid-flight the frame is
// snapshotted and POSTed to the dev server, which saves covers/<name>.png.
// Concepts (testers vote): a = the drill bursting through the strata (the original),
// b = "the long way down" (a deep cross-section, tiny pod, the core far below),
// c = "almost there" (the pod breaking into the glowing core chamber).

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CoverScene extends Phaser.Scene {
  constructor() {
    super('Cover');
  }

  create() {
    const concept = (new URLSearchParams(location.search).get('concept') || 'a').toLowerCase();
    if (concept === 'b') this.drawLongWayDown();
    else if (concept === 'c') this.drawAlmostThere();
    else this.drawBurst();
    this.capture();
  }

  // ---- concept A: the drill bursting through the strata (unchanged)
  drawBurst() {
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = H > W * 1.1;
    const square = !portrait && H > W * 0.85;
    const landscape = !portrait && !square;
    const rand = rng(7);
    const S = Math.round(Math.max(W, H) / (portrait ? 11 : square ? 9.5 : 15)); // tile size

    // pod position (drill tip just above a broken seal)
    const px = landscape ? W * 0.7 : W * 0.5;
    const py = landscape ? H * 0.5 : square ? H * 0.6 : H * 0.6;

    // ---- strata: five zone bands, tilted, top (Rustroot) to bottom (Heartcore)
    this.add.rectangle(0, 0, W, H, 0x0b0f1a).setOrigin(0);
    const cols = Math.ceil(W / S) + 1;
    const rows = Math.ceil(H / S) + 1;
    const kinds = [['soft', 0.42], ['mid', 0.25], ['hard', 0.15], ['ore', 0.12], ['rare', 0.06]];
    const pick = () => {
      let r = rand();
      for (const [k, w] of kinds) if ((r -= w) < 0) return k;
      return 'soft';
    };
    const shaftCol = Math.floor(px / S);
    const tipRow = Math.floor((py + S * 0.9) / S);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * S + S / 2;
        const y = r * S + S / 2;
        const t = (y / H) * 0.85 + (x / W) * (landscape ? 0.22 : 0.1) - 0.05;
        const zi = Math.max(0, Math.min(4, Math.floor(t * 5)));
        const z = ZONES[zi];
        // the shaft the pod has dug, and the hole it is smashing open
        if (c === shaftCol && r < tipRow) continue;
        if (Math.abs(c - shaftCol) <= 1 && r === tipRow && c !== shaftCol - 1) continue;
        if (rand() < 0.04) continue; // a few void pockets
        const kind = pick();
        const b = z.blocks[kind] || z.blocks.soft;
        const img = this.add.image(x, y, b.key).setDisplaySize(S, S);
        if (b.tint) img.setTint(b.tint);
        if (z.crystalTints && b.crystal) img.setTint(z.crystalTints[Math.floor(rand() * z.crystalTints.length)]);
        if (kind === 'ore' || kind === 'rare') {
          this.add.image(x, y, 'glow').setDisplaySize(S * 1.6, S * 1.6).setBlendMode('ADD').setAlpha(0.45).setTint(z.glow);
        }
      }
    }
    // the shaft: darker, with the winch cable
    this.add.rectangle(shaftCol * S, 0, S, tipRow * S, 0x05070f, 0.75).setOrigin(0);
    this.add.rectangle(px, 0, Math.max(3, S * 0.05), py - S * 0.5, 0x9aa3b5).setOrigin(0.5, 0);

    // depth darkening + vignette
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.35, 0.35).fillRect(0, H * 0.5, W, H * 0.5);
    this.add.image(W / 2, H / 2, 'vignette').setDisplaySize(W, H).setAlpha(0.85);

    // ---- the pod, big and sharp (redrawn at scale, not upscaled)
    const k = (S * 2.1) / 64;
    make(this, 'pod-xl', Math.ceil(64 * k), Math.ceil(64 * k), (g) => drawPod(g, k));
    make(this, 'drill-xl', Math.ceil(40 * k), Math.ceil(30 * k), (g) => drawDrill(g, 1, k));
    const tipY = py + 41 * k;
    this.add.image(px, tipY, 'glow').setDisplaySize(S * 6, S * 6).setBlendMode('ADD').setTint(0xffc06a).setAlpha(0.9);
    this.add.image(px, tipY + S * 0.3, 'flare_01').setDisplaySize(S * 3.6, S * 3.6).setBlendMode('ADD').setAlpha(0.75);
    // speed lines above the pod
    for (let i = 0; i < 9; i++) {
      const sx = px + (rand() - 0.5) * S * 1.6;
      this.add.image(sx, py - S * (1.4 + rand() * 1.6), 'speedline').setDisplaySize(S * 0.05, S * (0.8 + rand())).setAlpha(0.28).setBlendMode('ADD');
    }
    const pod = this.add.container(px, py, [this.add.image(0, 26 * k, 'drill-xl'), this.add.image(0, -4 * k, 'pod-xl')]);
    pod.setRotation(landscape ? 0.1 : 0.05);
    pod.setDepth(10); // in front of the debris

    // ---- the burst: rock chunks, crystal shards, gems, a shock ring
    const burst = (tex, n, cfg) => this.add.particles(0, 0, tex, { emitting: false, ...cfg }).explode(n, px, tipY + S * 0.2);
    burst('circle_05', 1, { speed: 0, lifespan: 2000, scale: { start: (S * 3) / 128, end: (S * 3.2) / 128 }, alpha: 0.7, blendMode: 'ADD', tint: 0xffe2a0 });
    const chunkTints = [0x9b6b43, 0x7a4f30, 0xb07cff, 0xff7ae0, 0x6ff2ff];
    burst('chunk', 46, { speed: { min: S * 3, max: S * 9 }, angle: { min: 150, max: 390 }, gravityY: S * 4, lifespan: 4000, scale: { min: S / 70, max: S / 30 }, rotate: { min: 0, max: 360 }, tint: { onEmit: () => chunkTints[Math.floor(rand() * chunkTints.length)] } });
    burst('shard', 26, { speed: { min: S * 4, max: S * 10 }, angle: { min: 150, max: 390 }, lifespan: 4000, scale: { min: S / 90, max: S / 45 }, rotate: { min: 0, max: 360 }, blendMode: 'ADD', tint: { onEmit: () => [0x6ff2ff, 0xff7ad9, 0xffc75a][Math.floor(rand() * 3)] } });
    burst('gem-ui', 14, { speed: { min: S * 4, max: S * 8 }, angle: { min: 160, max: 380 }, lifespan: 4000, scale: { min: S / 110, max: S / 70 }, rotate: { min: -30, max: 30 } });
    burst('spark_05', 22, { speed: { min: S * 6, max: S * 12 }, angle: { min: 150, max: 390 }, lifespan: 4000, scale: { min: S / 500, max: S / 260 }, blendMode: 'ADD', tint: 0xffd36a });

    // ---- title (the only text). Dark wash behind it for thumbnail contrast.
    const wash = this.add.graphics().setDepth(20);
    if (landscape) wash.fillGradientStyle(0x05070f, 0x05070f, 0x05070f, 0x05070f, 0.82, 0, 0.82, 0).fillRect(0, 0, W * 0.62, H);
    else wash.fillGradientStyle(0x05070f, 0x05070f, 0x05070f, 0x05070f, 0.85, 0.85, 0, 0).fillRect(0, 0, W, H * (portrait ? 0.42 : 0.45));
    const big = landscape ? H * 0.22 : portrait ? W * 0.24 : W * 0.2;
    const small = big * 0.5;
    const tx = landscape ? W * 0.05 : W / 2;
    const ty = landscape ? H * 0.2 : portrait ? H * 0.1 : H * 0.13;
    const style = (size, stroke) => ({ fontFamily: FONT, fontSize: `${Math.round(size)}px`, color: '#fff', stroke: '#2a1300', strokeThickness: Math.round(size * stroke), shadow: { offsetX: 0, offsetY: Math.round(size * 0.07), color: '#000000', blur: Math.round(size * 0.12), fill: true, stroke: true } });
    const gold = (t) => {
      const g = t.context.createLinearGradient(0, t.padding.top || 0, 0, t.height * 0.85);
      g.addColorStop(0, '#fff6c2');
      g.addColorStop(0.5, '#ffd23f');
      g.addColorStop(1, '#ff9a1a');
      return t.setFill(g);
    };
    const red = (t) => {
      const g = t.context.createLinearGradient(0, 0, 0, t.height * 0.85);
      g.addColorStop(0, '#ffb199');
      g.addColorStop(0.45, '#ff4d3d');
      g.addColorStop(1, '#d4002a');
      return t.setFill(g);
    };
    const only = gold(this.add.text(0, 0, 'ONLY ', style(big, 0.12))).setDepth(21);
    const pct = red(this.add.text(0, 0, '1%', style(big * 1.12, 0.12))).setDepth(21);
    const line2 = gold(this.add.text(0, 0, 'REACH THE CORE', style(small * 1.05, 0.14))).setDepth(21);
    const w1 = only.width + pct.width;
    const x1 = landscape ? tx : tx - w1 / 2;
    only.setOrigin(0, 0.5).setPosition(x1, ty);
    pct.setOrigin(0, 0.5).setPosition(x1 + only.width, ty - big * 0.03).setRotation(-0.06);
    line2.setOrigin(landscape ? 0 : 0.5, 0.5).setPosition(landscape ? tx + big * 0.04 : tx, ty + big * 0.78);
    // keep the title inside the frame
    const maxW = landscape ? W * 0.6 : W * 0.92;
    const fit = Math.min(1, maxW / Math.max(w1, line2.width));
    if (fit < 1) {
      for (const t of [only, pct, line2]) t.setScale(fit);
      pct.x = x1 + only.width * fit;
      if (!landscape) {
        const nx = tx - (w1 * fit) / 2;
        only.x = nx;
        pct.x = nx + only.width * fit;
      }
    }

  }

  capture() {
    const W = this.scale.width;
    const H = this.scale.height;
    const name = new URLSearchParams(location.search).get('name') || `cover-${W}x${H}`;
    this.time.delayedCall(380, () => {
      this.game.renderer.snapshot((img) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        c.getContext('2d').drawImage(img, 0, 0);
        c.toBlob(async (blob) => {
          const r = await fetch(`__capture?name=${encodeURIComponent(name)}.png`, { method: 'POST', body: blob });
          window.coverDone = `${name}.png ${r.status} ${blob.size}`;
          this.scene.pause();
        }, 'image/png');
      });
    });
  }

  // ---- shared by B and C: the title, "ONLY 1%" over "REACH THE CORE" (the only text)
  title(x, y, big, { align = 'center', maxW = this.scale.width * 0.92 } = {}) {
    const small = big * 0.5;
    const style = (size, stroke) => ({ fontFamily: FONT, fontSize: `${Math.round(size)}px`, color: '#fff', stroke: '#2a1300', strokeThickness: Math.round(size * stroke), shadow: { offsetX: 0, offsetY: Math.round(size * 0.07), color: '#000000', blur: Math.round(size * 0.12), fill: true, stroke: true } });
    const grad = (t, stops) => {
      const g = t.context.createLinearGradient(0, t.padding.top || 0, 0, t.height * 0.85);
      stops.forEach(([at, col]) => g.addColorStop(at, col));
      return t.setFill(g);
    };
    const GOLD = [[0, '#fff6c2'], [0.5, '#ffd23f'], [1, '#ff9a1a']];
    const RED = [[0, '#ffb199'], [0.45, '#ff4d3d'], [1, '#d4002a']];
    const only = grad(this.add.text(0, 0, 'ONLY ', style(big, 0.12)), GOLD).setDepth(31);
    const pct = grad(this.add.text(0, 0, '1%', style(big * 1.12, 0.12)), RED).setDepth(31);
    const line2 = grad(this.add.text(0, 0, 'REACH THE CORE', style(small * 1.05, 0.14)), GOLD).setDepth(31);
    const k = Math.min(1, maxW / Math.max(only.width + pct.width, line2.width));
    for (const t of [only, pct, line2]) t.setScale(k);
    const w1 = (only.width + pct.width) * k;
    const x1 = align === 'left' ? x : x - w1 / 2;
    only.setOrigin(0, 0.5).setPosition(x1, y);
    pct.setOrigin(0, 0.5).setPosition(x1 + only.width * k, y - big * 0.03 * k).setRotation(-0.06);
    line2.setOrigin(align === 'left' ? 0 : 0.5, 0.5).setPosition(align === 'left' ? x + big * 0.04 * k : x, y + big * 0.78 * k);
    return { top: y - big * 0.6 * k, bottom: y + big * 0.78 * k + small * 0.62 * k };
  }

  // the pod, redrawn at size `px` (not upscaled); returns { pod, tipY } at (x, y)
  bigPod(x, y, size, key) {
    const k = size / 64;
    make(this, `pod-${key}`, Math.ceil(64 * k), Math.ceil(64 * k), (g) => drawPod(g, k));
    make(this, `drill-${key}`, Math.ceil(40 * k), Math.ceil(30 * k), (g) => drawDrill(g, 1, k));
    const pod = this.add.container(x, y, [this.add.image(0, 26 * k, `drill-${key}`), this.add.image(0, -4 * k, `pod-${key}`)]);
    return { pod, tipY: y + 41 * k, k };
  }

  // a zone block at (x, y), size S
  block(z, kind, x, y, S, rand) {
    const b = z.blocks[kind] || z.blocks.soft;
    const img = this.add.image(x, y, b.key).setDisplaySize(S, S);
    if (b.tint) img.setTint(b.tint);
    if (z.crystalTints && b.crystal) img.setTint(z.crystalTints[Math.floor(rand() * z.crystalTints.length)]);
    if (kind === 'ore' || kind === 'rare') this.add.image(x, y, 'glow').setDisplaySize(S * 1.6, S * 1.6).setBlendMode('ADD').setAlpha(0.4).setTint(z.glow);
    return img;
  }

  // the core: a hot pink sphere, its edge crusted with the game's core-rock tiles
  // the core: a hot pink orb of light (stacked soft glows, no hard edge)
  coreSphere(x, y, R) {
    const g = (size, tint, alpha, dy = 0) => this.add.image(x, y + dy, 'glow').setDisplaySize(size, size).setBlendMode('ADD').setTint(tint).setAlpha(alpha).setDepth(7);
    g(R * 6, 0xff3fa8, 0.9);
    g(R * 3.2, 0xff4fd8, 1);
    g(R * 2.4, 0xff4fd8, 1);
    g(R * 1.8, 0xff8fe6, 1, -R * 0.1);
    g(R * 1.2, 0xffd6f4, 1, -R * 0.2);
    g(R * 0.7, 0xffffff, 0.9, -R * 0.25);
    this.add.image(x, y - R * 0.25, 'flare_01').setDisplaySize(R * 3.4, R * 3.4).setBlendMode('ADD').setAlpha(0.75).setDepth(8);
  }

  // ---- concept B: "the long way down". A deep cross-section through all five zones:
  // the tiny pod just under the surface, the glowing core far below.
  drawLongWayDown() {
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = H > W * 1.1;
    const square = !portrait && H > W * 0.85;
    const rand = rng(21);
    const S = Math.round(portrait ? W / 26 : square ? W / 28 : H / 36); // small tiles: it's a long way
    const U = S * 1.5; // the pod and rig are drawn a little larger than the tiles, to stay readable
    const surfaceY = Math.round(H * (portrait ? 0.32 : square ? 0.36 : 0.37) / S) * S;
    const cx = Math.floor(W / 2 / S) * S + S / 2; // the shaft column's centre
    const coreR = portrait ? W * 0.3 : square ? W * 0.25 : H * 0.25;
    const coreY = H + coreR * 0.2;

    // sky: deep night, a few stars
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x050914, 0x050914, 0x16264d, 0x16264d, 1).fillRect(0, 0, W, surfaceY);
    for (let i = 0; i < 70; i++) this.add.circle(rand() * W, rand() * surfaceY * 0.95, 0.6 + rand() * 1.6, 0xffffff, 0.25 + rand() * 0.5);

    // the strata: zone bands get taller with depth (it feels deeper), a seal row between them
    const weights = [1, 1.25, 1.45, 1.65, 1.9];
    const span = coreY - coreR * 0.2 - surfaceY;
    const total = weights.reduce((a, b) => a + b, 0);
    const bounds = [surfaceY];
    weights.forEach((w) => bounds.push(bounds[bounds.length - 1] + (span * w) / total));
    const zoneAt = (y) => Math.min(4, bounds.findIndex((b, i) => i > 0 && y < b) - 1 < 0 ? 4 : bounds.findIndex((b, i) => i > 0 && y < b) - 1);
    const kinds = [['soft', 0.45], ['mid', 0.25], ['hard', 0.16], ['ore', 0.1], ['rare', 0.04]];
    const pick = () => {
      let v = rand();
      for (const [kk, w] of kinds) if ((v -= w) < 0) return kk;
      return 'soft';
    };
    const podY = surfaceY + U * 1.3;
    const cols = Math.ceil(W / S) + 1;
    for (let y = surfaceY + S / 2; y < H + S; y += S) {
      const zi = zoneAt(y);
      const z = ZONES[zi];
      const seal = zi > 0 && y - bounds[zi] < S;
      for (let c = 0; c < cols; c++) {
        const x = c * S + S / 2;
        if (Math.hypot(x - cx, y - coreY) < coreR * (1.08 + rand() * 0.12)) continue; // the core's chamber, ragged
        if (Math.abs(x - cx) < 1 && y < podY + U) continue; // the shaft dug so far
        if (seal) {
          const img = this.add.image(x, y, z.seal.key).setDisplaySize(S, S);
          if (z.seal.tint) img.setTint(z.seal.tint);
          continue;
        }
        if (rand() < 0.03) continue;
        this.block(z, pick(), x, y, S, rand);
      }
    }
    // grass on the surface
    this.add.rectangle(0, surfaceY - S * 0.12, W, S * 0.3, 0x4fbf55).setOrigin(0, 0.5);
    this.add.rectangle(0, surfaceY + S * 0.06, W, S * 0.1, 0x2f7a35).setOrigin(0, 0.5);
    // depth: a shade over the middle zones, lit again by the core near the bottom
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.5, 0.5).fillRect(0, surfaceY + S, W, (H - surfaceY) * 0.45);
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.5, 0.5, 0, 0).fillRect(0, surfaceY + S + (H - surfaceY) * 0.45, W, (H - surfaceY) * 0.4);

    // the rig over the shaft and the cable down to the pod
    const rg = this.add.graphics();
    const rh = U * 2.3;
    rg.lineStyle(Math.max(3, U * 0.16), 0xffc83d).lineBetween(cx - U * 1.3, surfaceY, cx - U * 0.25, surfaceY - rh).lineBetween(cx + U * 1.3, surfaceY, cx + U * 0.25, surfaceY - rh);
    rg.fillStyle(0x2a2f3a).fillRect(cx - U * 0.7, surfaceY - rh - U * 0.18, U * 1.4, U * 0.3);
    rg.fillStyle(0x9aa3b5).fillCircle(cx, surfaceY - rh, U * 0.22);
    this.add.rectangle(cx, surfaceY - rh, Math.max(2, U * 0.05), podY - (surfaceY - rh) - U * 0.6, 0x9aa3b5).setOrigin(0.5, 0);

    // the path still to go: a dotted line down to the core
    const { pod, tipY } = this.bigPod(cx, podY, U * 1.5, 'b');
    for (let y = tipY + S; y < coreY - coreR * 1.1; y += S * 1.1) {
      const f = (y - tipY) / (coreY - coreR - tipY);
      this.add.circle(cx, y, Math.max(2, S * 0.12), 0xffd6f4, 0.35 + 0.5 * f).setDepth(5);
    }

    // the core: a big glowing pink sphere, light spilling up through the deep zones
    this.add.circle(cx, coreY, coreR * 1.1, 0x2a0626).setDepth(6);
    this.coreSphere(cx, coreY, coreR);

    // the pod: tiny, but glowing so it reads at thumbnail size
    this.add.image(cx, podY, 'glow').setDisplaySize(U * 5, U * 5).setBlendMode('ADD').setTint(0xffc06a).setAlpha(0.9).setDepth(9);
    pod.setDepth(10);
    this.add.image(W / 2, H / 2, 'vignette').setDisplaySize(W, H).setAlpha(0.6).setDepth(20);

    // the title, in the sky above the rig
    const big = portrait ? W * 0.18 : square ? W * 0.15 : H * 0.15;
    const room = surfaceY - rh - U * 0.6;
    this.title(W / 2, Math.max(room * 0.36, big * 0.68), big, { maxW: W * (portrait ? 0.9 : 0.86) });
  }

  // ---- concept C: "almost there". The pod breaks through into the glowing core chamber.
  drawAlmostThere() {
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = H > W * 1.1;
    const square = !portrait && H > W * 0.85;
    const landscape = !portrait && !square;
    const rand = rng(33);
    const S = Math.round(portrait ? W / 5.2 : square ? W / 5.6 : H / 6.2); // big tiles: up close
    const px = landscape ? W * 0.68 : W * 0.5;
    const ceilY = Math.round((landscape ? H * 0.5 : portrait ? H * 0.56 : H * 0.62) / S) * S; // the chamber's ceiling
    const z = ZONES[4];

    // the chamber: deep magenta, flooded with light from the core below
    this.add.rectangle(0, 0, W, H, 0x1a0418).setOrigin(0);
    const ch = this.add.graphics();
    ch.fillGradientStyle(0x3a0834, 0x3a0834, 0xa0157e, 0xa0157e, 1).fillRect(0, ceilY, W, H - ceilY);
    const coreR = landscape ? H * 0.3 : W * 0.36;
    const coreY = H + coreR * 0.05;
    const coreX = landscape ? px - W * 0.04 : W / 2;
    // light rays from the core, up through the chamber
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 2.2;
      const len = (H - ceilY + coreR) * (0.9 + rand() * 0.6);
      this.add.image(coreX + Math.cos(a) * len * 0.5, coreY + Math.sin(a) * len * 0.5, 'speedline')
        .setDisplaySize(S * (0.25 + rand() * 0.5), len).setRotation(a + Math.PI / 2).setBlendMode('ADD').setTint(0xffb0ec).setAlpha(0.18 + rand() * 0.12);
    }
    this.coreSphere(coreX, coreY, coreR);

    // the Heartcore rock above, lit pink from underneath; a hole where the pod breaks through
    const cols = Math.ceil(W / S) + 1;
    const holeC = Math.floor(px / S);
    const kinds = [['soft', 0.4], ['mid', 0.25], ['hard', 0.22], ['ore', 0.09], ['rare', 0.04]];
    const pick = () => {
      let v = rand();
      for (const [kk, w] of kinds) if ((v -= w) < 0) return kk;
      return 'soft';
    };
    for (let y = ceilY - S / 2; y > -S; y -= S) {
      for (let c = 0; c < cols; c++) {
        const x = c * S + S / 2;
        if (c === holeC) continue; // the pod's shaft, and the hole it is smashing open
        // a ragged ceiling edge
        if (y > ceilY - S && rand() < 0.18) continue;
        this.block(z, pick(), x, y, S, rand);
      }
    }
    this.add.rectangle(holeC * S, 0, S, ceilY, 0x05020a, 0.7).setOrigin(0);
    const under = this.add.graphics();
    under.fillGradientStyle(0xff4fd8, 0xff4fd8, 0xff4fd8, 0xff4fd8, 0, 0, 0.35, 0.35).fillRect(0, ceilY - S * 1.6, W, S * 1.6);
    under.setBlendMode('ADD');
    // the top fades to dark, for the title
    const top = this.add.graphics().setDepth(25);
    if (landscape) top.fillGradientStyle(0x0a0208, 0x0a0208, 0x0a0208, 0x0a0208, 0.88, 0, 0.88, 0).fillRect(0, 0, W * 0.6, H);
    else top.fillGradientStyle(0x0a0208, 0x0a0208, 0x0a0208, 0x0a0208, 0.9, 0.9, 0, 0).fillRect(0, 0, W, H * 0.42);

    // the pod, big, drill through the ceiling, lit from below
    const { pod, tipY, k } = this.bigPod(px, ceilY - S * 0.35, S * (square ? 1.65 : 1.9), 'c');
    pod.setRotation(landscape ? 0.08 : 0.04).setDepth(10);
    this.add.image(px, tipY, 'glow').setDisplaySize(S * 5, S * 5).setBlendMode('ADD').setTint(0xffd0f0).setAlpha(0.9).setDepth(9);
    this.add.image(px, tipY + S * 0.2, 'flare_01').setDisplaySize(S * 3.2, S * 3.2).setBlendMode('ADD').setAlpha(0.8).setDepth(9);
    this.add.image(px, ceilY - S * 0.35, 'glow').setDisplaySize(S * 2.6, S * 2.6).setBlendMode('ADD').setTint(0xff6ad8).setAlpha(0.35).setDepth(11);

    // the breakthrough: rock chunks, core shards and gems fanning out into the light. Placed,
    // not simulated, so every capture is crisp (particles barely move before the snapshot).
    this.add.image(px, tipY, 'circle_05').setDisplaySize(S * 2.6, S * 2.6).setBlendMode('ADD').setTint(0xffd6f4).setAlpha(0.7).setDepth(12);
    const fan = (n, place) => {
      for (let i = 0; i < n; i++) {
        const a = (0.08 + rand() * 0.84) * Math.PI; // downwards, left to right
        const d = S * (0.7 + Math.pow(rand(), 0.7) * 3.4);
        place(px + Math.cos(a) * d * 1.25, tipY + Math.sin(a) * d * 0.9, d);
      }
    };
    const chunkTints = [0xa04880, 0x2f8f8c, 0xff5ac8, 0x5a2a70];
    fan(22, (x, y, d) => this.add.image(x, y, 'chunk').setDisplaySize(S * (0.12 + rand() * 0.16), S * (0.12 + rand() * 0.16)).setRotation(rand() * 6.3).setTint(chunkTints[Math.floor(rand() * 4)]).setDepth(12));
    fan(16, (x, y) => this.add.image(x, y, 'shard').setScale(S / (70 + rand() * 50)).setRotation(rand() * 6.3).setBlendMode('ADD').setTint([0xff6ad8, 0x5affb0, 0xffd6f4][Math.floor(rand() * 3)]).setDepth(12));
    fan(12, (x, y) => {
      this.add.image(x, y, 'glow').setDisplaySize(S * 0.7, S * 0.7).setBlendMode('ADD').setTint(0x8ff0ff).setAlpha(0.5).setDepth(12);
      this.add.image(x, y, 'gem-ui').setDisplaySize(S * 0.3, S * 0.3).setRotation((rand() - 0.5) * 0.9).setDepth(13);
    });
    // a few big gems already floating in the light
    for (let i = 0; i < 7; i++) {
      const gx = rand() * W;
      const gy = ceilY + S * 0.8 + rand() * (H - ceilY - S * 1.2);
      if (Math.abs(gx - px) < S * 1.2) continue;
      const tint = rand() < 0.5 ? 0xffb0f0 : 0x9affd8;
      this.add.image(gx, gy, 'glow').setDisplaySize(S * 1.1, S * 1.1).setBlendMode('ADD').setTint(tint).setAlpha(0.55).setDepth(12);
      this.add.image(gx, gy, 'gem-ui').setDisplaySize(S * 0.42, S * 0.42).setTint(tint).setRotation((rand() - 0.5) * 0.8).setDepth(12);
    }
    this.add.image(W / 2, H / 2, 'vignette').setDisplaySize(W, H).setAlpha(0.55).setDepth(20);
    void k;

    // the title
    if (landscape) this.title(W * 0.05, H * 0.2, H * 0.22, { align: 'left', maxW: W * 0.56 });
    else this.title(W / 2, portrait ? H * 0.1 : H * 0.11, portrait ? W * 0.24 : W * 0.17);
  }
}
