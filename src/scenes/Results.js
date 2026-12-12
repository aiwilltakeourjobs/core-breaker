import Phaser from 'phaser';
import cg from '@cg';
import { C, tapSize } from '../config.js';
import { UPGRADES, cost } from '../data/balance.js';
import { getSave, writeSave, addGems, recordRun } from '../save.js';
import { fmt } from '../format.js';
import { rankLine } from '../rank.js';
import { play } from '../sfx.js';
import { text, panel, button, fit } from '../ui.js';

// Results: overlay after a run (a natural break). Gems are already banked by
// the Mine scene; the optional rewarded ad adds the haul a second time.
export class ResultsScene extends Phaser.Scene {
  constructor() {
    super('Results');
  }

  init(result) {
    this.r = result;
  }

  create() {
    cg.gameplayStop();
    const S = getSave();
    const r = this.r;
    recordRun(r.activeSec, r.total - (r.droneGems || 0)); // everything the player dug
    writeSave();
    this.busy = false;

    const WIDTH = this.scale.width;
    const HEIGHT = this.scale.height;
    const shade = this.add.rectangle(0, 0, 1800, 1600, 0x05070f, 0.6).setOrigin(0).setInteractive();
    const bw = (this.bw = Math.min(560, WIDTH - 24));
    const ex = bw / 2 - 44; // row edges
    const offer = this.rewardEligible(S);

    // One centred stack, sized to its content: title, depth, where the gems came from,
    // the total, the run stats, then the buttons.
    const rows = (r.breakdown || []).slice(0, 5);
    const rowH = 32;
    let y = 0;
    const at = (h) => {
      const v = y + h / 2;
      y += h;
      return v;
    };
    const items = [];
    const titleText = r.reason === 'recall' ? 'Recalled' : r.reason === 'fuel' ? 'Out of fuel' : 'Run over';
    const yTitle = at(64);
    const yDepth = at(72);
    const yRank = at(30);
    const yRows = y + 8;
    y += 8 + Math.max(1, rows.length) * rowH + 10; // "No gems this time" takes a row too
    const yLine = at(8);
    const yTotal = at(76);
    const yStats = at(30);
    const yHelp = at(28);
    y += 14;
    // buttons: on short screens the card is scaled down, so they grow to stay fingertip-sized
    const k0 = Math.min(1, (HEIGHT - 16) / (y + 200));
    const bh = Math.max(72, Math.ceil(tapSize() / k0));
    const side = offer && bw >= 520;
    const half = (bw - 60) / 2;
    const yBtn = at(bh);
    let yDouble = yBtn;
    if (offer && !side) yDouble = at(bh + 10) + 5;
    const yMsg = at(offer ? 52 : 40); // the 2x note can take two lines
    const boxH = y + 10;
    const k = Math.min(1, (HEIGHT - 16) / boxH);
    const top = -boxH / 2;

    const box = this.add.container(WIDTH / 2, HEIGHT / 2 + 30).setScale(k);
    this.box = box;
    const relayout = () => {
      this.tweens.killTweensOf(box);
      box.setPosition(this.scale.width / 2, this.scale.height / 2).setAlpha(1).setScale(Math.min(1, (this.scale.height - 16) / boxH));
      shade.setInteractive();
    };
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    box.add(panel(this, 0, 0, bw, boxH));
    box.add(text(this, 0, top + yTitle, titleText, 34, C.text));
    box.add(text(this, 0, top + yDepth, `${r.depth} m`, 64, C.gold));
    if (r.newBest) {
      const stamp = text(this, bw / 2 - 86, top + yDepth - 10, 'NEW\nBEST!', 26, C.gold).setAngle(14).setScale(3).setAlpha(0);
      box.add(stamp);
      this.tweens.add({ targets: stamp, scale: 1, alpha: 1, delay: 450, duration: 260, ease: 'Back.out', onStart: () => play('chest') });
    }
    box.add(fit(text(this, 0, top + yRank, rankLine(Math.max(S.bestDepth, r.depth), !!S.core), 20, S.core ? C.gold : '#ff9ae8'), bw - 40));
    rows.forEach((row, i) => {
      const ry = top + yRows + i * rowH + rowH / 2;
      const what = row.unit ? `${row.label} (${row.n} ${row.unit})` : row.n ? `${row.label} ×${row.n}` : row.label;
      box.add(fit(text(this, -ex, ry, what, 22, C.dim).setOrigin(0, 0.5), bw - 200));
      box.add(text(this, ex, ry, `+${fmt(row.gems)}`, 24, C.cyan).setOrigin(1, 0.5));
    });
    if (!rows.length) box.add(text(this, 0, top + yRows + rowH / 2, 'No gems this time', 22, C.dim));
    box.add(this.add.rectangle(0, top + yLine, bw - 60, 2, 0xffffff, 0.15));
    box.add(this.add.image(-60, top + yTotal, 'gem-ui').setScale(1.2));
    this.totalText = text(this, 30, top + yTotal, '0', 56, C.cyan);
    box.add(this.totalText);
    box.add(fit(text(this, 0, top + yStats, `Blocks ${r.blocks}   ·   Overdrives ${r.overdrives}`, 20, C.text), bw - 40));
    box.add(fit(text(this, 0, top + yHelp, 'Break blocks back to back for Overdrive', 20, C.dim), bw - 40));
    this.shown = 0;
    this.tweens.addCounter({
      from: 0,
      to: r.total,
      duration: 800,
      ease: 'Cubic.out',
      onUpdate: (tw) => {
        const v = Math.round(tw.getValue());
        if (Math.floor(v / Math.max(1, r.total / 12)) !== Math.floor(this.shown / Math.max(1, r.total / 12))) play('tick', { rate: 1.5 });
        this.shown = v;
        this.totalText.setText(fmt(v));
      },
      onComplete: () => (this.totalText.setText(fmt(r.total)), play('buy')),
    });

    // when 2x shows up, say why it's there (it never does on run 1, and only every few runs)
    const why = offer ? 'A short ad doubles this run. Offered after a new best or a big haul.' : '';
    this.msg = text(this, 0, top + yMsg, why, 18, C.dim, { wordWrap: { width: bw - 40 } });
    box.add(this.msg);
    this.collectBtn = button(this, side ? -half / 2 - 5 : 0, top + yBtn, 'Collect', () => this.close(), { width: side ? half : Math.min(300, bw - 60), height: bh });
    box.add(this.collectBtn);
    if (offer) {
      S.ads.lastRewardOfferRun = S.stats.runs;
      writeSave();
      this.doubleBtn = button(this, side ? half / 2 + 5 : 0, top + yDouble, '▶  2× Gems', () => this.doubleGems(), { width: side ? half : Math.min(300, bw - 60), height: bh, size: 24, color: 0x7b5cff, textColor: '#ffffff' });
      box.add(this.doubleBtn);
    }
    this.totalY = top + yTotal;
    box.y += 40;
    box.alpha = 0;
    this.tweens.add({ targets: box, y: HEIGHT / 2, alpha: 1, duration: 260, ease: 'Back.out' });
    // `on`, not `once`: a press during the rewarded ad (busy) must not use the shortcut up
    this.input.keyboard.on('keydown-ENTER', (e) => !e.repeat && this.close());
    this.input.keyboard.on('keydown-SPACE', (e) => !e.repeat && this.close());
    if (cg.env !== 'crazygames') window.cgDebug = { ...window.cgDebug, results: this };
  }

  // Rewarded 2x: never on the first run, only for a worthwhile haul, at most every 3rd run.
  rewardEligible(S) {
    if (!cg.adsAvailable || cg.env === 'disabled') return false;
    if (S.stats.runs < 2) return false;
    if (S.stats.runs - S.ads.lastRewardOfferRun < 3) return false;
    const before = S.gems - this.r.total;
    const nextCosts = UPGRADES.filter((u) => S.bestDepth >= u.unlock && S.upgrades[u.id] < u.max)
      .map((u) => cost(u, S.upgrades[u.id]))
      .filter((c) => c > before);
    const target = nextCosts.length ? Math.min(...nextCosts) : Infinity;
    return this.r.newBest || this.r.total >= 0.4 * target;
  }

  async doubleGems() {
    if (this.busy) return;
    this.busy = true;
    this.collectBtn.setEnabled(false);
    this.doubleBtn.setEnabled(false);
    const ok = await cg.rewardedAd({ onPause: () => this.game.pause(), onResume: () => this.game.resume() });
    this.busy = false;
    this.collectBtn.setEnabled(true);
    this.doubleBtn.setVisible(false);
    const S = getSave();
    if (ok) {
      addGems(this.r.total);
      S.stats.rewardedWatched++;
      S.ads.lastAdAt = Date.now();
      S.ads.rewardedThisBreak = true;
      writeSave();
      this.totalText.setText(fmt(this.r.total * 2));
      const stamp = text(this, Math.min(170, this.bw / 2 - 60), this.totalY, '×2', 56, C.gold).setScale(3).setAlpha(0);
      this.box.add(stamp);
      this.tweens.add({ targets: stamp, scale: 1, alpha: 1, duration: 240, ease: 'Back.out' });
      play('chest');
      this.msg.setText('Doubled! Thanks for watching.');
    } else {
      this.msg.setText('Ad unavailable, so your gems are collected as normal.');
    }
  }

  close() {
    if (this.busy) return;
    this.busy = true;
    this.scene.stop('Mine');
    this.scene.start('Base', { fromRun: this.r });
  }
}
