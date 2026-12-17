import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { RunScene } from './scenes/RunScene';
import { ResultScene } from './scenes/ResultScene';
import { HudScene } from './ui/hud';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  backgroundColor: '#e9e1c9',
  antialias: true,
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  scene: [BootScene, RunScene, HudScene, ResultScene],
});

// Dev-only handle for manual testing from the browser console.
if (import.meta.env.DEV) (window as unknown as { __dibo: Phaser.Game }).__dibo = game;
