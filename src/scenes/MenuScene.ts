import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { getBestScore } from '../storage';
import { addArenaBackdrop, addMenu, addText, addTitle } from '../ui';

const { arena, sprites: SP, colors: C } = BALANCE;

/** Primera pantalla: carga los sprites que usan todas las demás. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  preload(): void {
    const { fast, tank, shooter } = SP.enemies;
    for (const file of [SP.floorFile, ...[SP.player, SP.boss, fast, tank, shooter].map((s) => s.file)]) {
      if (!this.textures.exists(file)) this.load.image(file, `sprites/${file}.png`);
    }
  }

  create(): void {
    const x = arena.width / 2;
    addArenaBackdrop(this);
    addTitle(this, 130, 'ARENA SHOOTER', 64, C.player);
    addText(this, x, 195, `MEJOR PUNTAJE  ${getBestScore()}`, 22, C.bullet);

    // El jugador frente a sus enemigos.
    this.add.image(x - 130, 265, SP.player.file).setScale(1.5);
    [SP.enemies.fast, SP.enemies.tank, SP.enemies.shooter].forEach(({ file }, i) => {
      this.add.image(x + 10 + i * 70, 265, file).setScale(1.5).setFlipX(true);
    });

    addMenu(this, 350, [
      { label: 'Jugar', action: () => this.scene.start('Game') },
      { label: 'Opciones', action: () => this.scene.start('Options', { from: 'Menu' }) },
    ]);

    addText(this, x, 505, 'WASD moverse  ·  Mouse apuntar  ·  Clic disparar  ·  Esc pausa', 16);
    addText(this, x, 535, 'Sobrevive a las oleadas y elige una mejora al terminar cada una', 16);
  }
}
