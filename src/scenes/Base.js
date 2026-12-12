import Phaser from 'phaser';
import cg from '@cg';
import { C, tapSize, view, isTouch } from '../config.js';
import { UPGRADES, cost, fx, droneShare } from '../data/balance.js';
import { getSave, writeSave, takeOffline, dailyState, claimDaily, addGems, DAILY_RUNS } from '../save.js';
import { fmt, fmtTime } from '../format.js';
import { play } from '../sfx.js';
import { text, panel, plate, button, iconButton, soundToggle, toast, fit, switchRow, segmentRow } from '../ui.js';
import { muteNote } from '../sound.js';
import { playMusic, setMusicEnabled } from '../music.js';
import { iconKey, ICON_BADGE } from '../textures.js';
import { depthGauge } from '../gauge.js';
import { rankLine } from '../rank.js';
import { CORE_DEPTH } from '../data/balance.js';

const LIST_X = 6000; // the shop list lives off-screen, seen through its own camera
const PAD = 16;
const RIG_H = 204; // rig height above the ground at scale 1
const clamp = Phaser.Math.Clamp;

// The surface lays out from the game size (480–1730 wide, see config.viewSize).
// Landscape: HUD and rig on the left, upgrades on the right.
// Portrait: HUD, rig and DIG on top, upgrades in a scrollable panel below.
// The rig is scenery, so it scales down to fit; text and buttons never do.
function layoutFor(W, H, S) {
  const tap = tapSize();
  const icon = Math.max(64, tap);
  const daily = S.stats.runs >= DAILY_RUNS;
  const drones = S.upgrades.drones > 0;
  const title = true; // the logo stays on the base screen (Round-1 fix 6)
  const L = { W, H, tap, icon, portrait: H > W, daily, drones, title };
  // upgrade list height (cards are taller on phones, with bigger text)
  L.cardH = view.css < 0.8 ? 112 : 100;
  const shownN = UPGRADES.filter((u) => S.bestDepth >= u.unlock).length;
  const locked = UPGRADES.some((u) => S.bestDepth < u.unlock);
  L.listH = (S.upgrades.drill === 0 && S.stats.runs >= 1 ? 40 : 8) + shownN * (L.cardH + 8) + (locked ? 64 : 0);

  // best depth, the compact road-to-the-core strip and the 1% line (78 tall); on short
  // screens one line and the strip (56 tall): the logo already says "Only 1% reach the core"
  L.compactBest = H < 560;
  L.bestH = L.compactBest ? 56 : 78;
  L.bestY = 92 + L.bestH / 2;
  const hudLow = 92 + L.bestH;
  if (L.portrait) {
    L.icons = [
      { x: W - PAD - icon / 2, y: PAD + icon / 2 },
      { x: W - PAD - icon * 1.5 - 10, y: PAD + icon / 2 },
    ];
    L.gw = Math.min(300, W - 2 * PAD - 2 * icon - 22);
    let top = clamp(Math.min(H - 380, H * 0.5), 545, 680); // the shop panel starts here (tall screens: more shop, less sky)
    // Tablets (Round-2 fix 8): the Daily button joins the left HUD stack, which frees a column
    // between the HUD plates and the icons. The rig stands in that column with the logo
    // centred above it, and the shop gets everything below (all of it, if the cards fit).
    L.tablet = W >= 640;
    if (L.tablet) {
      L.col = { l: PAD + L.gw + 12, r: W - PAD - icon * 2 - 10 - 12 };
      L.titleScaleT = Math.min(1, (L.col.r - L.col.l) / 320);
      const ground = PAD + 116 * L.titleScaleT + 12 + RIG_H;
      top = clamp(H - 8 - (104 + L.listH + 12), ground + 156, 680);
    }
    L.digY = top - 78;
    L.hintY = top - 14;
    L.groundY = top - 156;
    L.dailyBtn = L.tablet ? { x: PAD + 85, y: hudLow + 8 + Math.max(58, tap) / 2, w: 170 } : { x: W - PAD - 85, y: PAD + icon + 8 + Math.max(58, tap) / 2, w: 170 };
    L.shopPanel = { cx: W / 2, cy: (top + H - 8) / 2, w: W - 16, h: H - 8 - top };
    L.shopTitleY = top + 34;
    L.shopSubY = top + 64;
    L.shop = { x: 24, y: top + 84, w: W - 56, h: H - 20 - (top + 84) };
    L.areaW = W;
  } else {
    const shopW = clamp(Math.round(W * 0.45), 440, 600);
    L.areaW = W - shopW - 16; // the left area, 0..areaW
    L.digY = H - 94;
    L.hintY = H - 24;
    L.groundY = L.digY - 150;
    L.icons = [
      { x: L.areaW - 8 - icon / 2, y: PAD + icon / 2 },
      { x: L.areaW - 8 - icon / 2, y: PAD + icon * 1.5 + 10 },
    ];
    L.gw = Math.min(300, L.areaW - 2 * PAD - icon - 16);
    L.dailyBtn = { x: PAD + 85, y: hudLow + 8 + Math.max(58, tap) / 2, w: 170 };
    // the panel fits its content (no empty bottom third), up to the full height
    const listWin = Math.min(H - 120, L.listH + 4);
    const panelH = 104 + listWin + 12;
    L.shopPanel = { cx: W - 8 - shopW / 2, cy: 8 + panelH / 2, w: shopW, h: panelH };
    L.shopTitleY = 52;
    L.shopSubY = 84;
    L.shop = { x: W - 8 - shopW + 16, y: 104, w: shopW - 40, h: listWin };
  }
  // HUD rows (gems, best depth, daily, drone income), then what is left for the rig
  L.gemsY = 51;
  // portrait: the Daily button sits on the best-depth row, so that plate gives way
  L.bestW = L.portrait && daily && !L.tablet ? Math.min(L.gw, L.dailyBtn.x - L.dailyBtn.w / 2 - 10 - PAD) : L.gw;
  const dailyBottom = daily ? L.dailyBtn.y + Math.max(58, tap) / 2 : 0;
  L.dronesY = Math.max(hudLow, dailyBottom) + 22;
  L.hudBottom = drones ? L.dronesY + 14 : Math.max(hudLow, dailyBottom);
  L.iconsBottom = Math.max(...L.icons.map((i) => i.y)) + icon / 2;
  // rig: biggest scale (and an x) at which it clears the HUD
  for (let rs = 1; rs >= 0.5; rs -= 0.05) {
    const beamTop = L.groundY - RIG_H * rs;
    const half = 100 * rs;
    let lo = half + 8;
    let hi = L.areaW - half - 8;
    if (beamTop < L.hudBottom + 10) lo = Math.max(lo, PAD + L.gw + 12 + half);
    if (beamTop < L.iconsBottom + 10) hi = Math.min(hi, Math.min(...L.icons.map((i) => i.x)) - icon / 2 - 12 - half);
    L.rigScale = rs;
    L.rigX = lo <= hi ? clamp(L.areaW / 2, lo, hi) : (lo + hi) / 2;
    L.beamTop = beamTop;
    if (lo <= hi) break;
  }
  if (L.tablet && L.rigScale * 200 <= L.col.r - L.col.l) L.rigX = (L.col.l + L.col.r) / 2;
  L.digX = clamp(L.rigX, 168, L.areaW - 168);
  // title: the biggest of: above the rig, under the HUD on the left (landscape), or in the
  // gap between the HUD plates and the icons
  if (title) {
    const fitIn = (x, y0, y1, w) => ({ x, y: (y0 + y1) / 2, scale: Math.min(1, (y1 - y0) / 116, w / 320) });
    const iconsLeft = Math.min(...L.icons.map((i) => i.x)) - icon / 2 - 12;
    const left = PAD + L.gw + 12;
    const spots = [fitIn(L.rigX, L.hudBottom + 8, L.beamTop - 8, L.areaW - 2 * PAD), fitIn((left + iconsLeft) / 2, PAD, L.hudBottom, iconsLeft - left)];
    if (!L.portrait) {
      // under the HUD on the left, but only in the space left of the rig's legs
      const sideW = Math.min(L.gw, L.rigX - 100 * L.rigScale - 14 - PAD);
      if (sideW > 120) spots.push(fitIn(PAD + sideW / 2, L.hudBottom + 8, L.groundY - 8, sideW));
    }
    // small phones: beside the rig's legs, left or right
    const legL = L.rigX - 100 * L.rigScale - 10;
    const legR = L.rigX + 100 * L.rigScale + 10;
    spots.push(fitIn((PAD + legL) / 2, L.hudBottom + 8, L.groundY - 8, legL - PAD));
    if (!drones) spots.push(fitIn((legR + L.areaW - PAD) / 2, L.hudBottom + 8, L.groundY - 8, L.areaW - PAD - legR)); // drones hover there
    let best = spots.reduce((a, b) => (b.scale > a.scale ? b : a));
    // tablets: centred over the rig, in the column above it
    if (L.tablet) {
      const over = fitIn(L.rigX, PAD, L.beamTop - 8, L.col.r - L.col.l);
      if (over.scale >= 0.5) best = over;
    }
    // last resort (small landscape screens): on the dirt band between the ground and DIG
    if (best.scale < 0.5 && !L.portrait) {
      const dirt = fitIn(L.areaW / 2, Math.max(L.groundY, L.hudBottom) + 8, L.digY - 52, L.areaW - 2 * PAD);
      if (dirt.scale > best.scale) best = dirt;
    }
    L.titlePos = best.scale >= 0.4 ? best : null;
  }
  return L;
}

let sessionStart = performance.now();

// Base: the surface. Shop, daily crate, offline popup, settings, DIG.
export class BaseScene extends Phaser.Scene {
  constructor() {
    super('Base');
  }

  init(data) {
    this.fromRun = data?.fromRun || null;
    this.reopenOffline = data?.offline || null;
  }

  create() {
    cg.gameplayStop();
    cg.clearContext();
    playMusic('music-surface');
    this.S = getSave();
    this.busy = false;
    this.popup = null;
    this.lay = layoutFor(this.scale.width, this.scale.height, this.S);
    this.cardH = this.lay.cardH;
    this.offlineOpen = null;
    // Offline earnings are credited (and saved) right away; the popup only shows them.
    // So DIG, a key press or a reload before Collect can't lose them.
    let off = null;
    if (!this.fromRun && !this.reopenOffline) {
      off = takeOffline();
      if (off.gems > 0) {
        addGems(off.gems);
        writeSave();
      } else off = null;
    }
    // rotate / resize: rebuild the screen in the other layout
    const relayout = () => this.scene.restart({ fromRun: this.fromRun, offline: this.offlineOpen });
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    this.drawWorld();
    this.drawHud();
    this.buildShop();
    this.buildDig();

    // offline earnings popup on the first visit of a session
    if (this.reopenOffline) this.time.delayedCall(100, () => this.showOffline(this.reopenOffline));
    else if (off) this.time.delayedCall(300, () => this.showOffline(off));
    else if (!this.S.tips.daily && dailyState().available) {
      // the first crate opens by itself, so nobody misses the reason to come back (Round-2 fix 18)
      this.S.tips.daily = true;
      this.firstDaily = true;
      this.time.delayedCall(500, () => this.openDaily());
    }
    writeSave();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.refreshDaily() });
    if (cg.env !== 'crazygames') window.cgDebug = { ...window.cgDebug, base: this, ageSession: (ms) => (sessionStart -= ms) };
  }

  // ------------------------------------------------------------------ scenery
  drawWorld() {
    const L = this.lay;
    const { W: WIDTH, H: HEIGHT, groundY: GROUND_Y } = L;
    const g = this.add.graphics();
    g.fillGradientStyle(0x4fa8ff, 0x4fa8ff, 0xaee3ff, 0xaee3ff, 1).fillRect(0, 0, WIDTH, GROUND_Y);
    // sun: up in the sky, clear of the HUD and the icon buttons
    const sunX = L.portrait ? Math.min(L.icons[1].x - L.icon / 2 - 70, WIDTH * 0.62) : Math.max(PAD + L.gw + 90, L.areaW * 0.62);
    this.add.image(sunX, Math.max(60, L.iconsBottom * 0.45), 'sun').setScale(0.8).setDepth(-1);
    for (let i = 0; i < Math.ceil(WIDTH / 190); i++) {
      const cl = this.add.image(60 + i * 190, 70 + (i % 2) * 60, 'clouds').setAlpha(0.9).setScale(1.1 + (i % 3) * 0.3);
      this.tweens.add({ targets: cl, x: cl.x + 30, duration: 5000 + i * 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    // ground strata
    for (let x = 0; x < WIDTH; x += 64) {
      this.add.image(x + 32, GROUND_Y + 32, 'dirt_grass').setScale(0.5);
      for (let y = GROUND_Y + 64; y < HEIGHT + 64; y += 64) {
        const k = y > GROUND_Y + 180 ? 'stone' : 'dirt';
        this.add.image(x + 32, y + 32, k).setScale(0.5).setTint(0xcfc4b8);
      }
    }
    this.add.rectangle(0, GROUND_Y + 64, WIDTH, HEIGHT, 0x000000, 0.25).setOrigin(0);
    // rig over the shaft, drawn at (0, 0) = the ground under the winch, then scaled to fit
    const rigC = this.add.container(L.rigX, GROUND_Y).setScale(L.rigScale);
    const rig = this.add.graphics();
    rig.fillStyle(0x3a3f4b).fillRect(-60, 0, 120, 12);
    rig.fillStyle(0x596070).fillRect(-90, -190, 14, 190).fillRect(76, -190, 14, 190);
    rig.fillStyle(0x3a3f4b).fillRect(-100, -204, 200, 18);
    rig.fillStyle(0xffc83d);
    for (let i = 0; i < 8; i++) rig.fillTriangle(-96 + i * 25, -186, -84 + i * 25, -204, -76 + i * 25, -204);
    rig.fillStyle(0x8a93a6).fillCircle(0, -188, 18);
    rig.fillStyle(0x3a3f4b).fillCircle(0, -188, 7);
    rig.lineStyle(3, 0x2b2f3a).lineBetween(0, -188, 0, -60);
    rigC.add(rig);
    this.pod = this.add.container(0, -34, [this.add.image(0, 26, 'drill0'), this.add.image(0, -4, 'pod').setScale(0.92)]);
    rigC.add(this.pod);
    this.tweens.add({ targets: this.pod, y: this.pod.y - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    // drones hovering by the rig (inside its frame when there is no room beside it)
    const n = Math.min(this.S.upgrades.drones, 6);
    const beside = L.rigX + 250 * L.rigScale <= L.areaW - 8;
    for (let i = 0; i < n; i++) {
      const x = beside ? 130 + (i % 3) * 46 : i % 2 ? 48 : -48;
      const y = beside ? -150 + Math.floor(i / 3) * 44 : -168 + Math.floor(i / 2) * 40;
      const d = this.add.image(x, y, 'ufo').setScale(0.4);
      rigC.add(d);
      this.tweens.add({ targets: d, y: d.y - 10, duration: 700 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
  }

  drawHud() {
    const S = this.S;
    const L = this.lay;
    const gx = PAD + L.gw / 2;
    // gems
    plate(this, gx, L.gemsY, L.gw, 70);
    this.gemIcon = this.add.image(PAD + 34, L.gemsY, 'gem-ui');
    this.gemText = fit(text(this, gx + 14, L.gemsY, fmt(S.gems), 40, C.cyan), L.gw - 90);
    // best depth
    plate(this, PAD + L.bestW / 2, L.bestY, L.bestW, L.bestH);
    const left = Math.max(0, CORE_DEPTH - S.bestDepth);
    if (L.compactBest) {
      const label = S.core ? `★ Core reached · Best ${fmt(S.bestDepth)} m` : `Best ${fmt(S.bestDepth)} m  ·  ${fmt(left)} m to the core`;
      fit(text(this, PAD + L.bestW / 2, L.bestY - 11, label, 20, C.gold), L.bestW - 20);
      depthGauge(this, { x: PAD + 14, y: L.bestY + 10, len: L.bestW - 44, vertical: false, labels: false, best: S.bestDepth, thick: 8 }).setDepth(S.bestDepth);
    } else {
      fit(text(this, PAD + L.bestW / 2, L.bestY - 22, `Best ${fmt(S.bestDepth)} m  ·  Core ${CORE_DEPTH} m`, 20, C.gold), L.bestW - 20);
      depthGauge(this, { x: PAD + 14, y: L.bestY - 4, len: L.bestW - 44, vertical: false, labels: false, best: S.bestDepth, thick: 8 }).setDepth(S.bestDepth);
      fit(text(this, PAD + L.bestW / 2, L.bestY + 22, rankLine(S.bestDepth, !!S.core, { short: true }), 18, S.core ? C.gold : '#ff9ae8'), L.bestW - 20);
    }
    // title on the first visits
    if (L.titlePos) {
      const t = this.add.container(L.titlePos.x, L.titlePos.y, [
        text(this, 0, -26, 'ONLY 1%', 66, '#ffc83d', { stroke: '#3a1d00', strokeThickness: 11 }),
        text(this, 0, 30, 'REACH THE CORE', 38, '#ffffff', { stroke: '#3a1d00', strokeThickness: 8 }),
      ]).setScale(L.titlePos.scale);
      this.tweens.add({ targets: t, scale: L.titlePos.scale * 1.04, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    // daily crate + drones
    const db = L.dailyBtn;
    this.dailyBtn = button(this, db.x, db.y, 'Daily', () => this.openDaily(), { width: db.w, height: 58, size: 24, color: 0x2fd07a, textColor: '#06210f' });
    // while the next crate is not ready: a flat timer pill, clearly not a button
    this.dailyPill = this.add.container(db.x, db.y);
    this.dailyPill.add(this.add.graphics().fillStyle(0x0d1424, 0.75).fillRoundedRect(-db.w / 2, -22, db.w, 44, 22).lineStyle(2, 0x3b5b8a, 0.8).strokeRoundedRect(-db.w / 2, -22, db.w, 44, 22));
    this.dailyPill.add(this.add.image(-db.w / 2 + 26, 0, 'crate').setScale(0.26));
    this.dailyPillText = fit(text(this, 14, 0, '', 20, C.dim), db.w - 64);
    this.dailyPill.add(this.dailyPillText);
    this.refreshDaily();
    if (S.upgrades.drones > 0) {
      const perH = S.incomeRate * droneShare(S.upgrades) * 3600;
      fit(text(this, gx, L.dronesY, `Drones: ${fmt(perH)} gems/h offline`, 18, C.text), L.gw);
    }
    soundToggle(this, L.icons[0].x, L.icons[0].y, L.icon);
    iconButton(this, L.icons[1].x, L.icons[1].y, 'ui-gear', () => this.openSettings(), L.icon);
  }

  refreshDaily() {
    if (!this.dailyBtn) return;
    const d = dailyState();
    this.dailyBtn.setVisible(d.unlocked && d.available);
    this.dailyPill.setVisible(d.unlocked && !d.available);
    if (!d.unlocked) return;
    if (d.available) {
      this.dailyBtn.setLabel(`Daily ×${d.mult}`).setEnabled(true).pulse(true);
    } else {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      fit(this.dailyPillText.setText(fmtTime((tomorrow - now) / 1000)), this.lay.dailyBtn.w - 64);
    }
  }

  // ------------------------------------------------------------------ shop
  buildShop() {
    const L = this.lay;
    const sh = L.shop;
    panel(this, L.shopPanel.cx, L.shopPanel.cy, L.shopPanel.w, L.shopPanel.h);
    text(this, sh.x + sh.w / 2, L.shopTitleY, 'UPGRADES', 34, C.text);
    fit(text(this, sh.x + sh.w / 2, L.shopSubY, 'Permanent. Buy, then dig deeper.', 17, C.dim), sh.w - 10);
    this.shopCam = this.cameras.add(sh.x, sh.y, sh.w, sh.h).setScroll(LIST_X, 0);
    // scrollbar, shown when the list is taller than its window
    this.scrollTrack = this.add.rectangle(sh.x + sh.w + 6, sh.y, 6, sh.h, 0xffffff, 0.08).setOrigin(0.5, 0);
    this.scrollThumb = this.add.rectangle(sh.x + sh.w + 6, sh.y, 6, 40, 0xffc83d, 0.7).setOrigin(0.5, 0);
    this.shopCam.ignore([this.scrollTrack, this.scrollThumb]);
    this.shopCam.transparent = true;
    this.cards = [];
    this.listTop = null; // set once per visit, so cards never jump while you shop
    this.renderCards();
    // scrolling: wheel and drag inside the list
    this.scrollY = 0;
    this.scrollTo(0);
    this.input.on('wheel', (p, _o, _dx, dy) => {
      if (this.inShop(p)) this.scrollTo(this.scrollY + dy * 0.6);
    });
    this.input.on('pointerdown', (p) => {
      if (this.inShop(p)) this.drag = { y: p.y, start: this.scrollY, moved: false };
    });
    this.input.on('pointermove', (p) => {
      if (this.drag && p.isDown) {
        const dy = p.y - this.drag.y;
        if (Math.abs(dy) > 8) this.drag.moved = true;
        if (this.drag.moved) this.scrollTo(this.drag.start - dy);
      }
    });
    this.input.on('pointerup', () => this.time.delayedCall(0, () => (this.drag = null)));
  }

  inShop(p) {
    const sh = this.lay.shop;
    return p.x >= sh.x && p.x <= sh.x + sh.w && p.y >= sh.y && p.y <= sh.y + sh.h;
  }

  scrollTo(y) {
    const sh = this.lay.shop;
    const max = Math.max(0, this.listH - sh.h + 10);
    this.scrollY = Phaser.Math.Clamp(y, 0, max);
    this.shopCam.setScroll(LIST_X, this.scrollY);
    const over = max > 0;
    this.scrollTrack.setVisible(over);
    this.scrollThumb.setVisible(over);
    if (over) {
      const th = Math.max(36, (sh.h * sh.h) / (this.listH + 10));
      this.scrollThumb.setSize(6, th);
      this.scrollThumb.y = sh.y + (sh.h - th) * (this.scrollY / max);
    }
  }

  visibleUpgrades() {
    const S = this.S;
    const shown = UPGRADES.filter((u) => S.bestDepth >= u.unlock);
    const nextLocked = UPGRADES.find((u) => S.bestDepth < u.unlock);
    return { shown, nextLocked };
  }

  renderCards() {
    for (const c of this.cards) c.destroy();
    this.cards = [];
    const S = this.S;
    const { shown, nextLocked } = this.visibleUpgrades();
    const seen = new Set(S.seenUpgrades || []);
    // leave room above the first card for the first-purchase hint; the room stays after the
    // first buy (until the next visit), so the cards don't jump under the finger (Round-2 fix 9)
    this.listTop ??= S.upgrades.drill === 0 && S.stats.runs >= 1 ? 40 : 8;
    let y = this.listTop;
    for (const u of shown) {
      const card = this.makeCard(u, y, !seen.has(u.id) && S.stats.runs > 0 && u.unlock > 0);
      this.cards.push(card);
      y += this.cardH + 8;
    }
    if (nextLocked) {
      const SHOP_W = this.lay.shop.w;
      const c = this.add.container(LIST_X + SHOP_W / 2, y + 28);
      const g = plate(this, 0, 0, SHOP_W - 20, 56, { tint: 0x121a2e, alpha: 0.8 });
      c.add([g, fit(text(this, 0, 0, `🔒  New upgrade at ${nextLocked.unlock} m`, 22, C.dim), SHOP_W - 50)]);
      this.cards.push(c);
      y += 64;
    }
    this.listH = y;
    S.seenUpgrades = shown.map((u) => u.id);
  }

  effectText(u) {
    const L = this.S.upgrades;
    const n = { ...L, [u.id]: L[u.id] + 1 };
    const pct = (v) => `${Math.round(v * 100)}%`;
    switch (u.id) {
      case 'drill': return `Power ${fmt(fx.power(L))} → ${fmt(fx.power(n))}`;
      case 'fuel': return `Tank ${fx.fuel(L)} → ${fx.fuel(n)}`;
      case 'polish': return `Gems ×${fx.gemMult(L).toFixed(1)} → ×${fx.gemMult(n).toFixed(1)}`;
      case 'engine': return `Speed +${L.engine * 10}% → +${n.engine * 10}%`;
      case 'magnet': return `Gems +${pct(fx.collect(L) - 1)} → +${pct(fx.collect(n) - 1)}`;
      case 'drones': return `Drones ${L.drones} → ${n.drones}`;
      case 'elevator': return `Start depth ${pct(fx.liftPct(L))} → ${pct(fx.liftPct(n))}`;
      case 'storage': return `Offline cap ${fx.capH(L)} h → ${fx.capH(n)} h`;
      case 'lucky': return `Chance ${pct(fx.crit(L))} → ${pct(fx.crit(n))}`;
      case 'hull': return `Hazard cost −${pct(fx.hull(L))} → −${pct(fx.hull(n))}`;
      case 'sense': return `Ore +${pct(fx.oreMult(L) - 1)} → +${pct(fx.oreMult(n) - 1)}`;
      case 'coolant': return `Burn −${pct(1 - fx.burn(L))} → −${pct(1 - fx.burn(n))}`;
      case 'blast': return `Charges ${L.blast} → ${n.blast} per run`;
      case 'dspeed': return `Drone output ×${fx.droneMul(L).toFixed(1)} → ×${fx.droneMul(n).toFixed(1)}`;
      case 'reserve': return `Refill ${pct(fx.reserve(L))} → ${pct(fx.reserve(n))}`;
      default: return u.desc;
    }
  }

  makeCard(u, y, isNew) {
    const S = this.S;
    const SHOP_W = this.lay.shop.w;
    const lvl = S.upgrades[u.id];
    const maxed = lvl >= u.max;
    const price = cost(u, lvl);
    const can = !maxed && S.gems >= price;
    const CH = this.cardH;
    const big = CH > 100; // phones: bigger text
    const c = this.add.container(LIST_X + SHOP_W / 2, y + CH / 2);
    c.add(plate(this, 0, 0, SHOP_W - 20, CH, { tint: can ? 0x34507f : 0x1b2740, alpha: 1 }));
    if (can) c.add(this.add.graphics().lineStyle(2, 0xffc83d, 0.8).strokeRoundedRect(-SHOP_W / 2 + 11, -CH / 2 + 1, SHOP_W - 22, CH - 2, 10));
    const narrow = SHOP_W < 460;
    const br = narrow ? 24 : 30; // badge radius
    const ix = -SHOP_W / 2 + 18 + br;
    // one style for every icon: a white glyph on a round badge coloured by upgrade kind
    const badge = ICON_BADGE[u.id] ?? 0x5b7cfa;
    c.add(this.add.circle(ix, 2, br + 1, 0x0a0f1c, 0.6));
    c.add(this.add.circle(ix, 0, br, badge).setStrokeStyle(3, Phaser.Display.Color.IntegerToColor(badge).lighten(25).color));
    const glyph = (dx, dy, col) => {
      const im = this.add.image(ix + dx, dy, iconKey(u.id));
      im.setScale((br * 1.27) / Math.max(im.width, im.height)).setTint(col).setTintMode(Phaser.TintModes.FILL);
      return im;
    };
    c.add([glyph(0, 2, 0x0a0f1c).setAlpha(0.35), glyph(0, 0, 0xffffff)]);
    // narrow lists get a narrower Buy button; text shrinks to fit what is left
    const buyW = narrow ? 108 : SHOP_W < 500 ? 124 : 150;
    const buyX = SHOP_W / 2 - 14 - buyW / 2;
    const tx = ix + br + 14;
    const textW = buyX - buyW / 2 - 10 - tx;
    // name + level, then a plain summary ("+ Faster drilling"), then the numbers
    const row = big ? [-32, 2, 32] : [-27, 3, 29];
    const lvT = text(this, 0, row[0] + 1, maxed ? 'MAX' : `Lv ${lvl}`, big ? 20 : 17, maxed ? C.gold : C.dim).setOrigin(0, 0.5);
    const nameT = fit(text(this, tx, row[0], u.name, big ? 28 : 24, C.text).setOrigin(0, 0.5), textW - lvT.width - 10);
    lvT.x = tx + nameT.displayWidth + 8;
    c.add([nameT, lvT]);
    c.add(fit(text(this, tx, row[1], `+ ${u.summary}`, big ? 24 : 20, '#7cf0a8', { strokeThickness: 0 }).setOrigin(0, 0.5), textW));
    // the numbers: bigger and lighter on phones (Round-2 fix 20)
    c.add(fit(text(this, tx, row[2], this.effectText(u), big ? 23 : 18, '#d2def5', { strokeThickness: 0 }).setOrigin(0, 0.5), textW));
    c.buyX = buyX;
    if (isNew) {
      const tag = text(this, ix + 24, -34, 'NEW', 15, '#ffffff', { backgroundColor: '#e8453c', padding: { x: 5, y: 1 }, strokeThickness: 0 });
      c.add(tag);
      this.tweens.add({ targets: tag, scale: 1.15, duration: 400, yoyo: true, repeat: 5 });
    }
    if (!maxed) {
      // can't afford it yet: the price stays readable (gem in colour, no fade) with
      // "need N" under it, instead of a greyed-out button that looks broken (Round-2 fix 16)
      const bh = Math.max(58, tapSize());
      const by = can ? 0 : -8;
      const b = button(this, buyX, by, fmt(price), () => this.buy(u, c), { width: buyW, height: 58, size: 26, icon: 'gem-ui', color: can ? C.accent : 0x41557a, textColor: can ? '#1a1206' : '#e8f0ff' });
      b.setEnabled(can);
      if (!can) {
        b.setAlpha(1);
        c.add(text(this, buyX, by + bh / 2 + 12, `need ${fmt(price - S.gems)}`, 17, C.gold));
      }
      c.add(b);
      c.buyBtn = b;
      // first purchase tutorial
      if (u.id === 'drill' && lvl === 0 && can && S.stats.runs >= 1) {
        b.pulse(true);
        const arrow = text(this, buyX, -60, 'Buy! ▼', 22, C.gold);
        c.add(arrow);
        this.tweens.add({ targets: arrow, y: -54, duration: 400, yoyo: true, repeat: -1 });
      }
    }
    c.upgrade = u;
    return c;
  }

  buy(u, card) {
    if (this.drag?.moved || this.popup || this.busy) return;
    const S = this.S;
    const lvl = S.upgrades[u.id];
    const price = cost(u, lvl);
    if (lvl >= u.max || S.gems < price) {
      play('deny');
      return;
    }
    S.gems -= price;
    S.upgrades[u.id] = lvl + 1;
    writeSave();
    play('buy');
    this.cameras.main.shake(80, 2 / this.lay.W);
    // sparkle at the card (in the shop camera's space) and refresh
    const sx = card.x + (card.buyX ?? 0);
    const sy = card.y;
    const p = this.add.particles(0, 0, 'spark', { emitting: false, speed: { min: 120, max: 320 }, lifespan: 420, scale: { start: 0.8, end: 0 }, blendMode: 'ADD', tint: [0xffe066, 0xffffff, 0x6ff2ff], rotate: { min: 0, max: 360 } });
    p.explode(18, sx, sy);
    this.time.delayedCall(600, () => p.destroy());
    this.gemText.setText(fmt(S.gems));
    this.tweens.add({ targets: this.gemIcon, scale: 1.2, duration: 80, yoyo: true });
    this.renderCards();
    this.cards.find((c) => c.upgrade === u)?.setScale(1.04);
    this.tweens.add({ targets: this.cards.find((c) => c.upgrade === u), scale: 1, duration: 200, ease: 'Back.out' });
    this.scrollTo(this.scrollY);
    if (u.id === 'drill' && S.tutorial.step < 20) {
      S.tutorial.step = 20;
      this.digBtn.pulse(true);
    }
    if (u.id === 'drones' && lvl === 0) toast(this, 'Drones mine for you while you are away!', { y: 300, color: C.cyan });
  }

  // ------------------------------------------------------------------ dig / ads
  buildDig() {
    this.digBtn = button(this, this.lay.digX, this.lay.digY, 'DIG ▼', () => this.dig(), { width: 320, height: 96, size: 48 });
    if (this.S.stats.runs === 0 || this.S.tutorial.step >= 20) this.digBtn.pulse(true);
    // `on`, not `once`: a key pressed while a popup is open must not use the shortcut up
    if (this.S.stats.runs === 0) {
      // bigger and brighter (Round-2 fix 17), and "Tap" on touch screens
      const hint = text(this, this.lay.digX, this.lay.hintY, cg.isMobile || isTouch() ? 'Tap DIG to start' : 'Click DIG or press any key', 22, C.gold);
      this.tweens.add({ targets: hint, alpha: 0.6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.input.keyboard.on('keydown', (e) => !e.repeat && this.dig());
    } else {
      this.input.keyboard.on('keydown-ENTER', (e) => !e.repeat && this.dig());
      this.input.keyboard.on('keydown-SPACE', (e) => !e.repeat && this.dig());
    }
  }

  midgameAllowed() {
    const S = this.S;
    if (S.stats.runs < 3) return false;
    if (performance.now() - sessionStart < 180000) return false;
    if (Date.now() - (S.ads.lastAdAt || 0) < 180000) return false;
    if (S.ads.rewardedThisBreak) return false;
    return true;
  }

  async dig() {
    if (this.busy || this.popup) return;
    this.busy = true;
    const S = this.S;
    if (this.midgameAllowed()) {
      this.digBtn.setEnabled(false);
      const status = await cg.midgameAd({ onPause: () => this.game.pause(), onResume: () => this.game.resume() });
      if (status === 'finished') S.ads.lastAdAt = Date.now();
    }
    S.ads.rewardedThisBreak = false;
    writeSave();
    play('whoosh', { dur: 0.4 });
    this.tweens.add({ targets: this.pod, y: this.pod.y + 140, duration: 260, ease: 'Cubic.in', onComplete: () => this.scene.start('Mine') });
  }

  // ------------------------------------------------------------------ popups
  modal(w, h, build) {
    if (this.popup) return null;
    const layer = this.add.container(0, 0).setDepth(500);
    const { W: WIDTH, H: HEIGHT } = this.lay;
    // never wider or taller than the screen (callers size their content from w and h)
    w = Math.min(w, WIDTH - 24);
    h = Math.min(h, HEIGHT - 16);
    const shade = this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x05070f, 0.65).setOrigin(0).setInteractive();
    layer.add(shade);
    const box = this.add.container(WIDTH / 2, HEIGHT / 2);
    box.add(panel(this, 0, 0, w, h));
    layer.add(box);
    // The shop list has its own camera, drawn after the main one. Popups get a third
    // camera on top, so the shop stays visible (dimmed) behind them instead of blanking.
    const popCam = this.cameras.add(0, 0, WIDTH, HEIGHT); // added last, so drawn on top
    popCam.ignore(this.children.list.filter((o) => o !== layer));
    this.cameras.main.ignore(layer);
    this.shopCam.ignore(layer);
    this.shopCam.inputEnabled = false;
    this.popup = layer;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      // input is free at once (Round-2 fix 9: the first DIG click after a popup was eaten by
      // the fading shade); only the fade-out and the camera wait
      const off = (o) => (o.input && o.disableInteractive(), o.list?.forEach(off));
      off(layer);
      this.popup = null;
      this.shopCam.inputEnabled = true;
      this.tweens.add({ targets: box, scale: 0.85, alpha: 0, duration: 140 });
      this.tweens.add({ targets: shade, alpha: 0, duration: 140 });
      this.time.delayedCall(150, () => {
        layer.destroy();
        this.cameras.remove(popCam);
      });
    };
    build(box, close, w, h);
    // anything made before the popup (e.g. measured text) was hidden from popCam: undo that
    const show = (o) => ((o.cameraFilter &= ~popCam.id), o.list?.forEach(show));
    show(layer);
    box.setScale(0.8);
    this.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.out' });
    return layer;
  }

  showOffline(off) {
    play('chest');
    this.offlineOpen = off; // re-shown if the screen rotates before Collect
    // The gems were credited when the save loaded (see create); this popup only shows them.
    this.modal(560, 340, (box, close, w) => {
      box.add(fit(text(this, 0, -120, 'Welcome back!', 40, C.text), w - 40));
      box.add(text(this, 0, -70, `Your drones mined for ${fmtTime(off.seconds)}`, 22, C.dim, { wordWrap: { width: w - 48 } }));
      box.add(this.add.image(-90, 0, 'gem-ui').setScale(1.3));
      box.add(text(this, 30, 0, fmt(off.gems), 54, C.cyan));
      if (off.capped) box.add(text(this, 0, 50, 'Cargo full! Upgrade Drone Cargo to store more.', 18, C.gold, { wordWrap: { width: w - 48 } }));
      box.add(button(this, 0, 115, 'Collect', () => {
        this.offlineOpen = null;
        this.gemFountain();
        close();
      }, { width: 260 }));
    });
  }

  openDaily() {
    const d = dailyState();
    if (!d.unlocked || !d.available) return;
    const bh = Math.max(64, this.lay.tap);
    const h = 120 + 120 + 70 + bh + 60;
    this.modal(560, h, (box, close, w) => {
      const top = -h / 2;
      box.add(fit(text(this, 0, top + 44, 'Daily Supply Crate', 34, C.text), w - 120));
      // close (X), top right
      box.add(iconButton(this, w / 2 - 34, top + 34, 'ic-close', close, 48));
      for (let i = 0; i < 7; i++) {
        const on = i < d.streak;
        box.add(this.add.rectangle(-150 + i * 50, top + 88, 40, 12, on ? 0x2fd07a : 0x2a3b5c));
      }
      const sub = this.firstDaily ? 'New! A free crate every day: the streak grows it' : `Streak day ${d.streak}  ·  ×${d.mult}`;
      box.add(fit(text(this, 0, top + 112, sub, 20, this.firstDaily ? C.gold : C.dim), w - 40));
      this.firstDaily = false;
      const crate = this.add.image(-110, top + 196, 'crate').setScale(0.9);
      box.add(crate);
      this.tweens.add({ targets: crate, angle: { from: -4, to: 4 }, duration: 260, yoyo: true, repeat: -1, repeatDelay: 900, ease: 'Sine.inOut' });
      box.add(this.add.image(10, top + 196, 'gem-ui').setScale(1.1));
      box.add(text(this, 40, top + 196, fmt(d.gems), 50, C.cyan).setOrigin(0, 0.5));
      box.add(button(this, 0, top + 280 + bh / 2, 'Open', () => {
        const got = claimDaily();
        play('chest');
        this.gemFountain();
        this.gemText.setText(fmt(this.S.gems));
        fit(this.gemText, this.lay.gw - 90);
        toast(this, `+${fmt(got)} gems`, { y: this.lay.H * 0.4, color: C.cyan });
        this.renderCards();
        this.refreshDaily();
        close();
      }, { width: 260, height: bh, color: 0x2fd07a, textColor: '#06210f' }));
      box.add(fit(text(this, 0, top + 280 + bh + 30, 'Come back tomorrow to grow the streak!', 17, C.dim), w - 40));
    });
  }


  openSettings() {
    const S = this.S;
    const bh = Math.max(60, this.lay.tap);
    const short = this.lay.H < 560; // phones held sideways: no stats line, tighter rows
    const step = bh + (short ? 6 : 10);
    const rows = 4;
    const h = (short ? 60 : 72) + rows * step + bh + (short ? 24 : 70);
    this.modal(520, h, (box, close, w) => {
      let y = -h / 2 + (short ? 34 : 44);
      box.add(text(this, 0, y, 'Settings', short ? 30 : 36, C.text));
      y += (short ? 30 : 36) + bh / 2;
      const rw = w - 60;
      const add = (o) => (box.add(o), (y += step), o);
      add(switchRow(this, 0, y, rw, bh, 'Music', () => S.settings.music !== false, (v) => {
        S.settings.music = v;
        setMusicEnabled(v);
        writeSave();
      }, muteNote));
      add(switchRow(this, 0, y, rw, bh, 'Auto-drill (tap ↓ to dig)', () => S.settings.autoDrill !== false, (v) => {
        S.settings.autoDrill = v;
        writeSave();
      }));
      add(segmentRow(this, 0, y, rw, bh, 'Screen shake', ['Off', '50%', '100%'], () => Math.round((S.settings.shake ?? 1) * 2), (i) => {
        S.settings.shake = i / 2;
        writeSave();
      }));
      add(switchRow(this, 0, y, rw, bh, 'Flashes', () => S.settings.flashes !== false, (v) => {
        S.settings.flashes = v;
        writeSave();
      }));
      // Credits and Close share the last row
      y += 6;
      const half = (rw - 12) / 2;
      box.add(button(this, -half / 2 - 6, y, 'Credits', () => {
        close();
        this.time.delayedCall(200, () => this.openCredits());
      }, { width: half, height: bh, size: 24, color: 0x2a3b5c, textColor: '#e8f0ff' }));
      box.add(button(this, half / 2 + 6, y, 'Close', close, { width: half, height: bh, size: 24 }));
      y += bh / 2 + 26;
      if (!short) box.add(fit(text(this, 0, y, `Runs ${S.stats.runs} · Blocks ${fmt(S.stats.blocks)} · Lifetime ${fmt(S.lifetimeGems)} gems`, 17, C.dim), w - 40));
    });
  }

  openCredits() {
    const L = this.lay;
    const w = Math.min(920, L.W - 24);
    const sections = [
      ['Game', ['Design & code: aiwilltakeourjobs']],
      ['Music', ['Kevin MacLeod (incompetech.com)', '"Funk Game Loop", "Mining by Moonlight"', 'Licensed CC BY 4.0', 'creativecommons.org/licenses/by/4.0/']],
      ['Font', ['Lilita One by Juan Montoreano', 'SIL Open Font License 1.1']],
      ['Art, UI and sound', ['Kenney (kenney.nl), CC0', 'Voxel Pack · Particle Pack', 'Smoke Particles · UI Pack: Sci-fi', 'Space Shooter Remastered · Game Icons', 'Impact, Interface, Digital Audio', 'and Sci-fi Sounds']],
      ['Made in code', ['Drill pod, icons, crate, drill hum']],
    ];
    // two columns on wide screens, one otherwise; each section: a gold heading, then lines
    const cols = w >= 760 ? [sections.slice(0, 3), sections.slice(3)] : [sections];
    const colW = (w - 60) / cols.length;
    const body = this.add.container(0, 0);
    let bodyH = 0;
    cols.forEach((list, ci) => {
      const x = -((cols.length - 1) * colW) / 2 + ci * colW;
      let y = 0;
      for (const [head, items] of list) {
        body.add(text(this, x, y + 12, head.toUpperCase(), 18, C.gold));
        y += 32;
        for (const it of items) {
          body.add(fit(text(this, x, y + 11, it, 19, C.text, { strokeThickness: 0 }), colW - 16));
          y += 26;
        }
        y += 14;
      }
      bodyH = Math.max(bodyH, y - 14);
    });
    const bh = Math.max(60, L.tap);
    const chrome = 72 + 16 + bh + 30; // title, gap, Close, margins
    const h = Math.min(L.H - 16, bodyH + chrome);
    const k = Math.min(1, (h - chrome) / bodyH); // very short screens only
    body.setScale(k);
    this.modal(w, h, (box, close) => {
      box.add(text(this, 0, -h / 2 + 40, 'Credits', 36, C.text));
      body.y = -h / 2 + 72;
      box.add(body);
      box.add(button(this, 0, h / 2 - 22 - bh / 2, 'Close', close, { width: 220, height: bh }));
    });
  }


  gemFountain() {
    const p = this.add.particles(0, 0, 'gem-ui', { emitting: false, speed: { min: 200, max: 480 }, angle: { min: 230, max: 310 }, gravityY: 900, lifespan: 900, scale: { start: 0.7, end: 0.3 }, rotate: { min: 0, max: 360 } }).setDepth(600);
    p.explode(24, this.lay.W / 2, this.lay.H / 2);
    this.shopCam.ignore(p);
    this.time.delayedCall(1000, () => p.destroy());
  }
}
