import Phaser from 'phaser';
import cg from '@cg';
import { TILE, COLS, SHAFT_X, SURFACE_Y, C, tapSize, view, isTouch } from '../config.js';

const WORLD_W = SHAFT_X * 2 + COLS * TILE; // 1280: the world is as wide as the desktop screen
const SIDE_TILES = 8; // wall tiles drawn beside the shaft (enough for a 2.4:1 screen)
import { CFG, ZONES, UPGRADES, RARE_MULT, CORE_DEPTH, MILESTONES, fx, zoneAt, zoneIndex, isSealRow, blockHp, oreValue, milestoneGems, bedrockAt } from '../data/balance.js';
import { depthGauge, nextMilestone, milestoneReward } from '../gauge.js';
import { getSave, writeSave, addGems } from '../save.js';
import { fmt } from '../format.js';
import { play, drillLoop, stopAll } from '../sfx.js';
import { text, plate, iconButton, button, toast, toastBusy, fit } from '../ui.js';
import { playMusic } from '../music.js';

const S_TILE = TILE / 128; // Kenney tiles are 128 px
const DIRS = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] };
const ANGLE = { down: 0, left: 90, right: -90, up: 180 };
const FALL_TIME = 0.07;
const START_COL = Math.floor(COLS / 2);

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

const lerpColor = (a, b, t) => {
  const ca = Phaser.Display.Color.IntegerToColor(a);
  const cb = Phaser.Display.Color.IntegerToColor(b);
  return Phaser.Display.Color.GetColor(ca.red + (cb.red - ca.red) * t, ca.green + (cb.green - ca.green) * t, ca.blue + (cb.blue - ca.blue) * t);
};

// Mine: one fuel-limited run. The only scene where the player is in control,
// so it owns cg.gameplayStart/Stop. Time steps are fixed (1/120 s) so it plays
// the same at any refresh rate.
export class MineScene extends Phaser.Scene {
  constructor() {
    super('Mine');
  }

  create() {
    playMusic('music-dig');
    this.S = getSave();
    this.L = this.S.upgrades;
    this.firstRun = this.S.stats.runs === 0;
    this.seed = (this.S.seed ^ Math.imul(this.S.stats.runs + 1, 0x9e3779b1)) >>> 0;
    this.rows = new Map();
    this.broken = new Set(); // cells dug out this run (r * COLS + c): rows rebuilt from the seed keep them open
    this.sealHit = new Set(); // seal rows already broken through (the effect plays once per row)
    this.gems = [];
    this.liquids = [];
    this.runGems = 0; // everything earned this run, as "This run" shows it (ore, milestones, depth, rubble)
    this.liveDepth = 0; // the depth bonus part of runGems (its own results row)
    this.liveRubble = 0; // the rubble part of runGems (its own results row)
    this.haul = new Map(); // where the gems came from: label -> { n, gems } (results breakdown)
    this._barNext = undefined; // the next-milestone bar starts from this run's start
    this.blocksBroken = 0;
    this.overdrives = 0;
    this.time0 = 0;
    this.clock = 0;
    this.motorTime = 0;
    this.over = false;
    this.hitstop = 0;
    this.frozen = 0;
    this.momentum = 0;
    this.lastBreak = -9;
    this.idleSinceBreak = 9;
    this.decay = 0;
    this.overdrive = 0;
    this.pulseT = 8;
    this.pulseSoft = 0;
    this.reserveUsed = false;
    this.blasts = fx.blasts(this.L);
    this.tank = fx.fuel(this.L);
    this.fuel = this.tank;
    this.power = fx.power(this.L);
    this.moveTime = fx.moveTime(this.L);
    this.magnetR = fx.magnetRadius(this.L) * TILE;
    this.shake = this.S.settings.shake ?? 1;
    this.flashes = this.S.settings.flashes !== false;
    this.lowFuelWarned = 0;
    // dev-only preview video (src/video.js) starts each shot at a set depth
    const video = import.meta.env.DEV ? this.registry.get('video') : null;
    this.startRow = video?.startRow ?? Math.floor(this.S.bestDepth * fx.liftPct(this.L));
    this.maxDepth = this.startRow;
    this.zoneShown = -1;
    this.tutStep = this.S.tutorial.step;

    this.setupCameras();
    this.buildBackground();
    this.tileLayer = this.add.layer().setDepth(10);
    this.gemLayer = this.add.layer().setDepth(30);
    this.buildFx();
    this.buildPod();
    this.buildHud();
    this.buildOverlay();
    this.buildInput();
    // rotate / resize: rebuild the HUD for the other layout; the run carries on
    const relayout = () => this.relayout();
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));

    // Pod starts just above its start row (on the surface, or at the lift stop).
    this.gx = START_COL;
    this.gy = this.startRow - 1;
    this.mode = 'idle';
    this.dir = 'down';
    this.placePod();
    this.cameras.main.scrollY = this.camTarget();
    this.cameras.main.scrollX = this.camTargetX();
    this.ensureRows();

    if (this.startRow > 0) {
      this.pod.y -= 200;
      this.tweens.add({ targets: this.pod, y: this.podY(), duration: 450, ease: 'Bounce.out' });
      if (!video) toast(this, `Express Lift: ${this.startRow} m`, { y: this.toastY(), gap: 36, color: C.cyan });
    } else {
      this.pod.y -= 120;
      this.tweens.add({ targets: this.pod, y: this.podY(), duration: 380, ease: 'Bounce.out', onComplete: () => this.kick(3, 120) });
    }
    play('thump');

    // CrazyGames gameplay events
    this.events.on('pause', () => {
      cg.gameplayStop();
      drillLoop(false);
    });
    // not after Pause → Recall: the queued resume arrives after endRun's gameplayStop
    this.events.on('resume', () => !this.over && cg.gameplayStart());
    this.events.once('shutdown', () => {
      this.events.off('pause');
      this.events.off('resume');
      stopAll();
      cg.gameplayStop();
    });
    cg.setContext({ bestDepth: this.S.bestDepth });
    cg.gameplayStart();
    if (cg.env !== 'crazygames') {
      window.cgDebug = { ...window.cgDebug, mine: this, endRun: () => this.endRun('debug'), fuel: (f) => (this.fuel = f) };
    }
  }

  // ------------------------------------------------------------------ layout helpers
  cellX(c) {
    return SHAFT_X + c * TILE + TILE / 2;
  }
  cellY(r) {
    return SURFACE_Y + r * TILE + TILE / 2;
  }
  podY() {
    return this.cellY(this.gy);
  }
  get W() {
    return this.scale.width;
  }
  get H() {
    return this.scale.height;
  }
  get portrait() {
    return this.H > this.W;
  }
  // Two cameras: the world camera (main) zooms, the HUD camera (on top) never does.
  // Every new object goes to the world; hudify() moves an object to the HUD camera.
  setupCameras() {
    this.hudCam = this.cameras.add(0, 0, this.W, this.H);
    this.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, (go) => !go._hud && this.hudCam.ignore(go));
    this.events.once('shutdown', () => this.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE));
    this.layoutCamera();
  }

  /** Draw `o` (and its children) in the HUD camera only, fixed to the screen. */
  hudify(o) {
    const main = this.cameras.main.id;
    const hud = this.hudCam.id;
    const walk = (x) => {
      x._hud = true;
      x.cameraFilter = (x.cameraFilter & ~hud) | main;
      x.setScrollFactor?.(0);
      x.list?.forEach(walk);
    };
    walk(o);
    return o;
  }

  // Landscape: a HUD column each side, and the world zoomed to use the space between them
  // (desktop: tiles up to 1.4x, so no dead rock; short phone screens: zoomed out to show
  // ~10 rows of ground). Portrait: no columns, zoom 1.
  layoutCamera() {
    const field = COLS * TILE;
    if (this.portrait) {
      this.hudCol = 0;
      this.zoom = 1;
    } else if (this.H < 640) {
      // phones sideways: columns scale with the width (Round-2 fix 10: they took ~40% of a
      // small phone); narrow columns use shorter labels
      this.hudCol = Phaser.Math.Clamp(Math.round(this.W * 0.17), 150, 180);
      this.zoom = Phaser.Math.Clamp(this.H / (TILE * 10), 0.72, 1);
    } else {
      this.hudCol = 196;
      // fit the whole field between the HUD columns: bigger tiles on desktop, smaller on
      // tablets (still ~45 CSS px there), so nothing hides under the HUD
      this.zoom = Phaser.Math.Clamp((this.W - 2 * this.hudCol - 16) / field, view.css >= 1 ? 0.66 : 0.8, 1.4);
    }
    this.cameras.main.setZoom(this.zoom);
    this.hudCam.setSize(this.W, this.H);
  }

  // scroll so that world point (wx, wy) shows at screen point (sx, sy) at the current zoom
  scrollForX(wx, sx) {
    return wx - this.W / 2 - (sx - this.W / 2) / this.zoom;
  }
  scrollForY(wy, sy) {
    return wy - this.H / 2 - (sy - this.H / 2) / this.zoom;
  }

  camTarget() {
    // Keep the pod (and the rig above it at the start) clear of the HUD: in portrait it sits
    // a third of the way down the space between the top bar and the thumb buttons; on short
    // landscape screens it rides higher so more ground shows below it.
    const y = this.portrait ? this.hudTop + 0.3 * (this.H - this.hudTop - 140) : this.H * (this.H < 640 ? 0.27 : 0.32);
    return Math.max(this.scrollForY(-360, 0), this.scrollForY(this.pod.y, y));
  }
  camTargetX() {
    // The play area is the screen minus the landscape HUD columns. If the 13-column field
    // fits, it is centred in it; if not (phones, tablets), the camera follows the pod
    // sideways and stops where the field's edge meets the HUD.
    const winL = this.hudCol;
    const winR = this.W - winL;
    const pad = this.portrait ? 24 : 0;
    const lo = this.scrollForX(SHAFT_X - pad, winL);
    const hi = this.scrollForX(SHAFT_X + COLS * TILE + pad, winR);
    if (lo >= hi) return (lo + hi) / 2;
    return Phaser.Math.Clamp(this.scrollForX(this.pod.x, (winL + winR) / 2), lo, hi);
  }
  /** World y range on screen (top, bottom). */
  viewY() {
    const cam = this.cameras.main;
    const half = this.H / 2 / this.zoom;
    return [cam.scrollY + this.H / 2 - half, cam.scrollY + this.H / 2 + half];
  }

  relayout() {
    for (const o of this.hudObjs) o.destroy();
    this.layoutCamera();
    this.buildHud();
    this.vignette.setPosition(this.W / 2, this.H / 2).setDisplaySize(this.W, this.H);
    this.colorDepth = -1;
    this.updateBackground();
    const cam = this.cameras.main;
    cam.scrollX = this.camTargetX();
    cam.scrollY = this.camTarget();
    this.ensureRows();
    // show the run's final state if it is over (Results / winch)
    if (this.over && this.finalDepth != null) fit(this.depthText.setText(`${this.finalDepth} m`), this.hudTextW);
  }
  depthOf(r) {
    return r + 1;
  }
  get(c, r) {
    if (c < 0 || c >= COLS) return 'wall';
    if (r < this.startRow) return null; // open shaft / sky above the start
    const row = this.rows.get(r);
    return row ? row[c] : null;
  }
  solid(c, r) {
    const v = this.get(c, r);
    return v === 'wall' || (v && !v.liquid);
  }

  // ------------------------------------------------------------------ world generation
  ensureRows() {
    const [vTop, vBot] = this.viewY();
    const top = Math.floor((vTop - SURFACE_Y) / TILE) - 3;
    const bottom = Math.ceil((vBot - SURFACE_Y) / TILE) + 3;
    for (let r = Math.max(this.startRow, top); r <= bottom; r++) if (!this.rows.has(r)) this.genRow(r);
    for (const [r, row] of this.rows) {
      if (r < top - 6 || r > bottom + 30) {
        for (const c of row) this.destroyCell(c);
        this.rows.delete(r);
      }
    }
    // side walls (decor) follow the camera in whole tiles
    const wallTop = Math.floor(vTop / TILE) * TILE;
    this.wallsL.y = wallTop;
    this.wallsR.y = wallTop;
    for (const im of this.wallImgs) im.setVisible(wallTop + im.y >= SURFACE_Y + TILE);
  }

  genRow(r) {
    const d = this.depthOf(r);
    const z = zoneAt(d);
    const R = rng(this.seed + Math.imul(r + 7, 1013904223));
    const row = new Array(COLS).fill(null);
    const seal = isSealRow(d);
    const oreMult = fx.oreMult(this.L);
    for (let c = 0; c < COLS; c++) {
      let kind;
      if (d === CORE_DEPTH || d === CORE_DEPTH + 1) kind = 'core';
      else if (seal) kind = 'seal';
      else {
        const x = R();
        const pOre = z.ore * oreMult;
        const pRare = z.rare * oreMult;
        if (x < pRare) kind = 'rare';
        else if (x < pRare + pOre) kind = 'ore';
        else if (x < pRare + pOre + 1 / 110) kind = 'fuel';
        else if (z.blocks.hazard && x < pRare + pOre + 1 / 110 + z.hazard) kind = 'hazard';
        else {
          const y = R();
          let acc = 0;
          kind = 'soft';
          for (const [k, p] of Object.entries(z.mix)) {
            acc += p;
            if (y < acc) {
              kind = k;
              break;
            }
          }
        }
      }
      // First run: a soft, friendly start with guaranteed ore and a fuel cell.
      if (this.firstRun && d <= 14 && !seal) {
        if (kind === 'wall' || kind === 'hard') kind = 'soft';
        // ore right under the pod (straight down finds it) and one beside it to steer to
        if ((d === 3 || d === 6 || d === 12) && c === START_COL) kind = 'ore';
        if ((d === 4 && c === START_COL + 1) || (d === 8 && c === START_COL - 1)) kind = 'ore';
        if (d === 9 && c === START_COL) kind = 'fuel';
      }
      // Geodes: a burst of gems. One each in rows 16 and 19 (near the middle, so a first
      // dive meets one), then about 1 in 400 blocks deeper. A hash, not R(), picks them, so
      // the rest of the layout stays the same.
      const hsh = Math.imul((this.seed ^ Math.imul(r + 11, 2654435761) ^ Math.imul(c + 3, 40503)) >>> 0, 2246822519) >>> 0;
      const offPath = (k, salt) => {
        const h = Math.imul(this.seed ^ Math.imul(k + salt, 2246822519), 3266489917) >>> 0;
        return { h, side: h & 1 ? 1 : -1 };
      };
      const g = offPath(r, 7919);
      const gcol = START_COL + g.side * (1 + ((g.h >>> 1) % 2)); // never the straight-down column
      if (!seal && kind !== 'core' && ((d === 16 || d === 19) ? c === gcol : d > 20 && hsh % 400 === 0)) kind = 'geode';
      if (!seal && kind !== 'core' && kind !== 'geode') {
        // Round 2, "steering pays": the straight-down column is a little poorer...
        if (c === START_COL && !this.firstRun && (kind === 'ore' || kind === 'rare') && hsh & 1) kind = 'soft';
        // ...and every few metres there is a 2-ore pocket 1-2 columns off it,
        const pk = offPath(Math.floor(d / CFG.pocketEvery), 17);
        const inPocket = d >= 4 && d % CFG.pocketEvery >= 2 && d % CFG.pocketEvery <= 3;
        if (inPocket && c === START_COL + pk.side * (1 + ((pk.h >>> 1) % 2))) kind = (pk.h >>> 3) % 6 === 0 ? 'rare' : 'ore';
        // and a fuel cell 2-3 columns off it
        const fk = offPath(Math.floor(d / CFG.fuelEvery), 31);
        if (d >= 8 && d % CFG.fuelEvery === 9 && c === START_COL + fk.side * (2 + ((fk.h >>> 1) % 2))) kind = 'fuel';
        // From 45 m, bedrock slabs (can't be drilled) make you steer around them
        const slab = bedrockAt(d, offPath(r, 53).h);
        if (slab && c >= slab.from && c < slab.from + slab.len) kind = 'bedrock';
      }
      row[c] = this.makeCell(kind, c, r, d, z, R); // always made, so the seed's random sequence stays the same
      if (this.broken.has(r * COLS + c)) {
        this.destroyCell(row[c]);
        row[c] = null;
      }
    }
    this.rows.set(r, row);
  }

  makeCell(kind, c, r, d, z, R) {
    const x = this.cellX(c);
    const y = this.cellY(r);
    if (kind === 'hazard' && z.id === 'heart') {
      // Void pocket: passable, drains fuel while inside.
      const img = this.add.image(x, y, 'glow').setDisplaySize(TILE * 1.1, TILE * 1.1).setTint(0x8a2aff).setBlendMode('ADD').setAlpha(0.65);
      this.tileLayer.add(img);
      this.tweens.add({ targets: img, angle: 360, duration: 4000, repeat: -1 });
      return { liquid: 'void', img };
    }
    let def;
    let hpMult = 1;
    let tint = 0xffffff;
    let key;
    if (kind === 'seal') {
      key = z.seal.key;
      tint = z.seal.tint;
      hpMult = 1;
    } else if (kind === 'core') {
      key = 'cotton_green';
      tint = 0xff4fd8;
      hpMult = CFG.sealHpMult;
    } else if (kind === 'fuel') {
      key = 'stone';
      tint = 0x3a4a40;
      hpMult = 1;
    } else if (kind === 'bedrock') {
      key = 'rock';
      tint = 0x34384a;
      hpMult = 1;
    } else if (kind === 'geode') {
      key = 'greystone_ruby';
      tint = 0xff8fe0;
      hpMult = 2.5;
    } else {
      def = z.blocks[kind];
      key = def.key;
      tint = def.tint ?? 0xffffff;
      hpMult = def.hp ?? (kind === 'ore' || kind === 'rare' ? 1.5 : 1.5);
    }
    const cell = { kind, key, hp: 0, maxHp: blockHp(d, hpMult), dmg: 0, d, c, r, zone: z };
    if (def?.crystal) {
      cell.color = Math.floor(R() * z.crystalTints.length);
      tint = z.crystalTints[cell.color];
      cell.crystal = true;
    }
    if (def?.ice) cell.ice = true;
    if (def?.vein) cell.vein = true;
    if (d === 1 && z.id === 'crust' && kind !== 'ore' && kind !== 'rare' && kind !== 'fuel') key = 'dirt_grass';
    cell.hp = cell.maxHp;
    cell.img = this.add.image(x, y, key).setScale(S_TILE).setTint(tint);
    this.tileLayer.add(cell.img);
    if (kind === 'fuel') {
      // a world block with a green glow behind it (not a sticker on top)
      cell.glow = this.add.image(x, y, 'glow').setDisplaySize(TILE * 1.8, TILE * 1.8).setBlendMode('ADD').setTint(0x38e07b).setAlpha(0.55);
      cell.over = this.add.image(x, y, 'fuelblock').setScale(S_TILE);
      this.tileLayer.add([cell.glow, cell.over]);
      this.tweens.add({ targets: cell.glow, alpha: 0.2, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    if (kind === 'rare' || kind === 'ore' || cell.crystal) {
      // a soft glow behind ore so it reads at a glance (steering toward ore is the core skill)
      const a = kind === 'rare' ? 0.45 : kind === 'ore' ? 0.3 : 0.2;
      cell.over = this.add.image(x, y, 'glow').setDisplaySize(TILE * 1.5, TILE * 1.5).setBlendMode('ADD').setAlpha(a);
      cell.over.setTint(kind === 'rare' || kind === 'ore' ? def.gemTint : tint);
      this.tileLayer.add(cell.over);
      if (kind !== 'ore' || R() < 0.5) this.tweens.add({ targets: cell.over, alpha: a * 0.4, duration: 700 + R() * 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    if (kind === 'bedrock') {
      cell.maxHp = cell.hp = Infinity;
      cell.over = this.add.image(x, y, 'bedrock').setScale(S_TILE);
      this.tileLayer.add(cell.over);
    }
    if (kind === 'geode') {
      // a bright pink glow and a ruby on the rock, so it reads as treasure at a glance
      cell.over = this.add.image(x, y, 'glow').setDisplaySize(TILE * 2, TILE * 2).setBlendMode('ADD').setTint(0xff4fd0).setAlpha(0.85);
      this.tileLayer.add(cell.over);
      this.tweens.add({ targets: cell.over, scale: cell.over.scale * 1.15, alpha: 0.45, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      cell.gem = this.add.image(x, y, 'ore_ruby').setTint(0xff9ae8);
      cell.gem.setScale((TILE * 0.62) / Math.max(cell.gem.width, cell.gem.height));
      this.tileLayer.add(cell.gem);
      this.tweens.add({ targets: cell.gem, angle: { from: -8, to: 8 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    if (kind === 'core') {
      cell.over = this.add.image(x, y, 'glow').setDisplaySize(TILE * 1.6, TILE * 1.6).setBlendMode('ADD').setTint(0xff4fd8).setAlpha(0.6);
      this.tileLayer.add(cell.over);
      this.tweens.add({ targets: cell.over, alpha: 0.25, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    if (kind === 'hazard' && z.id === 'cinder') {
      cell.over = this.add.image(x, y, 'glow').setDisplaySize(TILE * 1.6, TILE * 1.6).setBlendMode('ADD').setTint(0xff5a1f).setAlpha(0.5);
      this.tileLayer.add(cell.over);
    }
    return cell;
  }

  destroyCell(cell) {
    if (!cell || cell === 'wall') return;
    cell.img?.destroy();
    cell.over?.destroy();
    cell.gem?.destroy();
    cell.glow?.destroy();
    cell.crack?.destroy();
  }

  // ------------------------------------------------------------------ scene building
  buildBackground() {
    const cam = this.cameras.main;
    cam.setBackgroundColor(0x6fc3ff);
    this.bg = this.add.graphics().setScrollFactor(0).setDepth(0);
    // Sky, clouds and the drill rig above the surface (world space).
    this.sky = this.add.graphics().setDepth(1);
    this.sky.fillGradientStyle(0x4fa8ff, 0x4fa8ff, 0xaee3ff, 0xaee3ff, 1).fillRect(-1000, -400, WORLD_W + 2000, SURFACE_Y + 400);
    for (let i = -1; i < 6; i++) {
      const cl = this.add.image(120 + i * 270, 60 + (i % 2) * 70, 'clouds').setDepth(2).setAlpha(0.9).setScale(1.2 + (i % 3) * 0.3);
      this.tweens.add({ targets: cl, x: cl.x + 40, duration: 6000 + i * 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    this.add.image(1130, 70, 'sun').setDepth(2).setScale(0.9);
    // rig: two beams and a winch over the shaft
    const rig = this.add.graphics().setDepth(3);
    const cx = this.cellX(START_COL);
    rig.fillStyle(0x596070).fillRect(cx - 90, SURFACE_Y - 170, 14, 170).fillRect(cx + 76, SURFACE_Y - 170, 14, 170);
    rig.fillStyle(0x3a3f4b).fillRect(cx - 100, SURFACE_Y - 184, 200, 18);
    rig.fillStyle(0xffc83d);
    for (let i = 0; i < 8; i++) rig.fillTriangle(cx - 96 + i * 25, SURFACE_Y - 166, cx - 84 + i * 25, SURFACE_Y - 184, cx - 76 + i * 25, SURFACE_Y - 184);
    rig.fillStyle(0x8a93a6).fillCircle(cx, SURFACE_Y - 168, 18);
    rig.fillStyle(0x3a3f4b).fillCircle(cx, SURFACE_Y - 168, 7);
    this.winchY = SURFACE_Y - 168;
    // grass edge on the side walls at the surface
    for (const side of [0, 1]) {
      for (let i = 0; i < SIDE_TILES; i++) {
        const x = side ? SHAFT_X + COLS * TILE + i * TILE + TILE / 2 : SHAFT_X - (i + 0.5) * TILE;
        this.add.image(x, SURFACE_Y + TILE / 2, 'dirt_grass').setScale(S_TILE).setDepth(9);
      }
    }
    // side walls: a strip of tiles on each side that is re-tinted per zone
    this.wallsL = this.add.container(0, 0).setDepth(8);
    this.wallsR = this.add.container(0, 0).setDepth(8);
    this.wallImgs = [];
    const rowsVisible = Math.ceil(1600 / TILE) + 2; // tall enough for portrait
    for (let r = 0; r < rowsVisible; r++) {
      for (let i = 0; i < SIDE_TILES; i++) {
        const l = this.add.image(SHAFT_X - (i + 0.5) * TILE, r * TILE + TILE / 2, 'rock').setScale(S_TILE);
        const rr = this.add.image(SHAFT_X + COLS * TILE + (i + 0.5) * TILE, r * TILE + TILE / 2, 'rock').setScale(S_TILE);
        this.wallsL.add(l);
        this.wallsR.add(rr);
        this.wallImgs.push(l, rr);
      }
    }
    // a shadow strip on the shaft edges
    // (world x, screen y: they scroll sideways with the portrait camera)
    this.edges = this.add.graphics().setScrollFactor(1, 0).setDepth(9);
    this.edges.fillStyle(0x000000, 0.35).fillRect(SHAFT_X - 10, -600, 10, 2400).fillRect(SHAFT_X + COLS * TILE, -600, 10, 2400);
    this.edges.fillStyle(0x000000, 0.25).fillRect(-1000, -600, SHAFT_X - 10 + 1000, 2400).fillRect(SHAFT_X + COLS * TILE + 10, -600, WORLD_W + 1000, 2400);
    // darkness and the pod's headlamp
    this.vignette = this.hudify(this.add.image(this.W / 2, this.H / 2, 'vignette').setDisplaySize(this.W, this.H).setDepth(40).setAlpha(0));
    this.cable = this.add.graphics().setDepth(19);
    this.colorDepth = -1;
  }

  buildFx() {
    const self = this;
    this.nextTint = 0xffffff;
    const tintOp = { onEmit: () => self.nextTint };
    this.fxChunks = this.add.particles(0, 0, 'chunk', {
      emitting: false, speed: { min: 90, max: 280 }, angle: { min: 200, max: 340 }, gravityY: 1100,
      lifespan: { min: 450, max: 800 }, scale: { start: 0.9, end: 0.3 }, rotate: { min: 0, max: 360 }, tint: tintOp,
    }).setDepth(35);
    this.fxDust = this.add.particles(0, 0, 'smoke_03', {
      emitting: false, speed: { min: 10, max: 60 }, lifespan: 600, scale: { start: 0.18, end: 0.45 }, alpha: { start: 0.45, end: 0 }, rotate: { min: 0, max: 360 }, tint: tintOp,
    }).setDepth(34);
    this.fxSparks = this.add.particles(0, 0, 'spark_05', {
      emitting: false, speed: { min: 180, max: 460 }, lifespan: { min: 180, max: 380 }, scale: { start: 0.22, end: 0 },
      blendMode: 'ADD', tint: [0xffe066, 0xffa23f, 0xffffff], rotate: { min: 0, max: 360 },
    }).setDepth(36);
    this.fxShards = this.add.particles(0, 0, 'shard', {
      emitting: false, speed: { min: 120, max: 380 }, angle: { min: 0, max: 360 }, gravityY: 700, lifespan: { min: 500, max: 900 },
      scale: { start: 1.1, end: 0.4 }, rotate: { min: 0, max: 360 }, blendMode: 'ADD', tint: tintOp,
    }).setDepth(36);
    this.fxGlow = this.add.particles(0, 0, 'flare_01', {
      emitting: false, speed: 0, lifespan: 320, scale: { start: 0.3, end: 1.5 }, alpha: { start: 0.8, end: 0 }, blendMode: 'ADD', tint: tintOp,
    }).setDepth(37);
    this.fxBubbles = this.add.particles(0, 0, 'dot', {
      emitting: false, speedY: { min: -160, max: -60 }, speedX: { min: -40, max: 40 }, lifespan: 700, scale: { start: 0.8, end: 0.2 },
      alpha: { start: 0.9, end: 0 }, tint: 0x38e07b, blendMode: 'ADD',
    }).setDepth(37);
    this.fxRing = this.add.particles(0, 0, 'circle_05', {
      emitting: false, speed: 0, lifespan: 500, scale: { start: 0.2, end: 2.2 }, alpha: { start: 0.8, end: 0 }, blendMode: 'ADD', tint: tintOp,
    }).setDepth(37);
    this.fxSmoke = this.add.particles(0, 0, 'smoke_03', {
      emitting: false, speed: { min: 20, max: 70 }, angle: { min: 240, max: 300 }, lifespan: 900, scale: { start: 0.25, end: 0.7 },
      alpha: { start: 0.5, end: 0 }, tint: 0x555a66,
    }).setDepth(33);
    this.fxStars = this.add.particles(0, 0, 'star_06', {
      emitting: false, speed: { min: 120, max: 300 }, lifespan: 600, scale: { start: 0.25, end: 0 }, rotate: { min: 0, max: 360 }, blendMode: 'ADD', tint: 0xffe066,
    }).setDepth(37);
    // ambient zone particles (screen space)
    this.fxAmbient = this.add.particles(0, 0, 'px', {
      x: { min: 0, max: 1800 }, y: { min: 0, max: 1600 }, lifespan: 4000, speedY: { min: -20, max: 20 }, speedX: { min: -15, max: 15 },
      scale: { start: 1, end: 0.3 }, alpha: { start: 0, end: 0.8, ease: 'Sine.inOut' }, frequency: 120, blendMode: 'ADD', tint: tintOp,
    }).setDepth(38);
    this.hudify(this.fxAmbient);
    this.fxAmbient.stop();
  }

  buildPod() {
    this.podGlow = this.add.image(0, 0, 'glow').setBlendMode('ADD').setAlpha(0).setDepth(19).setScale(1.6);
    this.lamp = this.add.image(0, 0, 'light').setBlendMode('ADD').setAlpha(0).setDepth(39).setScale(2.4);
    this.drillImg = this.add.image(0, 26, 'drill0');
    this.podImg = this.add.image(0, -4, 'pod').setScale(0.92);
    this.pod = this.add.container(0, 0, [this.drillImg, this.podImg]).setDepth(20);
    this.drones = [];
    for (let i = 0; i < Math.min(this.L.drones, 6); i++) {
      const d = this.add.image(0, 0, 'ufo').setDepth(21).setScale(0.36);
      d.phase = (i / Math.max(1, Math.min(this.L.drones, 6))) * Math.PI * 2;
      this.drones.push(d);
    }
  }

  placePod() {
    this.pod.x = this.cellX(this.gx);
    this.pod.y = this.podY();
  }

  buildHud() {
    this.hudObjs = [];
    const hud = (o) => {
      // The children too: Phaser hit-tests a container's child with the child's own scroll
      // factor, so without this the HUD buttons stop taking taps once the camera scrolls.
      this.hudify(o);
      o.setDepth(100);
      this.hudObjs.push(o);
      return o;
    };
    if (this.portrait) this.buildHudPortrait(hud);
    else this.buildHudLandscape(hud);
    this.blastBtn.setVisible(this.L.blast > 0).setEnabled(this.blasts > 0);
    this._hudDepth = this._hudGems = undefined;
    this.updateHud(true);
  }

  // Landscape: a HUD column on each side of the play area (see camTargetX). Fits any height
  // from 480 (phones) to 720; buttons are at least a fingertip (tapSize) tall.
  // Left: depth, momentum, Blast, Recall. Right: gems this run, fuel, the depth gauge, Pause.
  buildHudLandscape(hud) {
    const W = this.W;
    const H = this.H;
    const pw = this.hudCol - 20;
    const lx = this.hudCol / 2;
    const rx = W - this.hudCol / 2;
    const bh = Math.max(tapSize(), Math.ceil(56 / view.css)); // ~56 CSS px: a normal button on tablets
    this.hudTop = 0;
    this.hudTextW = pw - 16;
    this.gemTextW = pw - 70;
    this.hudNarrow = pw < 160;
    // left: depth
    hud(plate(this, lx, 92, pw, 160, { alpha: 0.85 }));
    hud(text(this, lx, 34, 'DEPTH', 17, C.dim));
    this.depthText = hud(text(this, lx, 72, '0 m', 44, C.text));
    this.bestText = hud(text(this, lx, 108, `Best ${this.S.bestDepth} m`, 18, C.gold));
    this.nextText = hud(text(this, lx, 133, '', 17, C.cyan));
    this.buildNextBar(hud, lx, 155, pw - 28);
    // momentum (left, below)
    hud(plate(this, lx, 207, pw, 70, { alpha: 0.85 }));
    this.momLabel = hud(text(this, lx, 188, 'MOMENTUM', 17, C.dim));
    this.pips = [];
    const n = CFG.momentumPips;
    const span = pw - 34;
    for (let i = 0; i < n; i++) this.pips.push(hud(this.add.rectangle(lx - span / 2 + i * (span / (n - 1)), 220, 11, 20, 0xffc83d).setAlpha(0.18)));
    this.odText = hud(fit(text(this, lx, 220, 'OVERDRIVE!', 26, '#ff9f1c'), pw - 12)).setVisible(false);
    // left, bottom: Recall, and Blast above it
    const by = H - 12 - bh / 2;
    const recallLabel = cg.deviceType() === 'desktop' && !isTouch() ? 'Recall (R)' : 'Recall'; // no key hint on touch screens
    const btnW = Math.min(pw, Math.ceil(180 / view.css)); // no wider than ~180 CSS px
    this.recallBtn = hud(button(this, lx, by, recallLabel, () => this.endRun('recall'), { width: btnW, height: bh, size: 24, color: 0x2a3b5c, textColor: '#e8f0ff' }));
    this.blastBtn = hud(button(this, lx, by - bh - 10, `Blast ×${this.blasts}`, () => this.blast(), { width: btnW, height: bh, size: 24, color: 0xe8453c, textColor: '#ffffff' }));
    // right: gems this run
    hud(plate(this, rx, 52, pw, 80, { alpha: 0.85 }));
    hud(text(this, rx, 28, 'THIS RUN', 17, C.dim));
    this.gemIcon = hud(this.add.image(rx - pw / 2 + 30, 60, 'gem-ui').setScale(0.8));
    this.gemText = hud(text(this, rx + 14, 60, '0', 32, C.cyan));
    // right: fuel, a horizontal gauge
    hud(plate(this, rx, 135, pw, 66, { alpha: 0.85 }));
    hud(this.add.image(rx - pw / 2 + 26, 118, 'fuel-ui').setScale(0.6));
    hud(text(this, rx + 8, 118, 'FUEL', 18, C.dim));
    const fbw = pw - 30;
    this.fuelBarBg = hud(this.add.rectangle(rx, 148, fbw, 22, 0x1b2a46).setStrokeStyle(3, 0x3b5b8a));
    this.fuelBar = hud(this.add.rectangle(rx - fbw / 2 + 3, 148, fbw - 6, 15, 0x38e07b).setOrigin(0, 0.5));
    this.fuelHorizontal = true;
    // right: the depth gauge (the road to the core), then Pause at the bottom
    const ps = Math.max(56, tapSize());
    const gTop = 176;
    const gBot = H - 12 - ps - 10;
    hud(plate(this, rx, (gTop + gBot) / 2, pw, gBot - gTop, { alpha: 0.85 }));
    this.gauge = depthGauge(this, { x: rx - pw / 2 + (this.hudNarrow ? 20 : 28), y: gTop + 18, len: gBot - gTop - 50, vertical: true, best: this.S.bestDepth, thick: 14, narrow: this.hudNarrow, add: hud });
    this.pauseBtn = hud(iconButton(this, rx, H - 12 - ps / 2, 'ui-pause', () => this.pauseGame(), ps));
  }

  // Portrait: a compact bar on top (depth | gems this run + momentum | fuel), the depth gauge
  // under it, big thumb buttons at the bottom. Works from 480 to 720 wide.
  buildHudPortrait(hud) {
    this.hudNarrow = false;
    const W = this.W;
    const H = this.H;
    const m = 12;
    const pw = Math.min(224, Math.floor((W - 4 * m) / 3));
    const lx = m + pw / 2;
    const cx = W / 2;
    const rx = W - m - pw / 2;
    this.hudTextW = pw - 16;
    this.gemTextW = pw - 70;
    // depth (left)
    hud(plate(this, lx, 80, pw, 140, { alpha: 0.88 }));
    hud(text(this, lx, 26, 'DEPTH', 17, C.dim));
    this.depthText = hud(text(this, lx, 61, '0 m', 40, C.text));
    this.bestText = hud(text(this, lx, 96, `Best ${this.S.bestDepth} m`, 17, C.gold));
    this.nextText = hud(text(this, lx, 118, '', 17, C.cyan));
    this.buildNextBar(hud, lx, 138, pw - 24);
    // gems this run (middle top) + momentum (middle bottom), both labelled
    hud(plate(this, cx, 46, pw, 68, { alpha: 0.88 }));
    hud(text(this, cx, 24, 'THIS RUN', 17, C.dim));
    this.gemIcon = hud(this.add.image(cx - pw / 2 + 28, 54, 'gem-ui').setScale(0.7));
    this.gemText = hud(text(this, cx + 14, 54, '0', 28, C.cyan));
    hud(plate(this, cx, 110, pw, 48, { alpha: 0.88 }));
    this.momLabel = hud(text(this, cx, 98, 'MOMENTUM', 17, C.dim));
    this.pips = [];
    const n = CFG.momentumPips;
    const span = pw - 36;
    for (let i = 0; i < n; i++) this.pips.push(hud(this.add.rectangle(cx - span / 2 + i * (span / (n - 1)), 120, 9, 12, 0xffc83d).setAlpha(0.18)));
    this.odText = hud(fit(text(this, cx, 112, 'OVERDRIVE!', 24, '#ff9f1c'), pw - 12)).setVisible(false);
    // fuel (right), a horizontal gauge
    hud(plate(this, rx, 74, pw, 124, { alpha: 0.88 }));
    hud(this.add.image(rx - pw / 2 + 28, 40, 'fuel-ui').setScale(0.7));
    hud(text(this, rx + 12, 40, 'FUEL', 22, C.dim));
    const bw = pw - 34;
    this.fuelBarBg = hud(this.add.rectangle(rx, 92, bw, 34, 0x1b2a46).setStrokeStyle(3, 0x3b5b8a));
    this.fuelBar = hud(this.add.rectangle(rx - bw / 2 + 4, 92, bw - 8, 26, 0x38e07b).setOrigin(0, 0.5));
    this.fuelHorizontal = true;
    // the depth gauge, full width under the bar
    hud(this.add.rectangle(W / 2, 182, W, 60, 0x0a0f1c, 0.55));
    this.gauge = depthGauge(this, { x: 26, y: 168, len: W - 64, vertical: false, best: this.S.bestDepth, thick: 14, add: hud });
    this.hudTop = 216; // keep the pod and the rig below this (camTarget)
    // thumb buttons: ~64 CSS px tall (96 game px on a phone, less on a tablet), and no
    // wider than a thumb needs, so they don't cover the playfield on big screens
    const bh = Math.max(tapSize(), Math.min(96, Math.ceil(64 / view.css)));
    const by = H - m - bh / 2 - 8;
    // a band behind the thumb buttons: the field visibly ends above them, so nothing (a fuel
    // block, ore) hides under Pause or Recall (Round-2 fix 13)
    const bandTop = by - bh / 2 - m;
    hud(this.add.rectangle(W / 2, (bandTop + H) / 2, W, H - bandTop, 0x0a0f1c, 0.82));
    this.hudBottom = bandTop;
    const avail = W - 4 * m - bh;
    const recallW = Math.min(Math.round(avail * 0.54), Math.ceil(230 / view.css));
    const blastW = Math.min(avail - recallW, Math.ceil(190 / view.css));
    this.recallBtn = hud(button(this, m + recallW / 2, by, 'Recall', () => this.endRun('recall'), { width: recallW, height: bh, size: 30, color: 0x2a3b5c, textColor: '#e8f0ff' }));
    this.blastBtn = hud(button(this, 2 * m + recallW + blastW / 2, by, `Blast ×${this.blasts}`, () => this.blast(), { width: blastW, height: bh, size: 28, color: 0xe8453c, textColor: '#ffffff' }));
    this.pauseBtn = hud(iconButton(this, W - m - bh / 2, by, 'ui-pause', () => this.pauseGame(), bh));
  }

  // a short bar from the last milestone to the next one: the marker moves every few metres
  buildNextBar(hud, x, y, w) {
    hud(this.add.rectangle(x, y, w, 8, 0x0a0f1c, 0.9).setStrokeStyle(1, 0x3b5b8a));
    this.nextBar = hud(this.add.rectangle(x - w / 2 + 1, y, w - 2, 6, 0x6ff2ff).setOrigin(0, 0.5));
    this.nextBar.scaleX = 0;
  }

  reachMilestone(d) {
    const gems = milestoneGems(d);
    const h = this.haul.get('Milestones') || { n: 0, gems: 0 };
    h.n++;
    h.gems += gems;
    this.haul.set('Milestones', h);
    this.runGems += gems;
    this.updateHud(true);
    play('chest');
    this.fxStars.explode(12, this.pod.x, this.pod.y);
    const unlock = UPGRADES.find((u) => u.unlock === d);
    const extra = unlock ? `\nNew upgrade: ${unlock.name}` : '';
    if (d !== CORE_DEPTH) toast(this, `${d} m milestone!  +${fmt(gems)} gems${extra}`, { y: this.toastY(), gap: 36, color: C.gold, size: 26, hold: 1800 });
  }

  /** Where toasts go: under the HUD. */
  toastY() {
    return this.portrait ? this.hudTop + 40 : 120;
  }

  // ------------------------------------------------------------------ the core
  reachCore() {
    const S = this.S;
    S.core = { at: Date.now(), runs: S.stats.runs + 1, playSec: Math.round(S.stats.playSec + this.clock), depth: CORE_DEPTH };
    writeSave();
    cg.happytime();
    this.hitstop = 0.2;
    this.kick(14, 500);
    if (this.flashes) {
      this.flash.setFillStyle(0xff4fd8).setAlpha(0.8);
      this.tweens.add({ targets: this.flash, alpha: 0, duration: 700 });
    }
    play('fanfare');
    stopAll();
    // the celebration screen, over the paused run ("Keep digging" resumes it)
    this.time.delayedCall(450, () => {
      if (this.over) return;
      this.scene.launch('Core', { ...S.core, best: Math.max(S.bestDepth, this.maxDepth) });
      this.scene.pause();
    });
  }

  buildOverlay() {
    // tutorial hint bubble (world space, follows the pod)
    this.hint = text(this, 0, 0, '', 22, C.text, { backgroundColor: '#0a0f1cdd', padding: { x: 12, y: 8 }, strokeThickness: 0 }).setDepth(90).setVisible(false);
    this.flash = this.hudify(this.add.rectangle(0, 0, 1800, 1600, 0xffffff).setOrigin(0).setDepth(200).setAlpha(0));
    // auto-drill marker (follows the pod)
    this.autoMark = text(this, 0, 0, 'AUTO ▼', 17, '#ffd23f', { backgroundColor: '#0a0f1ccc', padding: { x: 6, y: 2 }, strokeThickness: 0 }).setDepth(89).setVisible(false);
  }

  buildInput() {
    this.keys = this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,SPACE,R,ESC,P');
    this.input.keyboard.on('keydown-SPACE', () => this.blast());
    this.input.keyboard.on('keydown-R', () => this.endRun('recall'));
    this.input.keyboard.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard.on('keydown-P', () => this.pauseGame());
    this.lastInput = isTouch() ? 'touch' : cg.deviceType() === 'desktop' ? 'key' : 'touch';
    this.input.keyboard.on('keydown', () => (this.lastInput = 'key'));
    this.input.on('pointerdown', (p) => (this.lastInput = p.wasTouch || isTouch() ? 'touch' : 'mouse'));
    // keys: a quick press works like a tap (↓ starts auto-drill, ↑ stops, ← → one column);
    // holding a key still steers while held
    const keyTap = (fn) => (e) => !e.repeat && !this.over && fn();
    for (const k of ['DOWN', 'S']) this.input.keyboard.on(`keydown-${k}`, keyTap(() => this.autoDrill && (this.sticky = 'down')));
    for (const k of ['UP', 'W']) this.input.keyboard.on(`keydown-${k}`, keyTap(() => ((this.sticky = null), (this.steerCol = null))));
    for (const [k, dx] of [['LEFT', -1], ['A', -1], ['RIGHT', 1], ['D', 1]]) this.input.keyboard.on(`keydown-${k}`, keyTap(() => (this.steerCol = Phaser.Math.Clamp(this.gx + dx, 0, COLS - 1))));
    // Pointer controls (phones first): tap where you want to dig.
    // - tap below the pod: auto-drill down until you tap the pod (or above it) to stop
    // - tap another column (beside or below): the pod steers to that column, then carries
    //   on down (a fuel can or ore diagonally below is reached, not slid past)
    // - press and hold anywhere: steer live, like before (drag to change direction)
    // With Auto-drill off in Settings, a tap moves one block / to the column, then stops.
    this.pointerOnUi = false;
    this.sticky = null; // auto-drill direction ('down' or null)
    this.oneShot = null; // a single tapped move: { dir, gx, gy }
    this.steerCol = null; // a column the pod is steering to
    this.autoDrill = this.S.settings.autoDrill !== false;
    this.input.on('pointerdown', (p) => {
      this.pointerOnUi = this.input.hitTestPointer(p).length > 0;
      if (this.pointerOnUi || this.over) return;
      let dir = this.pointerDir(p);
      // before the first block (the pod may still be dropping in): a tap on or above the
      // pod means "go", not "stop" (Round-2 fix 9)
      if (this.blocksBroken === 0 && this.gy === this.startRow - 1 && (dir === 'stop' || dir === 'up')) dir = 'down';
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      const tc = Phaser.Math.Clamp(Math.floor((w.x - SHAFT_X) / TILE), 0, COLS - 1);
      const tr = Math.floor((w.y - SURFACE_Y) / TILE);
      if (dir === 'stop') {
        this.sticky = null;
        this.steerCol = null;
        this.oneShot = this.autoDrill ? null : { dir: 'down', gx: this.gx, gy: this.gy };
      } else if (tc !== this.gx && tr >= this.gy - 1) {
        this.steerCol = tc;
        if (tr > this.gy && this.autoDrill) this.sticky = 'down';
      } else if (dir === 'down') {
        if (this.autoDrill) this.sticky = 'down';
        else this.oneShot = { dir, gx: this.gx, gy: this.gy };
      } else {
        if (dir === 'up') this.sticky = null;
        this.oneShot = { dir, gx: this.gx, gy: this.gy };
      }
      if (this.firstRun && dir === 'down' && this.autoDrill) this.tutAuto = true;
    });
    this.input.on('pointerup', () => (this.pointerOnUi = false));
  }

  /** Direction of a pointer from the pod: down / up / left / right, or 'stop' on the pod. */
  pointerDir(p) {
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    const dx = w.x - this.pod.x;
    const dy = w.y - (this.mode === 'idle' ? this.podY() : this.pod.y); // where it lands, during the drop-in
    if (Math.hypot(dx, dy) < TILE * 0.55) return 'stop';
    const a = Phaser.Math.RadToDeg(Math.atan2(dy, dx)); // 90 = down
    if (a > 35 && a < 145) return 'down';
    if (a <= -55 && a >= -125) return 'up';
    return dx < 0 ? 'left' : 'right';
  }

  readDir() {
    const k = this.keys;
    if (k.DOWN.isDown || k.S.isDown) return 'down';
    if (k.LEFT.isDown || k.A.isDown) return 'left';
    if (k.RIGHT.isDown || k.D.isDown) return 'right';
    if (k.UP.isDown || k.W.isDown) return 'up';
    const p = this.input.activePointer;
    // a press held for a moment steers live (the classic control)
    if (p.isDown && !this.pointerOnUi && p.getDuration() > 260) {
      const d = this.pointerDir(p);
      return d === 'stop' ? null : d;
    }
    // steering to a tapped column (one column at a time)
    if (this.steerCol != null) {
      if (this.steerCol === this.gx) this.steerCol = null;
      else return this.steerCol > this.gx ? 'right' : 'left';
    }
    // a tapped single move: done once the pod has left the cell it was tapped from
    const o = this.oneShot;
    if (o) {
      if (this.gx !== o.gx || this.gy !== o.gy) this.oneShot = null;
      else {
        const [dx] = DIRS[o.dir];
        if (this.gx + dx < 0 || this.gx + dx >= COLS) this.oneShot = null; // the shaft wall
        else return o.dir;
      }
    }
    return this.sticky;
  }

  // ------------------------------------------------------------------ update loop
  update(_t, delta) {
    let left = Math.min(delta, 100) / 1000;
    while (left > 0) {
      const h = Math.min(left, 1 / 120);
      this.step(h);
      left -= h;
    }
    this.render(delta / 1000);
  }

  step(dt) {
    if (this.over) return;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }
    this.clock += dt;
    this.overdrive = Math.max(0, this.overdrive - dt);
    this.pulseLogic(dt);
    this.momentumDecay(dt);
    this.liquidLogic(dt);

    let motor = false;
    const want = this.frozen > 0 ? null : this.readDir();
    if (this.frozen > 0) {
      this.frozen -= dt;
      motor = true;
    }

    if (this.mode === 'move' || this.mode === 'fall') {
      this.moveT += dt / this.moveDur;
      motor = this.mode === 'move';
      if (this.moveT >= 1) {
        this.gx = this.toX;
        this.gy = this.toY;
        this.mode = 'idle';
        this.onArrive();
      }
    }
    if (this.mode === 'idle' || this.mode === 'drill') {
      const below = this.solid(this.gx, this.gy + 1);
      const holdUp = want === 'up' && !this.solid(this.gx, this.gy - 1) && this.gy > this.startRow - 1;
      if (!below && !holdUp && this.mode !== 'drill') {
        this.beginMove(this.gx, this.gy + 1, FALL_TIME, 'fall');
      } else if (want) {
        const [dx, dy] = DIRS[want];
        this.face(want);
        const tx = this.gx + dx;
        const ty = this.gy + dy;
        if (tx < 0 || tx >= COLS || (dy < 0 && ty < this.startRow - 1)) {
          this.stopDrill();
        } else if (!this.solid(tx, ty)) {
          this.stopDrill();
          if (dy < 0) this.beginMove(tx, ty, this.moveTime * 1.6, 'move');
          else this.beginMove(tx, ty, this.moveTime, 'move');
          motor = true;
        } else if (this.get(tx, ty)?.kind === 'bedrock') {
          this.stopDrill();
          this.hitBedrock(this.get(tx, ty));
          if (dx) this.steerCol = null; // can't steer through it
        } else {
          this.drillAt(tx, ty, dt);
          motor = true;
        }
      } else {
        this.stopDrill();
      }
    }

    if (motor) {
      this.motorTime += dt;
      this.burnFuel(dt * fx.burn(this.L));
    }
    this.gemLogic(dt);
  }

  hitBedrock(cell) {
    this.blockedAt = this.clock;
    if (this.clock - (this.bedrockSfx || -9) < 0.7) return;
    this.bedrockSfx = this.clock;
    play('deny');
    this.fxSparks.explode(4, this.cellX(cell.c), this.cellY(cell.r) - TILE / 2);
    if (!this.S.tips.bedrock) {
      this.S.tips.bedrock = true;
      toast(this, "Bedrock can't be drilled: steer around it!", { y: this.toastY(), gap: 36, color: '#ffd23f', size: 24, hold: 2600 });
    }
  }

  beginMove(tx, ty, dur, mode) {
    this.mode = mode;
    this.fromX = this.gx;
    this.fromY = this.gy;
    this.toX = tx;
    this.toY = ty;
    this.moveT = 0;
    this.moveDur = dur;
    // ice: sideways moves keep sliding
    this.sliding = false;
  }

  onArrive() {
    const d = this.depthOf(this.gy);
    if (d > this.maxDepth) {
      // the depth bonus counts as each new metre is dug, so "This run" matches the results card
      let bonus = 0;
      for (let k = this.maxDepth + 1; k <= d; k++) bonus += CFG.depthBonus * oreValue(k) * fx.gemMult(this.L);
      this.liveDepth += bonus;
      this.runGems += bonus;
      this.maxDepth = d;
      this.updateHud();
      // a toast for milestones past your best (not every metre)
      if (d > this.S.bestDepth && MILESTONES.includes(d)) this.reachMilestone(d);
      if (d >= CORE_DEPTH && !this.S.core) this.reachCore();
    }
    const zi = zoneIndex(d);
    if (zi !== this.zoneShown && this.gy >= 0) this.enterZone(zi);
    // landing squash after a fall
    if (this.fromY < this.toY && this.fromX === this.toX && this.solid(this.gx, this.gy + 1) && this.mode === 'idle') {
      this.tweens.add({ targets: this.podImg, scaleY: 0.8, scaleX: 1.05, duration: 60, yoyo: true });
    }
    // ice slide: sideways onto ice keeps going if the way is clear
    const under = this.get(this.gx, this.gy + 1);
    if (this.fromY === this.toY && under && under.ice) {
      const dx = this.toX - this.fromX;
      if (!this.solid(this.gx + dx, this.gy)) {
        this.beginMove(this.gx + dx, this.gy, this.moveTime * 0.8, 'fall');
        this.fxDust.explode(3, this.pod.x, this.pod.y + 28);
      }
    }
  }

  face(dir) {
    if (this.dir === dir) return;
    this.dir = dir;
    const target = ANGLE[dir];
    this.tweens.killTweensOf(this.pod);
    const cur = this.pod.angle;
    let diff = Phaser.Math.Angle.ShortestBetween(cur, target);
    this.tweens.add({ targets: this.pod, angle: cur + diff, duration: 90 });
  }

  drillAt(c, r, dt) {
    const cell = this.get(c, r);
    if (!cell || cell === 'wall') return;
    if (cell.kind === 'bedrock') return this.hitBedrock(cell);
    if (this.drillCell !== cell) {
      this.drillCell = cell;
      this.mode = 'drill';
      // Lucky Strike: a fresh block may shatter instantly
      if (cell.dmg === 0 && Math.random() < fx.crit(this.L)) {
        this.breakCell(cell, { crit: true });
        return;
      }
    }
    let p = this.power * (this.overdrive > 0 ? CFG.overdrivePower : 1);
    if (cell.vein && this.pulseSoft > 0) p *= 4;
    const rate = Math.min(p, cell.maxHp / CFG.minBreak);
    cell.dmg += rate * dt;
    this.drilling = true;
    const frac = cell.dmg / cell.maxHp;
    const stage = frac > 0.66 ? 3 : frac > 0.33 ? 2 : frac > 0.05 ? 1 : 0;
    if (stage && cell.stage !== stage) {
      cell.stage = stage;
      if (!cell.crack) {
        cell.crack = this.add.image(cell.img.x, cell.img.y, 'crack1').setScale(S_TILE);
        this.tileLayer.add(cell.crack);
      }
      cell.crack.setTexture(`crack${stage}`);
      this.nextTint = cell.img.tintTopLeft ?? 0xffffff;
      this.fxDust.explode(2, cell.img.x, cell.img.y);
    }
    // contact sparks / dust
    this.sparkT = (this.sparkT || 0) - dt;
    if (this.sparkT <= 0) {
      this.sparkT = 0.06;
      const cx = (this.pod.x + cell.img.x) / 2;
      const cy = (this.pod.y + cell.img.y) / 2;
      if (cell.kind === 'hard' || cell.kind === 'wall' || cell.kind === 'seal') this.fxSparks.explode(2, cx, cy);
      else {
        this.nextTint = cell.img.tintTopLeft ?? 0xffffff;
        this.fxDust.explode(1, cx, cy);
      }
      cell.img.x = this.cellX(cell.c) + (Math.random() - 0.5) * 3;
    }
    if (cell.dmg >= cell.maxHp) this.breakCell(cell);
  }

  stopDrill() {
    if (this.drillCell) {
      const cell = this.drillCell;
      if (cell.img) cell.img.x = this.cellX(cell.c);
    }
    this.drillCell = null;
    this.drilling = false;
    if (this.mode === 'drill') this.mode = 'idle';
  }

  breakCell(cell, { crit = false, chain = false, blast = false } = {}) {
    const row = this.rows.get(cell.r);
    if (!row || row[cell.c] !== cell) return;
    row[cell.c] = null;
    this.broken.add(cell.r * COLS + cell.c);
    if (this.drillCell === cell) this.stopDrill();
    const x = this.cellX(cell.c);
    const y = this.cellY(cell.r);
    const tint = cell.img.tintTopLeft ?? 0xffffff;
    // pop the tile
    const ghost = this.add.image(x, y, cell.key).setScale(S_TILE).setTint(tint).setDepth(15);
    this.tweens.add({ targets: ghost, scale: S_TILE * 1.18, alpha: 0, duration: 90, onComplete: () => ghost.destroy() });
    this.destroyCell(cell);
    this.blocksBroken++;
    // rubble: every broken block pays a little (worth more deeper down), counted live too
    const rubble = CFG.rubbleGems * CFG.valueGrowth ** Math.max(0, this.depthOf(cell.r)) * fx.gemMult(this.L) * fx.collect(this.L);
    this.liveRubble += rubble;
    this.runGems += rubble;

    this.nextTint = tint;
    const heavy = cell.kind === 'hard' || cell.kind === 'wall' || cell.kind === 'seal' || cell.kind === 'core' || cell.kind === 'geode';
    this.fxChunks.explode(heavy ? 9 : 6, x, y);
    this.fxDust.explode(3, x, y);
    if (heavy) this.fxSparks.explode(6, x, y);
    let material = cell.crystal ? 'crystal' : cell.ice ? 'ice' : cell.vein ? 'vein' : cell.kind === 'seal' ? 'hard' : cell.kind === 'ore' || cell.kind === 'rare' ? 'hard' : cell.kind;
    if (cell.zone.id === 'heart' && (cell.kind === 'soft' || cell.kind === 'mid')) material = 'vein';
    if (cell.zone.id === 'heart' && (cell.kind === 'hard' || cell.kind === 'wall')) material = 'metal';
    if (cell.kind === 'fuel') material = 'crystal';
    play('crunch', { material, rate: chain ? 1 + Math.min(1, this.chainN * 0.06) : 1 });
    this.kick(heavy ? 4 : 2, heavy ? 90 : 60);
    if (heavy && !blast) this.hitstop = 0.03;

    // momentum
    if (this.idleSinceBreak <= CFG.momentumWindow || chain) this.momentum++;
    else this.momentum = 1;
    this.idleSinceBreak = 0;
    this.lastBreak = this.clock;
    if (this.overdrive <= 0 && this.momentum >= CFG.momentumPips) this.startOverdrive();
    else if (this.overdrive <= 0) play('tick', { rate: 1 + this.momentum * 0.08 });

    const z = cell.zone;
    const d = cell.d;
    const mult = fx.gemMult(this.L) * fx.collect(this.L) * (this.overdrive > 0 ? CFG.overdriveGems : 1) * (crit ? 3 : 1);
    if (crit) {
      this.nextTint = 0xffd23f;
      this.fxGlow.explode(1, x, y);
      this.fxStars.explode(8, x, y);
      this.fxRing.explode(1, x, y);
      // at most one popup a second (a strong Lucky Strike can crit several times a second)
      if (!(this.clock - this.luckyToastAt < 1)) {
        this.luckyToastAt = this.clock;
        toast(this, 'LUCKY STRIKE ×3', { y: this.toastY(), gap: 36, color: C.gold, size: 24, hold: 700 });
      }
    }
    if (cell.kind === 'ore' || cell.kind === 'rare') {
      const def = z.blocks[cell.kind];
      const value = oreValue(d) * (cell.kind === 'rare' ? RARE_MULT : 1) * mult;
      this.spawnGems(x, y, value, cell.kind === 'rare' ? 7 : 3 + Math.floor(Math.random() * 3), def.gem, def.gemTint, def.name);
      this.nextTint = def.gemTint;
      this.fxGlow.explode(1, x, y);
      if (this.firstRun && this.tutStep < 3) this.setTut(3);
    } else if (crit) {
      this.spawnGems(x, y, oreValue(d) * mult * 0.5, 3, z.blocks.ore.gem, z.blocks.ore.gemTint, 'Lucky Strikes');
    }
    if (cell.kind === 'geode') {
      // eight ores' worth of gems in one pop
      this.spawnGems(x, y, oreValue(d) * mult * 8, 9, 'ore_ruby', 0xff7ad9, 'Geodes');
      this.fxStars.explode(14, x, y);
      this.fxRing.explode(1, x, y);
      play('chest');
      if (!this.S.tips.geode) {
        this.S.tips.geode = true;
        toast(this, 'GEODE! Pink rocks hold a burst of gems', { y: this.toastY(), gap: 36, color: '#ff9ae8', size: 26, hold: 2600 });
      } else toast(this, 'GEODE!', { y: this.toastY(), gap: 36, color: '#ff9ae8', size: 30, hold: 700 });
    }
    if (cell.kind === 'fuel') {
      const add = Math.min(this.tank, CFG.fuelCellFuel);
      this.fuel = Math.min(this.tank, this.fuel + add);
      this.fxBubbles.explode(16, x, y);
      play('glug');
      this.floatText(x, y - 20, `+${Math.round(add)} ⛽`, '#38e07b');
      this.tweens.add({ targets: this.fuelBar, scaleX: 1.2, duration: 120, yoyo: true, ease: 'Back.out' });
    }
    if (cell.kind === 'hazard') this.hazardBreak(cell, x, y);
    if (cell.kind === 'seal' && !this.sealHit.has(cell.r)) {
      this.sealHit.add(cell.r); // the break-through moment: first hole in each seal row
      this.sealBroken(cell);
    }
    if (cell.crystal && !blast) this.resonate(cell);
    if (this.firstRun && this.tutStep < 1 && this.blocksBroken >= 3) this.setTut(1);
  }

  resonate(cell) {
    // Breaking a crystal cracks touching crystals of the same colour: chain shatter.
    this.chainN = 0;
    const seen = new Set();
    const queue = [[cell.c, cell.r, 0]];
    while (queue.length && seen.size < 14) {
      const [c, r, n] = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nb = this.get(c + dx, r + dy);
        if (nb && nb !== 'wall' && nb.crystal && nb.color === cell.color && !seen.has(nb)) {
          seen.add(nb);
          queue.push([nb.c, nb.r, n + 1]);
          this.time.delayedCall(60 * (n + 1), () => {
            if (this.over) return;
            this.chainN++;
            this.nextTint = this.ZONE_TINT(nb);
            this.fxShards.explode(6, this.cellX(nb.c), this.cellY(nb.r));
            this.breakCell(nb, { chain: true, blast: true });
          });
        }
      }
    }
    if (seen.size >= 2) toast(this, `RESONANCE ×${seen.size + 1}`, { y: this.toastY(), gap: 36, color: C.cyan, size: 26, hold: 800 });
  }

  ZONE_TINT(cell) {
    return cell.zone.crystalTints?.[cell.color] ?? 0xffffff;
  }

  hazardBreak(cell, x, y) {
    const z = cell.zone;
    const cost = z.hazardFuel * (1 - fx.hull(this.L));
    if (z.id === 'prism') {
      this.nextTint = 0xff8fd8;
      this.fxShards.explode(14, x, y);
      this.hurt(cost, 'Shards!');
    } else if (z.id === 'cinder') {
      this.spawnLava(cell.c, cell.r, 3);
      play('sizzle');
    } else if (z.id === 'rime') {
      this.frozen = 1;
      this.nextTint = 0x9ff0ff;
      this.fxShards.explode(12, x, y);
      this.hurt(cost, 'Frozen!');
      this.podImg.setTint(0x9ff0ff);
      this.time.delayedCall(1000, () => this.podImg.clearTint());
    }
  }

  hurt(fuelCost, label) {
    this.burnFuel(fuelCost);
    play('hurt');
    this.kick(5, 140);
    this.podImg.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(80, () => this.podImg.setTintMode(Phaser.TintModes.MULTIPLY).clearTint());
    this.floatText(this.pod.x, this.pod.y - 40, `−${fuelCost.toFixed(fuelCost < 10 ? 1 : 0)} ⛽ ${label || ''}`, '#ff6a5a');
  }

  spawnLava(c, r, spread) {
    const row = this.rows.get(r);
    if (!row || (row[c] && row[c] !== null)) return;
    const img = this.add.image(this.cellX(c), this.cellY(r), 'lava').setScale(S_TILE).setAlpha(0.92);
    const glow = this.add.image(this.cellX(c), this.cellY(r), 'glow').setDisplaySize(TILE * 1.8, TILE * 1.8).setBlendMode('ADD').setTint(0xff5a1f).setAlpha(0.6);
    this.tileLayer.add([glow, img]);
    const cell = { liquid: 'lava', img, over: glow, c, r, life: 7 };
    row[c] = cell;
    this.liquids.push(cell);
    img.setScale(S_TILE, 0.01);
    this.tweens.add({ targets: img, scaleY: S_TILE, duration: 250 });
    if (spread > 0) {
      this.time.delayedCall(330, () => {
        if (this.over) return;
        if (!this.get(c, r + 1) && r + 1 < this.startRow + 9999) this.spawnLava(c, r + 1, spread - 1);
        else if (spread > 1) {
          const side = Math.random() < 0.5 ? -1 : 1;
          if (c + side >= 0 && c + side < COLS && !this.get(c + side, r)) this.spawnLava(c + side, r, spread - 2);
        }
      });
    }
  }

  liquidLogic(dt) {
    for (let i = this.liquids.length - 1; i >= 0; i--) {
      const l = this.liquids[i];
      l.life -= dt;
      if (l.life <= 0) {
        const row = this.rows.get(l.r);
        if (row && row[l.c] === l) row[l.c] = null;
        this.broken.add(l.r * COLS + l.c);
        this.tweens.add({ targets: [l.img, l.over], alpha: 0, duration: 400, onComplete: () => (l.img.destroy(), l.over.destroy()) });
        this.liquids.splice(i, 1);
      }
    }
    // standing in lava or a void pocket burns fuel
    const here = this.get(this.gx, this.gy);
    if (here && here.liquid) {
      const rate = (here.liquid === 'lava' ? 3 : 4) * (1 - fx.hull(this.L));
      this.burnFuel(rate * dt);
      this.liquidTick = (this.liquidTick || 0) - dt;
      if (this.liquidTick <= 0) {
        this.liquidTick = 0.35;
        play(here.liquid === 'lava' ? 'sizzle' : 'hurt');
        this.nextTint = here.liquid === 'lava' ? 0xff6a1f : 0xb05aff;
        this.fxGlow.explode(1, this.pod.x, this.pod.y);
        this.kick(2, 60);
      }
    }
  }

  pulseLogic(dt) {
    if (zoneAt(this.depthOf(Math.max(0, this.gy))).id !== 'heart') return;
    this.pulseSoft = Math.max(0, this.pulseSoft - dt);
    this.pulseT -= dt;
    if (this.pulseT <= 0) {
      this.pulseT = 8;
      this.pulseSoft = 1;
      play('thump');
      this.kick(3, 300);
      this.nextTint = 0xff3fa8;
      this.fxRing.explode(1, this.pod.x, this.pod.y);
      this.tweens.add({ targets: this.vignette, alpha: Math.min(1, this.vignette.alpha + 0.25), duration: 150, yoyo: true });
      for (const [, row] of this.rows) for (const cell of row) if (cell && cell.vein && cell.img) this.tweens.add({ targets: cell.img, alpha: 0.55, duration: 150, yoyo: true, hold: 700 });
    }
  }

  momentumDecay(dt) {
    if (!this.drilling && this.mode !== 'fall') this.idleSinceBreak += dt;
    if (this.momentum > 0 && this.idleSinceBreak > CFG.momentumWindow) {
      this.decay += dt;
      if (this.decay >= 0.3) {
        this.decay = 0;
        this.momentum--;
      }
    } else this.decay = 0;
  }

  startOverdrive() {
    this.overdrive = fx.overdriveTime(this.L);
    this.overdrives++;
    this.momentum = 0;
    play('overdrive');
    this.kick(6, 160);
    this.nextTint = 0xff9f1c;
    this.fxRing.explode(1, this.pod.x, this.pod.y);
    const cam = this.cameras.main;
    this.tweens.add({ targets: cam, zoom: this.zoom * 1.05, duration: 160, yoyo: true, hold: 200, onComplete: () => cam.setZoom(this.zoom) });
    toast(this, 'OVERDRIVE!', { y: this.toastY(), gap: 36, color: '#ff9f1c', size: 40, hold: 600 });
    if (!this.S.tips.overdrive) {
      this.S.tips.overdrive = true;
      writeSave();
      toast(this, 'Blocks broken back to back filled Momentum:\nfaster drill and +25% gems for a few seconds!', { y: this.toastY(), gap: 36, color: C.text, size: 22, hold: 3600 });
    }
  }

  burnFuel(n) {
    this.fuel -= n;
    // A sliver under 1% of the tank can't break anything useful: treat it as empty.
    if (this.fuel <= this.tank * 0.01) {
      if (!this.reserveUsed && fx.reserve(this.L) > 0) {
        this.reserveUsed = true;
        this.fuel = this.tank * fx.reserve(this.L);
        toast(this, 'Reserve canister!', { y: this.toastY(), gap: 36, color: '#38e07b' });
        play('glug');
        return;
      }
      this.fuel = 0;
      this.endRun('fuel');
    }
  }

  // ------------------------------------------------------------------ gems
  // Gems are whole numbers: a drop of value 7 in 3 pieces is 3 + 2 + 2.
  spawnGems(x, y, value, n, key, tint, source = 'Ore') {
    const total = Math.max(1, Math.round(value));
    n = Math.min(n, total);
    const base = Math.floor(total / n);
    const h = this.haul.get(source) || { n: 0, gems: 0 };
    h.n++;
    h.gems += total;
    this.haul.set(source, h);
    this.runGems += total; // counted now, so "This run" never lags behind the flying gems
    this.updateHud();
    for (let i = 0; i < n; i++) {
      const g = this.add.image(x, y, key).setScale(0.26).setTint(tint);
      this.gemLayer.add(g);
      const a = Phaser.Math.FloatBetween(-Math.PI * 0.9, -Math.PI * 0.1);
      const sp = Phaser.Math.Between(160, 340);
      Object.assign(g, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, value: 0, homing: false, rest: false });
      this.gems.push(g);
    }
  }

  gemLogic(dt) {
    const px = this.pod.x;
    const py = this.pod.y;
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      g.age += dt;
      const dx = px - g.x;
      const dy = py - g.y;
      const dist = Math.hypot(dx, dy);
      const droneGrab = this.L.drones > 0 && g.rest && g.age > 1.2 && dist < TILE * 5;
      if (!g.homing && g.age > 0.3 && (dist < this.magnetR || droneGrab)) g.homing = true;
      // nothing is left behind: a gem that isn't picked up soon flies to the pod by itself
      if (!g.homing && g.age > (g.rest ? 0.9 : 1.8)) g.homing = true;
      if (g.homing) {
        const sp = 300 + g.age * 900;
        g.x += (dx / (dist || 1)) * sp * dt;
        g.y += (dy / (dist || 1)) * sp * dt;
        g.rotation += dt * 10;
        if (dist < 22) {
          this.collectGem(g);
          this.gems.splice(i, 1);
        }
        continue;
      }
      if (!g.rest) {
        g.vy += 1400 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        const c = Math.floor((g.x - SHAFT_X) / TILE);
        if (c < 0 || c >= COLS) {
          g.vx = -g.vx;
          g.x = Phaser.Math.Clamp(g.x, SHAFT_X + 8, SHAFT_X + COLS * TILE - 8);
        }
        const r = Math.floor((g.y - SURFACE_Y) / TILE);
        if (g.vy > 0 && this.solid(Phaser.Math.Clamp(c, 0, COLS - 1), r + 1) && g.y > this.cellY(r) + TILE / 2 - 10) {
          g.y = this.cellY(r) + TILE / 2 - 10;
          if (Math.abs(g.vy) > 200) g.vy *= -0.35;
          else {
            g.vy = 0;
            g.vx = 0;
            g.rest = true;
          }
          g.vx *= 0.6;
        }
      }
    }
  }

  collectGem(g) {
    this.gemCombo = this.clock - (this.lastGemT || -9) < 0.25 ? (this.gemCombo || 0) + 1 : 0;
    this.lastGemT = this.clock;
    play('ding', { rate: 1 + Math.min(12, this.gemCombo) * 0.06 });
    this.tweens.killTweensOf(this.gemIcon);
    this.gemIcon.setScale(1.15);
    this.tweens.add({ targets: this.gemIcon, scale: 0.9, duration: 160, ease: 'Back.out' });
    g.destroy();
  }

  floatText(x, y, s, color) {
    const t = text(this, x, y, s, 22, color).setDepth(95);
    this.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 900, ease: 'Cubic.out', onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------------ zones
  enterZone(zi) {
    this.zoneShown = zi;
    const z = ZONES[zi];
    this.nextTint = z.glow;
    this.fxAmbient.start();
    if (zi + 1 > this.S.zonesSeen) {
      this.S.zonesSeen = zi + 1;
      writeSave();
      // big unlock moment
      this.hitstop = 0.12;
      this.kick(12, 400);
      if (this.flashes) {
        this.flash.setFillStyle(z.glow).setAlpha(0.7);
        this.tweens.add({ targets: this.flash, alpha: 0, duration: 500 });
      }
      play('fanfare');
      cg.happytime();
      const cw = Math.min(600, this.W - 24);
      // below the pod, so it never covers the milestone toast or the HUD at the top
      const cardY = this.H * (this.portrait ? 0.6 : 0.68);
      const card = this.add.container(this.W / 2, this.H + 80).setDepth(150);
      const bg = plate(this, 0, 0, cw, 120, { tint: z.glow, alpha: 1, key: 'ui-panel-notch' });
      card.add([bg, plate(this, 0, 0, cw - 16, 104, { tint: 0x0d1424, alpha: 0.95 }), text(this, 0, -22, 'NEW ZONE', 22, C.dim), fit(text(this, 0, 18, z.name, 46, Phaser.Display.Color.IntegerToColor(z.glow).rgba), cw - 40)]);
      this.hudify(card);
      this.tweens.add({ targets: card, y: cardY, duration: 450, ease: 'Back.out' });
      this.tweens.add({ targets: card, y: this.H + 100, delay: 2200, duration: 400, ease: 'Back.in', onComplete: () => card.destroy() });
      if (zi === 1) toast(this, 'Crystals of one colour shatter together!', { y: this.toastY(), gap: 36, color: C.cyan, hold: 2600 });
      if (zi === 2) toast(this, 'Careful: lava pockets burn fuel!', { y: this.toastY(), gap: 36, color: '#ff9f6a', hold: 2600 });
      if (zi === 3) toast(this, 'Ice is slippery. Frost vents freeze you.', { y: this.toastY(), gap: 36, color: C.cyan, hold: 2600 });
      if (zi === 4) toast(this, 'The core beats: veins go soft on the pulse.', { y: this.toastY(), gap: 36, color: '#ff8fd0', hold: 2600 });
    }
  }

  sealBroken() {
    this.kick(6, 200);
    this.nextTint = 0xffffff;
    this.fxRing.explode(1, this.pod.x, this.pod.y + TILE);
    play('seal');
  }

  // ------------------------------------------------------------------ abilities
  blast() {
    if (this.over || this.blasts <= 0 || this.scene.isPaused()) return;
    this.blasts--;
    this.blastBtn.setLabel(`Blast ×${this.blasts}`).setEnabled(this.blasts > 0);
    const [dx, dy] = DIRS[this.dir];
    const cx = this.gx + dx;
    const cy = this.gy + dy;
    play('boom');
    this.kick(10, 260);
    this.hitstop = 0.06;
    if (this.flashes) {
      this.flash.setFillStyle(0xffffff).setAlpha(0.6);
      this.tweens.add({ targets: this.flash, alpha: 0, duration: 250 });
    }
    this.nextTint = 0xff9f1c;
    this.fxGlow.explode(3, this.cellX(cx), this.cellY(cy));
    this.fxSparks.explode(30, this.cellX(cx), this.cellY(cy));
    this.fxSmoke.explode(10, this.cellX(cx), this.cellY(cy));
    this.add.sprite(this.cellX(cx), this.cellY(cy), 'explosion00').setDepth(38).setScale(1.6).play('explode').once('animationcomplete', function () { this.destroy(); });
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const c = this.get(cx + ox, cy + oy);
        if (c && c !== 'wall' && !c.liquid && c.kind !== 'bedrock' && !(cx + ox === this.gx && cy + oy === this.gy)) this.breakCell(c, { blast: true });
      }
    }
  }

  // ------------------------------------------------------------------ tutorial
  setTut(step) {
    this.tutStep = step;
    this.S.tutorial.step = Math.max(this.S.tutorial.step, step);
  }

  tutorialHint() {
    const touch = this.lastInput === 'touch';
    const mouse = this.lastInput === 'mouse';
    if (this.clock - (this.blockedAt ?? -9) < 0.4 && this.steerCol == null) return touch ? 'Bedrock! Tap beside the pod to go around' : mouse ? 'Bedrock! Click beside the pod to go around' : 'Bedrock! Steer ← → around it';
    if (!this.firstRun) return '';
    const auto = this.autoDrill;
    if (this.tutStep < 1 && !this.tutAuto) return touch ? (auto ? 'Tap below the pod to drill ↓' : 'Tap or hold below the pod to drill ↓') : mouse ? (auto ? 'Click below the pod to drill ↓' : 'Hold the mouse below the pod to drill ↓') : 'Hold ↓ (or S) to drill';
    if (this.tutStep < 3 && this.oreBeside()) return touch ? 'Tap the ore to grab it!' : mouse ? 'Click the ore to grab it!' : 'Steer ← → to grab the ore!';
    if (this.tutStep < 3 && this.sticky && (touch || mouse) && this.blocksBroken < 8) return touch ? 'Tap the pod to stop' : 'Click the pod to stop';
    return '';
  }

  oreBeside() {
    for (const dx of [-1, 1]) {
      const c = this.get(this.gx + dx, this.gy);
      if (c && c !== 'wall' && (c.kind === 'ore' || c.kind === 'rare')) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ juice helpers
  kick(px, ms) {
    if (!this.shake) return;
    this.cameras.main.shake(ms, (px * this.shake) / this.W);
  }

  // ------------------------------------------------------------------ render (visual only)
  render(dt) {
    // pod position
    if (this.mode === 'move' || this.mode === 'fall') {
      const t = this.mode === 'fall' ? this.moveT : Phaser.Math.Easing.Sine.InOut(this.moveT);
      this.pod.x = Phaser.Math.Linear(this.cellX(this.fromX), this.cellX(this.toX), t);
      this.pod.y = Phaser.Math.Linear(this.cellY(this.fromY), this.cellY(this.toY), t);
    } else if (!this.over && !this.tweens.isTweening(this.pod)) {
      this.pod.x = this.cellX(this.gx);
      this.pod.y = this.podY();
    }
    const autoOn = this.sticky && !this.over && !this.input.activePointer.isDown;
    this.autoMark.setVisible(!!autoOn);
    if (autoOn) this.autoMark.setPosition(this.pod.x, this.pod.y - TILE * 0.85).setAlpha(0.65 + 0.35 * Math.sin(this.clock * 6));
    // drill spin
    this.spinT = (this.spinT || 0) + dt;
    const spinRate = this.drilling ? (this.overdrive > 0 ? 0.025 : 0.045) : 0.18;
    if (this.spinT > spinRate) {
      this.spinT = 0;
      this.drillFrame = 1 - (this.drillFrame || 0);
      this.drillImg.setTexture(`drill${this.drillFrame}`);
    }
    this.drillImg.y = 26 + (this.drilling ? Math.sin(this.clock * 80) * 1.5 : 0);
    if (!this.over) drillLoop(this.drilling || this.mode === 'move', Math.min(1, 0.4 + Math.log10(1 + this.power) / 4) + (this.overdrive > 0 ? 0.4 : 0));

    // overdrive glow
    this.podGlow.setPosition(this.pod.x, this.pod.y);
    const odOn = this.overdrive > 0;
    this.podGlow.setAlpha(odOn ? 0.55 + Math.sin(this.clock * 20) * 0.15 : 0).setTint(0xff9f1c);
    if (odOn) {
      this.odTrailT = (this.odTrailT || 0) - dt;
      if (this.odTrailT <= 0) {
        this.odTrailT = 0.03;
        this.fxSparks.explode(1, this.pod.x + (Math.random() - 0.5) * 30, this.pod.y + (Math.random() - 0.5) * 30);
      }
    }

    // drones orbit the pod
    for (const d of this.drones) {
      d.phase += dt * 1.6;
      const tx = this.pod.x + Math.cos(d.phase) * 70;
      const ty = this.pod.y - 40 + Math.sin(d.phase * 2) * 18;
      d.x += (tx - d.x) * Math.min(1, dt * 6);
      d.y += (ty - d.y) * Math.min(1, dt * 6);
    }

    // cable from the winch to the pod
    this.cable.clear();
    const cx = this.cellX(START_COL);
    this.cable.lineStyle(3, 0x2b2f3a, 0.9).beginPath().moveTo(cx, this.winchY).lineTo(this.pod.x, this.pod.y - 24).strokePath();

    // camera
    const cam = this.cameras.main;
    const target = this.camTarget();
    cam.scrollY += (target - cam.scrollY) * Math.min(1, dt * (this.over ? 10 : 8));
    cam.scrollX += (this.camTargetX() - cam.scrollX) * Math.min(1, dt * 6);
    this.ensureRows();
    this.updateBackground();
    this.lamp.setPosition(this.pod.x, this.pod.y);

    // hint bubble
    const h = this.tutorialHint();
    this.hint.setVisible(!!h && !this.over && !toastBusy(this)); // a queued message has the stage
    if (h) {
      if (this.hint.text !== h) this.hint.setText(h);
      this.hint.setPosition(this.pod.x, this.pod.y - 78 + Math.sin(this.clock * 4) * 4);
    }
    this.updateHud();
  }

  updateBackground() {
    const [vTop, vBot] = this.viewY();
    const d = Math.max(0, this.depthOf(Math.floor((vTop + (vBot - vTop) * 0.4 - SURFACE_Y) / TILE)));
    if (d === this.colorDepth) return;
    this.colorDepth = d;
    const zi = zoneIndex(d);
    const z = ZONES[zi];
    // fade the background towards the next zone over the last 20 m
    const next = ZONES[zi + 1];
    const t = next ? Phaser.Math.Clamp((d - (next.from - 20)) / 20, 0, 1) : 0;
    const top = next ? lerpColor(z.bg[0], next.bg[0], t) : z.bg[0];
    const bot = next ? lerpColor(z.bg[1], next.bg[1], t) : z.bg[1];
    this.bg.clear().fillGradientStyle(top, top, bot, bot, 1).fillRect(-600, -600, 3000, 2800);
    // darkness grows with depth
    const dark = Phaser.Math.Clamp((d - 4) / 30, 0, 1) * (0.55 + zi * 0.06);
    this.vignette.setAlpha(dark);
    this.lamp.setAlpha(dark * 0.35).setTint(z.light);
    const wallTint = lerpColor(next ? lerpColor(z.bg[0], next.bg[0], t) : z.bg[0], 0xffffff, 0.45);
    if (this.wallTint !== wallTint) {
      this.wallTint = wallTint;
      for (const im of this.wallImgs) im.setTint(wallTint);
    }
    this.fxAmbient.setParticleTint?.(z.glow);
  }

  updateHud(force) {
    const depth = Math.max(0, this.depthOf(this.gy));
    if (force || depth !== this._hudDepth) {
      this._hudDepth = depth;
      fit(this.depthText.setText(`${depth} m`), this.hudTextW);
      if (depth > this.S.bestDepth) fit(this.bestText.setText(`Best ${depth} m ★`), this.hudTextW);
      const best = Math.max(depth, this.S.bestDepth, this.maxDepth);
      const next = nextMilestone(best);
      fit(this.nextText.setText(`${next} m: ${milestoneReward(next, this.hudNarrow)}`), this.hudTextW);
      // the bar fills from where this run started (then from each milestone passed), so it
      // moves from the first metre even below your best depth
      if (this._barNext !== next || !Number.isFinite(this._barLo)) {
        this._barLo = this._barNext === undefined || !Number.isFinite(this._barLo) ? (this.startRow ?? 0) : Math.min(this._barNext, depth);
        this._barNext = next;
      }
      this.nextBar.scaleX = Phaser.Math.Clamp((depth - this._barLo) / Math.max(1, next - this._barLo), 0, 1);
      this.gauge.setDepth(depth).setBest(Math.max(this.S.bestDepth, this.maxDepth));
    }
    const g = Math.floor(this.runGems);
    if (force || g !== this._hudGems) {
      this._hudGems = g;
      fit(this.gemText.setText(fmt(g)), this.gemTextW); // rounded down: never more than the card pays
    }
    const f = Phaser.Math.Clamp(this.fuel / this.tank, 0, 1);
    // never draw an empty bar while there is still fuel (the run ends at FUEL_EMPTY)
    const shown = f > 0 ? Math.max(0.04, f) : 0;
    if (this.fuelHorizontal) this.fuelBar.scaleX = shown;
    else this.fuelBar.scaleY = shown;
    const low = f < 0.25;
    this.fuelBar.fillColor = f < 0.1 ? 0xe8453c : low ? 0xffc83d : 0x38e07b;
    if (low && !this.over) {
      const lvl = f < 0.1 ? 2 : 1;
      if (this.lowFuelWarned < lvl) {
        this.lowFuelWarned = lvl;
        play('beep', { rate: lvl === 2 ? 1.3 : 1 });
        if (lvl === 1 && this.firstRun) toast(this, 'Fuel low: the winch will pull you up', { y: this.toastY(), gap: 36, color: C.gold });
      }
      this.fuelBar.alpha = f < 0.1 ? 0.6 + Math.sin(this.clock * 18) * 0.4 : 1;
    } else this.fuelBar.alpha = 1;
    const od = this.overdrive > 0;
    this.odText.setVisible(od);
    this.momLabel?.setVisible(!od); // the banner takes the label's place
    for (let i = 0; i < this.pips.length; i++) {
      this.pips[i].setVisible(!od).setAlpha(i < this.momentum ? 1 : 0.18);
    }
  }

  // ------------------------------------------------------------------ pause / end
  pauseGame() {
    if (this.over || !this.scene.isActive()) return;
    drillLoop(false);
    this.scene.launch('Pause');
    this.scene.pause();
  }

  endRun(reason) {
    if (this.over) return;
    this.over = true;
    this.stopDrill();
    drillLoop(false);
    cg.gameplayStop();
    this.hint.setVisible(false);
    // collect every gem still flying or resting (they ride up with you)
    for (const g of this.gems) {
      this.runGems += g.value;
      g.destroy();
    }
    this.gems = [];
    const S = this.S;
    const activeSec = this.clock;
    const droneGems = Math.round(S.incomeRate * (S.upgrades.drones ? CFG.droneShare * S.upgrades.drones * fx.droneMul(S.upgrades) : 0) * (activeSec + CFG.recallTime + CFG.shopTime));
    // depth bonus and rubble were counted into runGems live (onArrive, breakCell); split them
    // back out for their results rows, so nothing is counted twice
    const rubble = this.blocksBroken > 0 ? Math.max(1, Math.round(this.liveRubble)) : 0;
    const depthBonus = Math.round(this.liveDepth);
    const oreGems = Math.max(0, Math.round(this.runGems - this.liveRubble - this.liveDepth)); // ore, geodes, milestones
    const newMetres = Math.max(0, this.maxDepth - this.startRow);
    const total = oreGems + rubble + depthBonus + droneGems;
    let breakdown = [...this.haul.entries()].map(([label, h]) => ({ label, n: h.n, gems: h.gems }));
    if (depthBonus) breakdown.push({ label: 'Depth', n: newMetres, unit: 'm', gems: depthBonus });
    if (rubble) breakdown.push({ label: 'Rubble', n: this.blocksBroken, unit: 'blocks', gems: rubble });
    if (droneGems) breakdown.push({ label: 'Drones', gems: droneGems });
    breakdown.sort((a, b) => b.gems - a.gems);
    // the card has room for 5 rows: fold the smallest into "Other" so the rows always add up to the total
    if (breakdown.length > 5) breakdown = [...breakdown.slice(0, 4), { label: 'Other', gems: breakdown.slice(4).reduce((t, x) => t + x.gems, 0) }];
    const newBest = this.maxDepth > S.bestDepth;
    // Bank the gems right away so nothing is lost if the tab closes on the results screen.
    addGems(total);
    S.stats.runs++;
    S.stats.blocks += this.blocksBroken;
    S.stats.overdrives += this.overdrives;
    S.stats.playSec += activeSec;
    if (newBest) {
      S.bestDepth = this.maxDepth;
      S.bestDepthAt = Date.now();
    }
    if (S.tutorial.step < 10) S.tutorial.step = 10;
    writeSave();
    this.finalDepth = this.maxDepth;
    this.depthText.setText(`${this.maxDepth} m`);
    const result = { reason, depth: this.maxDepth, start: this.startRow, gems: oreGems, rubble, depthBonus, droneGems, total, breakdown, newBest, overdrives: this.overdrives, blocks: this.blocksBroken, activeSec, core: !!S.core };

    // winch ride: sputter, then race up to the surface
    play(reason === 'fuel' ? 'winch' : 'whoosh');
    this.fxSmoke.explode(8, this.pod.x, this.pod.y - 20);
    this.tweens.killTweensOf(this.pod);
    this.face('down');
    const fromY = this.pod.y;
    const toY = SURFACE_Y - 40;
    const dur = Math.min(2000, 700 + Math.abs(fromY - toY) * 0.6);
    let skipped = false;
    const done = () => {
      if (skipped) return;
      skipped = true;
      this.scene.launch('Results', result);
      this.scene.pause();
    };
    this.time.delayedCall(350, () => {
      play('whoosh', { dur: dur / 1000 });
      this.tweens.add({
        targets: this.pod,
        y: toY,
        x: this.cellX(START_COL),
        duration: dur,
        ease: 'Cubic.inOut',
        onComplete: done,
      });
    });
    // skippable with a fresh click/key once the ride has started (held keys don't count)
    this.time.delayedCall(600, () => {
      this.input.once('pointerdown', () => this.time.delayedCall(10, done));
      this.input.keyboard.on('keydown', (e) => !e.repeat && this.time.delayedCall(10, done));
    });
  }
}
