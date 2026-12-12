import Phaser from 'phaser';
import cg from '@cg';
import { text } from '../ui.js';
import { makeTextures, makeGradients } from '../textures.js';
import { registerFiles } from '../sfx.js';

// Kenney Voxel Pack tiles and items (CC0), see CREDITS.md.
const VOXEL = [
  'dirt', 'dirt_grass', 'gravel_dirt', 'stone', 'rock', 'stone_browniron', 'stone_silver',
  'stone_gold', 'stone_diamond', 'greystone', 'greystone_ruby', 'greystone_sand', 'glass', 'redstone',
  'redsand', 'redstone_emerald', 'redstone_sand', 'lava', 'ice', 'snow', 'stone_snow', 'brick_grey', 'brick_red', 'cotton_red',
  'cotton_blue', 'cotton_green', 'ore_iron', 'ore_silver', 'ore_gold', 'ore_diamond', 'ore_emerald', 'ore_ruby',
  'pick_bronze', 'pick_iron', 'pick_silver', 'pick_gold', 'pick_diamond', 'minecart', 'clouds', 'sun',
];

// Kenney Particle Pack / Smoke Particles (CC0), downscaled to 128-160 px.
const FX = ['smoke_03', 'spark_05', 'star_06', 'flare_01', 'circle_05'];
const EXPLOSION = ['explosion00', 'explosion02', 'explosion04', 'explosion06', 'explosion08'];
// Kenney Game Icons (CC0)
const UI = ['gear', 'audioOn', 'audioOff', 'pause'];
// Kenney Impact Sounds, Interface Sounds, Digital Audio, Sci-fi Sounds (CC0). name -> files
const n5 = (base) => ['000', '001', '002', '003', '004'].map((i) => `${base}_${i}`);
const n3 = (base) => ['000', '001', '002'].map((i) => `${base}_${i}`);
const SOUNDS = {
  crunch_soft: n5('impactSoft_medium'),
  crunch_mid: n3('impactSoft_heavy'),
  crunch_hard: n5('impactMining'),
  crunch_crystal: n5('impactGlass_medium'),
  crunch_vein: n3('impactPunch_medium'),
  crunch_metal: ['impactPlate_heavy_000', 'impactPlate_heavy_001'],
  ding: ['glass_001', 'glass_002', 'glass_003', 'glass_004', 'glass_005', 'glass_006'],
  tick: ['tick_001', 'tick_002'],
  click: ['click_002'],
  buy: ['confirmation_002'],
  deny: ['error_004'],
  beep: ['lowThreeTone'],
  boom: n3('explosionCrunch'),
  seal: ['lowFrequency_explosion_000'],
  overdrive: ['powerUp7'],
  hurt: ['impactPunch_heavy_000'],
  winch: ['phaserUp3'],
};

// Preload: loads every asset with a progress bar, wrapped in cg.loadingStart/Stop.
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    cg.loadingStart();
    const { width, height } = this.scale;
    text(this, width / 2, height / 2 - 50, 'Loading…', 28);
    this.add.rectangle(width / 2, height / 2, 408, 28).setStrokeStyle(2, 0xffffff, 0.6);
    const bar = this.add.rectangle(width / 2 - 200, height / 2, 400, 20, 0xffc83d).setOrigin(0, 0.5);
    bar.scaleX = 0;
    this.load.on('progress', (v) => (bar.scaleX = v));
    this.load.on('loaderror', (file) => console.error('Failed to load', file.key, file.src));
    this.load.setPath('assets/');
    for (const k of VOXEL) this.load.image(k, `voxel/${k}.png`);
    for (const k of [...FX, ...EXPLOSION]) this.load.image(k, `fx/${k}.png`);
    for (const k of UI) this.load.image(`ui-${k}`, `ui/${k}.png`);
    this.load.image('ufo', 'sprites/ufoGreen.png');
    // Kenney UI Pack: Sci-fi (CC0)
    this.load.image('ui-panel', 'ui/panel.png');
    this.load.image('ui-panel-notch', 'ui/panel_notch.png');
    this.load.image('ui-button', 'ui/button.png');
    // Music is streamed by src/music.js, not loaded here.
    const files = new Set(Object.values(SOUNDS).flat());
    for (const f of files) this.load.audio(f, `audio/${f}.ogg`);
  }

  create() {
    // Use a recorded sound where its file loaded (browsers without Ogg fall back to the code synth).
    for (const [name, keys] of Object.entries(SOUNDS)) registerFiles(name, keys.filter((k) => this.cache.audio.exists(k)));
    this.anims.create({ key: 'explode', frames: EXPLOSION.map((key) => ({ key })), frameRate: 20, hideOnComplete: true });
    makeTextures(this);
    makeGradients(this);
    cg.loadingStop();
    this.scene.start(this.registry.get('firstScene') || 'Base');
  }
}
