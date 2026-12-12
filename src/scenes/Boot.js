import Phaser from 'phaser';

// Boot: straight on to Preload (no logo to load first).
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    document.getElementById('boot-msg')?.remove();
    this.scene.start('Preload');
  }
}
