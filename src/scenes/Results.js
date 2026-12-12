import Phaser from 'phaser';
import cg from '@cg';
import { C, tapSize } from '../config.js';
import { UPGRADES, cost } from '../data/balance.js';
import { getSave, writeSave, addGems, recordRun } from '../save.js';
import { fmt } from '../format.js';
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
    recordRun(r.activeSec, r.gems);
    writeSave();
    this.busy = false;

    const WIDTH = this.scale.width;
    const HEIGHT = this.scale.height;
    const shade = this.add.rectangle(0, 0, 1800, 1600, 0x05070f, 0.6).setOrigin(0).setInteractive();
    const cx = WIDTH / 2;
    const bw = (this.bw = Math.min(560, WIDTH - 24)); // card width; its height (520) is scaled to fit short screens
    const fitScale = () => Math.min(1, (this.scale.height - 16) / 530);
    const box = this.add.container(cx, HEIGHT / 2 + 30).setScale(fitScale());
    this.box = box;
    // rotate / resize: keep the card centred (recordRun above must not run twice)
    const relayout = () => {
      this.tweens.killTweensOf(box);
      box.setPosition(this.scale.width / 2, this.scale.height / 2).setAlpha(1).setScale(fitScale());
      shade.setInteractive();
    };
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    box.add(panel(this, 0, 0, bw, 520));
    const ex = bw / 2 - 40; // row edges
    const title = r.reason === 'recall' ? 'Recalled' : r.reason === 'fuel' ? 'Out of fuel' : 'Run over';
    box.add(text(this, 0, -220, title, 30, C.dim));
    box.add(text(this, 0, -170, `${r.depth} m`, 72, C.text));
    if (r.newBest) {
      const stamp = text(this, bw / 2 - 90, -190, 'NEW\nBEST!', 30, C.gold).setAngle(14).setScale(3).setAlpha(0);
      box.add(stamp);
      this.tweens.add({ targets: stamp, scale: 1, alpha: 1, delay: 450, duration: 260, ease: 'Back.out', onStart: () => play('chest') });
    }
    const rows = [['Gems mined', r.gems]];
    if (r.droneGems >= 1) rows.push(['Drone gems', r.droneGems]);
    rows.forEach(([k, v], i) => {
      box.add(text(this, -ex, -95 + i * 40, k, 24, C.dim).setOrigin(0, 0.5));
      box.add(text(this, ex, -95 + i * 40, `+${fmt(v)}`, 26, C.cyan).setOrigin(1, 0.5));
    });
    box.add(fit(text(this, 0, -14, `Blocks ${r.blocks}   ·   Overdrives ${r.overdrives}`, 20, C.dim), bw - 40));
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

    this.msg = text(this, 0, 196, '', 18, C.dim, { wordWrap: { width: bw - 40 } });
    box.add(this.msg);
    // On short screens the card is scaled down: buttons grow to stay fingertip-sized,
    // and Collect and 2× sit side by side.
    const bh = Math.ceil(tapSize() / fitScale());
    const offer = this.rewardEligible(S);
    const side = offer && fitScale() < 1 && bw >= 520;
    const half = (bw - 60) / 2;
    this.collectBtn = button(this, side ? -half / 2 - 5 : 0, side ? 130 : 116, 'Collect', () => this.close(), { width: side ? half : Math.min(300, bw - 60), height: Math.max(72, bh) });
    box.add(this.collectBtn);
    if (offer) {
      S.ads.lastRewardOfferRun = S.stats.runs;
      writeSave();
      const dh = side ? Math.max(72, bh) : Math.max(58, bh);
      this.doubleBtn = button(this, side ? half / 2 + 5 : 0, side ? 130 : 116 + Math.max(72, bh) / 2 + 8 + dh / 2, '▶  2× Gems', () => this.doubleGems(), { width: side ? half : Math.min(300, bw - 60), height: dh, size: 24, color: 0x7b5cff, textColor: '#ffffff' });
      box.add(this.doubleBtn);
      this.msg.y = side ? 210 : this.doubleBtn.y + dh / 2 + 18;
    }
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
      const stamp = text(this, Math.min(170, this.bw / 2 - 60), 40, '×2', 56, C.gold).setScale(3).setAlpha(0);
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
