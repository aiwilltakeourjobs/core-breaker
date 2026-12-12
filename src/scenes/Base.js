import Phaser from 'phaser';
import cg from '@cg';
import { C, tapSize } from '../config.js';
import { UPGRADES, cost, fx, droneShare } from '../data/balance.js';
import { getSave, writeSave, takeOffline, dailyState, claimDaily, addGems } from '../save.js';
import { fmt, fmtTime } from '../format.js';
import { play } from '../sfx.js';
import { text, panel, plate, button, iconButton, soundToggle, toast, fit, switchRow, segmentRow } from '../ui.js';
import { isMuted } from '../sound.js';
import { playMusic, setMusicEnabled } from '../music.js';
import { iconKey } from '../textures.js';
import { depthGauge } from '../gauge.js';
import { CORE_DEPTH } from '../data/balance.js';

const LIST_X = 6000; // the shop list lives off-screen, seen through its own camera
const PAD = 16;
const CARD_H = 92;
const RIG_H = 204; // rig height above the ground at scale 1
const clamp = Phaser.Math.Clamp;

// The surface lays out from the game size (480–1730 wide, see config.viewSize).
// Landscape: HUD and rig on the left, upgrades on the right.
// Portrait: HUD, rig and DIG on top, upgrades in a scrollable panel below.
// The rig is scenery, so it scales down to fit; text and buttons never do.
function layoutFor(W, H, S) {
  const tap = tapSize();
  const icon = Math.max(64, tap);
  const daily = S.stats.runs >= 3;
  const drones = S.upgrades.drones > 0;
  const title = true; // the logo stays on the base screen (Round-1 fix 6)
  const L = { W, H, tap, icon, portrait: H > W, daily, drones, title };

  if (L.portrait) {
    const top = clamp(H - 380, 545, 680); // the shop panel starts here
    L.digY = top - 78;
    L.hintY = top - 14;
    L.groundY = top - 156;
    L.icons = [
      { x: W - PAD - icon / 2, y: PAD + icon / 2 },
      { x: W - PAD - icon * 1.5 - 10, y: PAD + icon / 2 },
    ];
    L.gw = Math.min(300, W - 2 * PAD - 2 * icon - 22);
    L.dailyBtn = { x: W - PAD - 85, y: PAD + icon + 8 + Math.max(58, tap) / 2, w: 170 };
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
    L.dailyBtn = { x: PAD + 85, y: 150 + Math.max(58, tap) / 2, w: 170 };
    L.shopPanel = { cx: W - 8 - shopW / 2, cy: H / 2, w: shopW, h: H - 16 };
    L.shopTitleY = 52;
    L.shopSubY = 84;
    L.shop = { x: W - 8 - shopW + 16, y: 104, w: shopW - 40, h: H - 120 };
  }
  // HUD rows (gems, best depth, daily, drone income), then what is left for the rig
  L.gemsY = 51;
  L.bestY = 120; // best depth + the compact road-to-the-core strip (56 tall)
  // portrait: the Daily button sits on the best-depth row, so that plate gives way
  L.bestW = L.portrait && daily ? Math.min(L.gw, L.dailyBtn.x - L.dailyBtn.w / 2 - 10 - PAD) : L.gw;
  const dailyBottom = daily ? L.dailyBtn.y + Math.max(58, tap) / 2 : 0;
  L.dronesY = Math.max(148, dailyBottom) + 22;
  L.hudBottom = drones ? L.dronesY + 14 : Math.max(148, dailyBottom);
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
  L.digX = clamp(L.rigX, 168, L.areaW - 168);
  // title: the biggest of: above the rig, under the HUD on the left (landscape), or in the
  // gap between the HUD plates and the icons
  if (title) {
    const fitIn = (x, y0, y1, w) => ({ x, y: (y0 + y1) / 2, scale: Math.min(1, (y1 - y0) / 116, w / 320) });
    const iconsLeft = Math.min(...L.icons.map((i) => i.x)) - icon / 2 - 12;
    const left = PAD + L.gw + 12;
    const spots = [fitIn(L.rigX, L.hudBottom + 8, L.beamTop - 8, L.areaW - 2 * PAD), fitIn((left + iconsLeft) / 2, PAD, L.hudBottom, iconsLeft - left)];
    if (!L.portrait) spots.push(fitIn(PAD + L.gw / 2, L.hudBottom + 8, L.groundY - 8, L.gw));
    const best = spots.reduce((a, b) => (b.scale > a.scale ? b : a));
    L.titlePos = best.scale >= 0.42 ? best : null;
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
    plate(this, PAD + L.bestW / 2, L.bestY, L.bestW, 56);
    const bestLabel = S.core ? `★ Core reached · Best ${fmt(S.bestDepth)} m` : `Best ${fmt(S.bestDepth)} m  ·  Core ${CORE_DEPTH} m`;
    fit(text(this, PAD + L.bestW / 2, L.bestY - 11, bestLabel, 20, C.gold), L.bestW - 20);
    depthGauge(this, { x: PAD + 14, y: L.bestY + 10, len: L.bestW - 44, vertical: false, labels: false, best: S.bestDepth, thick: 8 }).setDepth(S.bestDepth);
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
    this.dailyBtn.setVisible(d.unlocked);
    if (!d.unlocked) return;
    if (d.available) {
      this.dailyBtn.setLabel(`Daily ×${d.mult}`).setEnabled(true).pulse(true);
    } else {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      this.dailyBtn.setLabel(fmtTime((tomorrow - now) / 1000)).setEnabled(true).pulse(false);
      this.dailyBtn.setAlpha(0.6);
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
    // leave room above the first card for the first-purchase hint
    const tutorial = S.upgrades.drill === 0 && S.stats.runs >= 1;
    let y = tutorial ? 40 : 8;
    for (const u of shown) {
      const card = this.makeCard(u, y, !seen.has(u.id) && S.stats.runs > 0 && u.unlock > 0);
      this.cards.push(card);
      y += CARD_H + 8;
    }
    if (nextLocked) {
      const SHOP_W = this.lay.shop.w;
      const c = this.add.container(LIST_X + SHOP_W / 2, y + CARD_H / 2);
      const g = plate(this, 0, 0, SHOP_W - 20, CARD_H, { tint: 0x121a2e, alpha: 0.8 });
      c.add([g, fit(text(this, 0, 0, `🔒  New upgrade at ${nextLocked.unlock} m`, 22, C.dim), SHOP_W - 50)]);
      this.cards.push(c);
      y += CARD_H + 8;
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
      case 'magnet': return `Radius ${fx.magnetRadius(L)} → ${fx.magnetRadius(n)} tiles`;
      case 'drones': return `Drones ${L.drones} → ${n.drones}`;
      case 'elevator': return `Start at ${pct(fx.liftPct(L))} → ${pct(fx.liftPct(n))} of best`;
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
    const c = this.add.container(LIST_X + SHOP_W / 2, y + CARD_H / 2);
    c.add(plate(this, 0, 0, SHOP_W - 20, CARD_H, { tint: can ? 0x34507f : 0x1b2740, alpha: 1 }));
    if (can) c.add(this.add.graphics().lineStyle(2, 0xffc83d, 0.8).strokeRoundedRect(-SHOP_W / 2 + 11, -CARD_H / 2 + 1, SHOP_W - 22, CARD_H - 2, 10));
    const ix = -SHOP_W / 2 + 54;
    c.add(plate(this, ix, 0, 64, 64, { tint: 0x0f1628, alpha: 0.85, key: 'ui-panel-notch' }));
    let key = iconKey(u.id);
    if (u.id === 'drill') key = ['pick_bronze', 'pick_iron', 'pick_silver', 'pick_gold', 'pick_diamond'][Math.min(4, Math.floor(lvl / 10))];
    c.add(this.add.image(ix, 0, key).setDisplaySize(52, 52));
    // narrow lists get a narrower Buy button; text shrinks to fit what is left
    const buyW = SHOP_W < 500 ? 124 : 150;
    const buyX = SHOP_W / 2 - 14 - buyW / 2;
    const tx = -SHOP_W / 2 + 100;
    const textW = buyX - buyW / 2 - 10 - tx;
    const lvT = text(this, 0, -21, maxed ? 'MAX' : `Lv ${lvl}`, 17, maxed ? C.gold : C.dim).setOrigin(0, 0.5);
    const nameT = fit(text(this, tx, -22, u.name, 24, C.text).setOrigin(0, 0.5), textW - lvT.width - 10);
    lvT.x = tx + nameT.displayWidth + 8;
    c.add([nameT, lvT]);
    c.add(fit(text(this, tx, 12, this.effectText(u), 17, '#b9c8e8', { strokeThickness: 0 }).setOrigin(0, 0.5), textW));
    c.add(fit(text(this, tx, 34, u.desc, 15, C.dim, { strokeThickness: 0 }).setOrigin(0, 0.5), textW));
    c.buyX = buyX;
    if (isNew) {
      const tag = text(this, ix + 24, -34, 'NEW', 15, '#ffffff', { backgroundColor: '#e8453c', padding: { x: 5, y: 1 }, strokeThickness: 0 });
      c.add(tag);
      this.tweens.add({ targets: tag, scale: 1.15, duration: 400, yoyo: true, repeat: 5 });
    }
    if (!maxed) {
      const b = button(this, buyX, 0, fmt(price), () => this.buy(u, c), { width: buyW, height: 58, size: 26, icon: 'gem-ui', color: can ? C.accent : 0x3a4a66, textColor: can ? '#1a1206' : '#93a4c3' });
      b.setEnabled(can);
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
      text(this, this.lay.digX, this.lay.hintY, cg.isMobile ? 'Tap DIG to start' : 'Click DIG or press any key', 18, C.text);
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
    const close = () => {
      this.tweens.add({ targets: box, scale: 0.85, alpha: 0, duration: 140, onComplete: () => layer.destroy() });
      this.time.delayedCall(150, () => {
        this.popup = null;
        this.cameras.remove(popCam);
        this.shopCam.inputEnabled = true;
      });
    };
    build(box, close, w, h);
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
    if (!d.unlocked) return;
    this.modal(560, 380, (box, close, w) => {
      box.add(fit(text(this, 0, -145, 'Daily Supply Crate', 36, C.text), w - 40));
      for (let i = 0; i < 7; i++) {
        const on = i < d.streak;
        box.add(this.add.rectangle(-150 + i * 50, -95, 40, 14, on ? 0x2fd07a : 0x2a3b5c));
      }
      box.add(text(this, 0, -66, `Streak day ${d.streak}  ·  ×${d.mult}`, 20, C.dim));
      box.add(this.add.image(-90, 0, 'gem-ui').setScale(1.3));
      box.add(text(this, 30, 0, fmt(d.gems), 54, C.cyan));
      if (d.available) {
        box.add(button(this, 0, 110, 'Open', () => {
          const got = claimDaily();
          play('chest');
          this.gemFountain();
          this.gemText.setText(fmt(this.S.gems));
          fit(this.gemText, this.lay.gw - 90);
          toast(this, `+${fmt(got)} gems`, { y: this.lay.H * 0.4, color: C.cyan });
          this.renderCards();
          this.refreshDaily();
          close();
        }, { width: 260, color: 0x2fd07a, textColor: '#06210f' }));
        box.add(fit(text(this, 0, 166, 'Come back tomorrow to grow the streak!', 17, C.dim), w - 40));
      } else {
        box.add(fit(text(this, 0, 70, 'Already opened today. Come back tomorrow!', 20, C.gold), w - 40));
        box.add(button(this, 0, 140, 'OK', close, { width: 200, height: 60 }));
      }
    });
  }

  openSettings() {
    const S = this.S;
    const bh = Math.max(60, this.lay.tap);
    const step = bh + 10;
    const rows = 4;
    const h = 72 + rows * step + bh + 70;
    this.modal(520, h, (box, close, w) => {
      let y = -h / 2 + 44;
      box.add(text(this, 0, y, 'Settings', 36, C.text));
      y += 36 + bh / 2;
      const rw = w - 60;
      const add = (o) => (box.add(o), (y += step), o);
      add(switchRow(this, 0, y, rw, bh, 'Music', () => S.settings.music !== false, (v) => {
        S.settings.music = v;
        setMusicEnabled(v);
        writeSave();
      }, () => (isMuted() ? 'Sound off' : '')));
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
      box.add(fit(text(this, 0, y, `Runs ${S.stats.runs} · Blocks ${fmt(S.stats.blocks)} · Lifetime ${fmt(S.lifetimeGems)} gems`, 17, C.dim), w - 40));
    });
  }

  openCredits() {
    const L = this.lay;
    const w = Math.min(900, L.W - 24);
    const lines = [
      'Game design & code: aiwilltakeourjobs',
      '',
      'Music by Kevin MacLeod (incompetech.com)',
      '"Funk Game Loop" and "Mining by Moonlight"',
      'Licensed under Creative Commons: By Attribution 4.0',
      'creativecommons.org/licenses/by/4.0/',
      '',
      'Art, UI and sound by Kenney (kenney.nl), CC0:',
      'Voxel Pack, Particle Pack, Smoke Particles, Space Shooter Remastered, UI Pack: Sci-fi,',
      'Game Icons, Impact Sounds, Interface Sounds, Digital Audio, Sci-fi Sounds',
      '',
      'Font: Lilita One by Juan Montoreano, SIL Open Font License 1.1',
      'Drill pod, upgrade icons and drill hum: made in code',
    ];
    const bh = Math.max(60, L.tap);
    const chrome = 72 + bh + 34; // title + Close + margins
    // short screens: drop the blank lines rather than shrink the text
    const short = L.H < 620;
    const body = text(this, 0, 0, (short ? lines.filter(Boolean) : lines).join('\n'), 19, C.text, { lineSpacing: short ? 3 : 6, strokeThickness: 0, wordWrap: { width: w - 60 } });
    const h = Math.min(L.H - 16, body.height + chrome);
    if (body.height > h - chrome) body.setScale((h - chrome) / body.height); // very short screens only
    this.modal(w, h, (box, close) => {
      box.add(text(this, 0, -h / 2 + 40, 'Credits', 36, C.text));
      body.y = -h / 2 + 72 + body.displayHeight / 2;
      box.add(body);
      box.add(button(this, 0, h / 2 - 24 - bh / 2, 'Close', close, { width: 220, height: bh }));
    });
  }

  gemFountain() {
    const p = this.add.particles(0, 0, 'gem-ui', { emitting: false, speed: { min: 200, max: 480 }, angle: { min: 230, max: 310 }, gravityY: 900, lifespan: 900, scale: { start: 0.7, end: 0.3 }, rotate: { min: 0, max: 360 } }).setDepth(600);
    p.explode(24, this.lay.W / 2, this.lay.H / 2);
    this.shopCam.ignore(p);
    this.time.delayedCall(1000, () => p.destroy());
  }
}
