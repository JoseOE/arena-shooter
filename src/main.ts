import Phaser from 'phaser';
import { BALANCE } from './config/balance';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: BALANCE.arena.width,
  height: BALANCE.arena.height,
  backgroundColor: BALANCE.colors.background,
  physics: {
    default: 'arcade',
    arcade: { debug: false },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [GameScene, GameOverScene],
});

// Exponer para depuración/pruebas en consola.
(window as unknown as { game: Phaser.Game }).game = game;
