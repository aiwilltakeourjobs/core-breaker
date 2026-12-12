import Phaser from 'phaser';
import { FONT } from '../config.js';
import { ZONES } from '../data/balance.js';
import { make, drawPod, drawDrill } from '../textures.js';

// Cover art for the CrazyGames listing, rendered from the game's own sprites.
// Dev only:  /?capture=cover&w=1920&h=1080&name=cover-landscape
// The game is created at exactly w×h; once the burst is mid-flight the frame is
// snapshotted and POSTed to the dev server, which saves covers/<name>.png.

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

    // ---- capture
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
}
