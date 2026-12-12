// Code-made textures: the drill pod, particles, crack overlays, glows and
// upgrade icons, drawn once at boot in the same flat style as the Kenney tiles.

export function make(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({}, false);
  draw(g, w, h);
  g.generateTexture(key, w, h);
  g.destroy();
}

// Seeded RNG so the crack textures look the same every load.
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

/** The drill pod body, 64×64 at s = 1. Exported so the cover scene can draw it large and sharp. */
export function drawPod(g, s = 1) {
  const R = (x, y, w, h, r) => g.fillRoundedRect(x * s, y * s, w * s, h * s, r * s);
  // treads (top, since the drill points down the pod "back" is up)
  g.fillStyle(0x3a3f4b);
  R(4, 2, 56, 14, 6);
  g.fillStyle(0x596070);
  for (let i = 0; i < 5; i++) g.fillCircle((12 + i * 10) * s, 9 * s, 4 * s);
  // body
  g.fillStyle(0xf2a516);
  R(6, 12, 52, 34, 9);
  g.fillStyle(0xffc83d);
  R(6, 12, 52, 22, 9);
  // hazard stripe
  g.fillStyle(0x2b2f3a).fillRect(10 * s, 36 * s, 44 * s, 6 * s);
  g.fillStyle(0xffc83d);
  for (let i = 0; i < 5; i++) g.fillTriangle((12 + i * 9) * s, 42 * s, (17 + i * 9) * s, 36 * s, (20 + i * 9) * s, 36 * s);
  // cockpit window
  g.fillStyle(0x23314a).fillCircle(32 * s, 24 * s, 9 * s);
  g.fillStyle(0x6ff2ff).fillCircle(32 * s, 24 * s, 7 * s);
  g.fillStyle(0xffffff, 0.8).fillCircle(29 * s, 21 * s, 2.5 * s);
  // drill mount
  g.fillStyle(0x8a93a6).fillRect(20 * s, 44 * s, 24 * s, 6 * s);
}

/** The drill bit, 40×30 at s = 1; frame f (0/1) shifts the spiral for the spin animation. */
export function drawDrill(g, f = 0, s = 1) {
  g.fillStyle(0xb9c2d3).fillTriangle(0, 0, 40 * s, 0, 20 * s, 30 * s);
  g.fillStyle(0x7d879b);
  for (let i = 0; i < 4; i++) {
    const y = 3 + i * 7 + f * 3.5;
    const half = 20 * (1 - y / 30);
    g.fillTriangle((20 - half) * s, y * s, (20 + half) * s, y * s, (20 + half * 0.6) * s, (y + 3) * s);
  }
  g.fillStyle(0xffffff, 0.5).fillTriangle(6 * s, 0, 12 * s, 0, 20 * s, 26 * s);
}

export function makeTextures(scene) {
  // ---- particles
  make(scene, 'dot', 16, 16, (g) => g.fillStyle(0xffffff).fillCircle(8, 8, 8));
  make(scene, 'chunk', 14, 14, (g) => g.fillStyle(0xffffff).fillRect(0, 0, 14, 14));
  make(scene, 'spark', 24, 6, (g) => g.fillStyle(0xffffff).fillRoundedRect(0, 0, 24, 6, 3));
  make(scene, 'shard', 12, 22, (g) => {
    g.fillStyle(0xffffff).fillTriangle(6, 0, 12, 14, 0, 14);
    g.fillStyle(0xffffff, 0.7).fillTriangle(0, 14, 12, 14, 6, 22);
  });
  make(scene, 'ring', 64, 64, (g) => g.lineStyle(6, 0xffffff).strokeCircle(32, 32, 28));
  make(scene, 'glow', 128, 128, (g) => {
    for (let i = 32; i > 0; i--) g.fillStyle(0xffffff, 0.035).fillCircle(64, 64, i * 2);
  });
  make(scene, 'speedline', 6, 48, (g) => g.fillStyle(0xffffff).fillRect(0, 0, 6, 48));
  make(scene, 'px', 4, 4, (g) => g.fillStyle(0xffffff).fillRect(0, 0, 4, 4));

  // ---- crack overlays, 3 stages, same 128 px space as the tiles
  for (let stage = 1; stage <= 3; stage++) {
    make(scene, `crack${stage}`, 128, 128, (g) => {
      const R = rng(7 + stage * 13);
      const lines = 2 + stage * 2;
      g.lineStyle(6, 0x000000, 0.55);
      for (let i = 0; i < lines; i++) {
        let x = 64 + (R() - 0.5) * 20;
        let y = 64 + (R() - 0.5) * 20;
        let a = (i / lines) * Math.PI * 2 + R();
        g.beginPath();
        g.moveTo(x, y);
        const segs = 2 + stage;
        for (let s = 0; s < segs; s++) {
          a += (R() - 0.5) * 1.2;
          const len = 10 + R() * 14;
          x += Math.cos(a) * len;
          y += Math.sin(a) * len;
          g.lineTo(Math.max(4, Math.min(124, x)), Math.max(4, Math.min(124, y)));
        }
        g.strokePath();
      }
    });
  }

  // ---- the drill pod (faces down; the Mine scene rotates it for left/right)
  make(scene, 'pod', 64, 64, (g) => drawPod(g, 1));
  for (let f = 0; f < 2; f++) make(scene, `drill${f}`, 40, 30, (g) => drawDrill(g, f, 1));

  // ---- drone
  make(scene, 'drone', 40, 28, (g) => {
    g.fillStyle(0x596070).fillRect(4, 6, 32, 3);
    g.fillStyle(0xd7dde8).fillEllipse(8, 6, 14, 4).fillEllipse(32, 6, 14, 4);
    g.fillStyle(0x2fd0a0).fillRoundedRect(10, 9, 20, 14, 6);
    g.fillStyle(0x23314a).fillCircle(20, 16, 4);
    g.fillStyle(0xffffff).fillCircle(19, 15, 1.5);
  });

  // ---- fuel cell overlay (drawn on a glass tile)
  // fuel block: a riveted metal crate filling the tile, a glowing green tank inside
  make(scene, 'fuelblock', 128, 128, (g) => {
    g.fillStyle(0x22302a).fillRect(0, 0, 128, 128);
    g.fillStyle(0x3b4a42).fillRect(6, 6, 116, 116);
    g.fillStyle(0x18221d).fillRect(16, 16, 96, 96);
    g.fillStyle(0x7d8a84);
    for (const [x, y] of [[12, 12], [116, 12], [12, 116], [116, 116]]) g.fillCircle(x, y, 5);
    g.fillStyle(0x1f9c55).fillRoundedRect(34, 30, 60, 76, 12);
    g.fillStyle(0x38e07b).fillRoundedRect(38, 34, 52, 68, 10);
    g.fillStyle(0xb8ffd6).fillRoundedRect(46, 40, 10, 54, 5);
    g.fillStyle(0x596070).fillRect(52, 20, 24, 12);
    g.fillStyle(0x0d3d22).fillTriangle(64, 52, 76, 72, 52, 72).fillCircle(64, 76, 12);
  });
  // bedrock: dark stripes and bolts on the rock, so it reads as "can't drill this"
  make(scene, 'bedrock', 128, 128, (g) => {
    g.fillStyle(0x000000, 0.35);
    for (let i = -128; i < 128; i += 32) g.fillTriangle(i, 128, i + 16, 128, i + 144, 0).fillTriangle(i, 128, i + 128, 0, i + 144, 0);
    g.lineStyle(6, 0x0a0c14, 0.8).strokeRect(3, 3, 122, 122);
    g.fillStyle(0x8a90a6);
    for (const [x, y] of [[16, 16], [112, 16], [16, 112], [112, 112]]) g.fillCircle(x, y, 6);
  });
  make(scene, 'fuelcell', 128, 128, (g) => {
    g.fillStyle(0x1a2a20, 0.85).fillRoundedRect(32, 22, 64, 86, 12);
    g.fillStyle(0x38e07b).fillRoundedRect(38, 40, 52, 62, 8);
    g.fillStyle(0x9affc0).fillRect(44, 46, 10, 50);
    g.fillStyle(0x596070).fillRect(52, 14, 24, 12);
  });

  // ---- UI bits
  make(scene, 'gem-ui', 40, 40, (g) => {
    g.fillStyle(0x3ad7ff).fillTriangle(20, 38, 2, 14, 38, 14);
    g.fillStyle(0x8ff0ff).fillTriangle(2, 14, 10, 4, 20, 14).fillTriangle(20, 14, 30, 4, 38, 14);
    g.fillStyle(0xc8fbff).fillTriangle(10, 4, 30, 4, 20, 14);
    g.fillStyle(0x1aa0d0).fillTriangle(20, 38, 20, 14, 38, 14);
  });
  // fuel: a green droplet (the gauge) and an amber fuel can (the upgrade). No red ✕, which read as "error".
  make(scene, 'fuel-ui', 36, 40, (g) => {
    g.fillStyle(0x1f9e55).fillCircle(18, 27, 12).fillTriangle(18, 1, 6.6, 22, 29.4, 22);
    g.fillStyle(0x38e07b).fillCircle(17, 25, 10).fillTriangle(17, 3, 7.5, 21, 26.5, 21);
    g.fillStyle(0xffffff, 0.75).fillCircle(12, 26, 3);
  });
  makeIcons(scene);
  // daily supply crate: planks, metal bands, corner rivets and a gem emblem
  make(scene, 'crate', 120, 104, (g) => {
    g.fillStyle(0x6b3f1d).fillRoundedRect(0, 8, 120, 96, 10);
    g.fillStyle(0xa8642c).fillRoundedRect(6, 14, 108, 84, 8);
    g.fillStyle(0x8a5124);
    for (let i = 0; i < 4; i++) g.fillRect(6, 28 + i * 20, 108, 3);
    g.fillStyle(0x5b6474).fillRect(0, 22, 120, 12).fillRect(0, 78, 120, 12);
    g.fillStyle(0x9aa3b4).fillRect(0, 22, 120, 4).fillRect(0, 78, 120, 4);
    g.fillStyle(0x7a4a22).fillRoundedRect(-2, 0, 124, 22, 8); // lid
    g.fillStyle(0xb9773a).fillRoundedRect(2, 2, 116, 14, 6);
    g.fillStyle(0xd7dde8);
    for (const [x, y] of [[8, 28], [112, 28], [8, 84], [112, 84]]) g.fillCircle(x, y, 3);
    g.fillStyle(0x0d1424).fillCircle(60, 56, 21);
    g.fillStyle(0x6ff2ff).fillTriangle(60, 40, 76, 54, 44, 54).fillTriangle(44, 54, 76, 54, 60, 74);
    g.fillStyle(0xd4fbff).fillTriangle(60, 42, 68, 52, 52, 52);
  });
  // speaker on / off (drawn, so it can't be mistaken for a "back" arrow)
  const speaker = (g) => {
    g.fillStyle(0xffffff).fillRect(8, 22, 12, 20);
    g.fillTriangle(18, 22, 34, 8, 34, 56).fillTriangle(18, 42, 34, 56, 18, 22);
  };
  make(scene, 'ic-sound-on', 64, 64, (g) => {
    speaker(g);
    g.lineStyle(5, 0xffffff);
    g.beginPath().arc(36, 32, 10, -0.9, 0.9).strokePath();
    g.beginPath().arc(36, 32, 20, -0.9, 0.9).strokePath();
  });
  make(scene, 'ic-close', 64, 64, (g) => g.lineStyle(9, 0xffffff).lineBetween(16, 16, 48, 48).lineBetween(48, 16, 16, 48));
  make(scene, 'ic-sound-off', 64, 64, (g) => {
    speaker(g);
    g.lineStyle(6, 0xff5a5a).lineBetween(42, 22, 60, 42).lineBetween(60, 22, 42, 42);
  });
}

// Upgrade icon badges: one colour per kind of upgrade; the glyph is drawn as a white
// silhouette on top, so Kenney sprites and drawn icons share one style and size.
export const ICON_BADGE = {
  drill: 0xff8c42, lucky: 0xff8c42, blast: 0xe8453c,
  fuel: 0x2fbf6a, reserve: 0x2fbf6a, coolant: 0x26b5a8,
  polish: 0x2ea8e8, magnet: 0x2ea8e8, sense: 0x2ea8e8,
  engine: 0x5b7cfa, elevator: 0x5b7cfa, hull: 0x5b7cfa,
  drones: 0x9a62f5, storage: 0x9a62f5, dspeed: 0x9a62f5,
};

// Upgrade icons (64x64). Some reuse Kenney Voxel items directly (see ICON_SPRITE).
export const ICON_SPRITE = { drill: 'pick_iron', polish: 'ore_diamond', engine: 'minecart' };

function makeIcons(scene) {
  make(scene, 'ic-fuel', 64, 64, (g) => {
    // jerrycan: handle, spout, body, and a droplet emblem
    g.lineStyle(5, 0x8a5a0a).strokeRoundedRect(14, 4, 20, 14, 5);
    g.fillStyle(0x8a93a6).fillRect(40, 4, 10, 12);
    g.fillStyle(0xc9820f).fillRoundedRect(10, 14, 44, 46, 8);
    g.fillStyle(0xf2a516).fillRoundedRect(10, 14, 44, 34, 8);
    g.fillStyle(0xffc83d, 0.6).fillRect(16, 18, 32, 4);
    g.fillStyle(0x1f9e55).fillCircle(32, 44, 9).fillTriangle(32, 26, 23.5, 40, 40.5, 40);
    g.fillStyle(0x38e07b).fillCircle(31, 43, 7).fillTriangle(31, 28, 24.5, 39, 37.5, 39);
  });
  make(scene, 'ic-magnet', 64, 64, (g) => {
    g.lineStyle(14, 0xe8453c).beginPath().arc(32, 30, 18, Math.PI, 0, false).strokePath();
    g.fillStyle(0xe8453c).fillRect(7, 28, 14, 16).fillRect(43, 28, 14, 16);
    g.fillStyle(0xd7dde8).fillRect(7, 44, 14, 12).fillRect(43, 44, 14, 12);
  });
  make(scene, 'ic-drones', 64, 64, (g) => {
    g.fillStyle(0x596070).fillRect(6, 20, 52, 4);
    g.fillStyle(0xd7dde8).fillEllipse(12, 18, 20, 6).fillEllipse(52, 18, 20, 6);
    g.fillStyle(0x2fd0a0).fillRoundedRect(16, 24, 32, 24, 10);
    g.fillStyle(0x23314a).fillCircle(32, 36, 7);
    g.fillStyle(0xffffff).fillCircle(30, 34, 2.5);
  });
  make(scene, 'ic-elevator', 64, 64, (g) => {
    g.fillStyle(0x596070).fillRoundedRect(12, 4, 40, 56, 6);
    g.fillStyle(0x23314a).fillRect(18, 10, 28, 44);
    g.fillStyle(0xffc83d).fillTriangle(32, 50, 20, 32, 44, 32).fillRect(27, 14, 10, 20);
  });
  make(scene, 'ic-storage', 64, 64, (g) => {
    g.fillStyle(0xb07a3c).fillRect(8, 14, 48, 42);
    g.fillStyle(0x8a5a28).fillRect(8, 14, 48, 8).fillRect(8, 48, 48, 8);
    g.lineStyle(5, 0x8a5a28).lineBetween(12, 24, 52, 46);
    g.fillStyle(0x3ad7ff).fillTriangle(32, 12, 24, 4, 40, 4);
  });
  make(scene, 'ic-lucky', 64, 64, (g) => {
    g.fillStyle(0xffd23f);
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 12 : 28;
      pts.push({ x: 32 + Math.cos(a) * rr, y: 34 + Math.sin(a) * rr });
    }
    g.fillPoints(pts, true);
    g.fillStyle(0xfff3b0).fillCircle(28, 28, 4);
  });
  make(scene, 'ic-hull', 64, 64, (g) => {
    g.fillStyle(0x8a93a6).fillPoints([{ x: 32, y: 4 }, { x: 56, y: 14 }, { x: 52, y: 40 }, { x: 32, y: 60 }, { x: 12, y: 40 }, { x: 8, y: 14 }], true);
    g.fillStyle(0xb9c2d3).fillPoints([{ x: 32, y: 4 }, { x: 56, y: 14 }, { x: 52, y: 40 }, { x: 32, y: 60 }], true);
    g.fillStyle(0x596070).fillCircle(22, 22, 3).fillCircle(42, 22, 3).fillCircle(32, 44, 3);
  });
  make(scene, 'ic-sense', 64, 64, (g) => {
    g.fillStyle(0x0f3a2e).fillCircle(32, 32, 28);
    g.lineStyle(3, 0x38e07b, 0.7).strokeCircle(32, 32, 18).strokeCircle(32, 32, 9);
    g.fillStyle(0x38e07b, 0.6).slice(32, 32, 28, -Math.PI / 2, -Math.PI / 6, false).fillPath();
    g.fillStyle(0xffd23f).fillCircle(44, 22, 4);
  });
  make(scene, 'ic-coolant', 64, 64, (g) => {
    g.lineStyle(6, 0x7fe0ff);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      g.lineBetween(32 - Math.cos(a) * 26, 32 - Math.sin(a) * 26, 32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26);
    }
    g.fillStyle(0xe6f8ff).fillCircle(32, 32, 7);
  });
  make(scene, 'ic-blast', 64, 64, (g) => {
    g.fillStyle(0x2b2f3a).fillCircle(30, 38, 20);
    g.fillStyle(0x596070).fillCircle(24, 32, 6);
    g.fillStyle(0x8a93a6).fillRect(36, 12, 8, 10);
    g.lineStyle(4, 0xb07a3c).lineBetween(40, 12, 48, 6);
    g.fillStyle(0xffd23f).fillCircle(50, 5, 5);
  });
  make(scene, 'ic-dspeed', 64, 64, (g) => {
    g.fillStyle(0xffd23f).fillPoints([{ x: 38, y: 2 }, { x: 14, y: 36 }, { x: 30, y: 36 }, { x: 24, y: 62 }, { x: 50, y: 26 }, { x: 34, y: 26 }], true);
  });
  make(scene, 'ic-reserve', 64, 64, (g) => {
    g.fillStyle(0x38e07b).fillRoundedRect(16, 12, 32, 48, 8);
    g.fillStyle(0x23a85a).fillRect(16, 42, 32, 18);
    g.fillStyle(0x596070).fillRect(24, 4, 16, 10);
    g.fillStyle(0xffffff).fillRect(29, 24, 6, 20).fillRect(22, 31, 20, 6);
  });
}

export const iconKey = (id) => ICON_SPRITE[id] || `ic-${id}`;

// Soft radial textures from a canvas gradient (vignette, headlamp light).
export function makeGradients(scene) {
  if (!scene.textures.exists('vignette')) {
    const W = 640;
    const H = 360;
    const t = scene.textures.createCanvas('vignette', W, H);
    const ctx = t.getContext();
    const g = ctx.createRadialGradient(W / 2, H * 0.42, H * 0.25, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    t.refresh();
  }
  if (!scene.textures.exists('light')) {
    const S = 256;
    const t = scene.textures.createCanvas('light', S, S);
    const ctx = t.getContext();
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    t.refresh();
  }
}
