import Phaser from 'phaser';
import cg from '@cg';
import { C } from '../config.js';
import { UPGRADES, cost } from '../data/balance.js';
import { getSave, writeSave, addGems, recordRun } from '../save.js';
import { fmt } from '../format.js';
import { play } from '../sfx.js';
import { text, panel, button } from '../ui.js';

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
    recordRun(r.activeSec, r.gems);
    writeSave();
    this.busy = false;

    const WIDTH = this.scale.width;
    const HEIGHT = this.scale.height;
    const shade = this.add.rectangle(0, 0, 1280, 1600, 0x05070f, 0.6).setOrigin(0).setInteractive();
    const cx = WIDTH / 2;
    const box = this.add.container(cx, HEIGHT / 2 + 30);
    this.box = box;
    // rotate / resize: keep the card centred (recordRun above must not run twice)
    const relayout = () => {
      this.tweens.killTweensOf(box);
      box.setPosition(this.scale.width / 2, this.scale.height / 2).setAlpha(1);
      shade.setInteractive();
    };
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    box.add(panel(this, 0, 0, 560, 520));
    const title = r.reason === 'recall' ? 'Recalled' : r.reason === 'fuel' ? 'Out of fuel' : 'Run over';
    box.add(text(this, 0, -220, title, 30, C.dim));
    box.add(text(this, 0, -170, `${r.depth} m`, 72, C.text));
    if (r.newBest) {
      const stamp = text(this, 190, -190, 'NEW\nBEST!', 30, C.gold).setAngle(14).setScale(3).setAlpha(0);
      box.add(stamp);
      this.tweens.add({ targets: stamp, scale: 1, alpha: 1, delay: 450, duration: 260, ease: 'Back.out', onStart: () => play('chest') });
    }
    const rows = [['Gems mined', r.gems]];
    if (r.droneGems >= 1) rows.push(['Drone gems', r.droneGems]);
    rows.forEach(([k, v], i) => {
      box.add(text(this, -200, -95 + i * 40, k, 24, C.dim).setOrigin(0, 0.5));
      box.add(text(this, 200, -95 + i * 40, `+${fmt(v)}`, 26, C.cyan).setOrigin(1, 0.5));
    });
    box.add(text(this, 0, -14, `Blocks ${r.blocks}   ·   Overdrives ${r.overdrives}`, 20, C.dim));
    box.add(this.add.image(-70, 44, 'gem-ui').setScale(1.1));
    this.totalText = text(this, 30, 44, '0', 48, C.cyan);
    box.add(this.totalText);
    this.shown = 0;
    this.tweens.addCounter({
      from: 0,
      to: r.total,
      duration: 800,
      ease: 'Cubic.out',
      onUpdate: (tw) => {
        const v = tw.getValue();
        if (Math.floor(v / Math.max(1, r.total / 12)) !== Math.floor(this.shown / Math.max(1, r.total / 12))) play('tick', { rate: 1.5 });
        this.shown = v;
        this.totalText.setText(fmt(v));
      },
      onComplete: () => play('buy'),
    });

    this.msg = text(this, 0, 196, '', 18, C.dim);
    box.add(this.msg);
    this.collectBtn = button(this, 0, 120, 'Collect', () => this.close(), { width: 300 });
    box.add(this.collectBtn);
    if (this.rewardEligible(S)) {
      S.ads.lastRewardOfferRun = S.stats.runs;
      writeSave();
      this.doubleBtn = button(this, 0, 196, '▶  2× Gems', () => this.doubleGems(), { width: 300, height: 58, size: 24, color: 0x7b5cff, textColor: '#ffffff' });
      box.add(this.doubleBtn);
      this.msg.y = 244;
    }
    box.y += 40;
    box.alpha = 0;
    this.tweens.add({ targets: box, y: HEIGHT / 2, alpha: 1, duration: 260, ease: 'Back.out' });
    this.input.keyboard.once('keydown-ENTER', () => this.close());
    this.input.keyboard.once('keydown-SPACE', () => this.close());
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
      const stamp = text(this, this.box.x + 170, this.box.y + 40, '×2', 56, C.gold).setScale(3).setAlpha(0);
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
