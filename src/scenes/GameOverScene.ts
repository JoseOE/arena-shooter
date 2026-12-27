import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { getBestScore, saveScore } from '../storage';
import { addArenaBackdrop, addMenu, addPanel, addText, addTitle, formatTime } from '../ui';

const { arena, colors: C } = BALANCE;

export interface GameResult {
  score: number;
  wave: number;
  kills: number;
  /** Tiempo jugado, sin contar pausas ni la elección de mejoras. */
  timeMs: number;
}

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create({ score, wave, kills, timeMs }: GameResult): void {
    const x = arena.width / 2;
    const isRecord = saveScore(score);

    this.cameras.main.fadeIn(250);
    addArenaBackdrop(this);
    addTitle(this, 105, 'GAME OVER', 64, C.enemies.fast);
    addText(this, x, 165, isRecord ? '¡NUEVO RÉCORD!' : `MEJOR PUNTAJE  ${getBestScore()}`, 22, C.bullet);

    const rows: Array<[string, string]> = [
      ['Puntos', String(score)],
      ['Oleada', String(wave)],
      ['Enemigos eliminados', String(kills)],
      ['Tiempo', formatTime(timeMs)],
    ];
    const panel = { width: 440, height: 190, y: 295 };
    addPanel(this, x, panel.y, panel.width, panel.height, C.player);
    rows.forEach(([label, value], i) => {
      const y = panel.y + (i - (rows.length - 1) / 2) * 42;
      addText(this, x - panel.width / 2 + 28, y, label, 20).setOrigin(0, 0.5);
      addText(this, x + panel.width / 2 - 28, y, value, 22, C.bullet).setOrigin(1, 0.5);
    });

    addMenu(this, 445, [
      { label: 'Reintentar', action: () => this.scene.start('Game') },
      { label: 'Menú principal', action: () => this.scene.start('Menu') },
    ]);
  }
}
