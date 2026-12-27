import Phaser from 'phaser';
import { initAudio } from './audio';
import { BALANCE } from './config/balance';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';
import { MenuScene } from './scenes/MenuScene';
import { OptionsScene } from './scenes/OptionsScene';
import { PauseScene } from './scenes/PauseScene';
import { UpgradeScene } from './scenes/UpgradeScene';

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
  // La primera es la que arranca; las demás se dibujan en este orden, de abajo hacia arriba.
  scene: [MenuScene, GameScene, UpgradeScene, PauseScene, OptionsScene, GameOverScene],
});

game.events.once(Phaser.Core.Events.READY, () => initAudio(game));

// Exponer para depuración/pruebas en consola.
(window as unknown as { game: Phaser.Game }).game = game;
