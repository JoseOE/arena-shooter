import Phaser from 'phaser';
import { BALANCE } from '../config/balance';

const BEST_KEY = 'arena-shooter-best';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create(data: { score: number; wave: number }): void {
    const { width, height } = BALANCE.arena;
    const best = Math.max(data.score, Number(localStorage.getItem(BEST_KEY) ?? 0));
    localStorage.setItem(BEST_KEY, String(best));

    this.cameras.main.fadeIn(250);
    const style = { fontFamily: 'monospace', color: '#e8f6ff' };

    this.add.text(width / 2, height / 2 - 110, 'GAME OVER', { ...style, fontSize: '64px', fontStyle: 'bold', color: '#ff4d6d' }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 - 20, `PUNTOS  ${data.score}`, { ...style, fontSize: '28px' }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 + 20, `OLEADA  ${data.wave}`, { ...style, fontSize: '22px' }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 + 55, `MEJOR   ${best}`, { ...style, fontSize: '22px', color: '#fff27a' }).setOrigin(0.5);

    const prompt = this.add
      .text(width / 2, height / 2 + 130, 'Clic o ESPACIO para reiniciar', { ...style, fontSize: '20px' })
      .setOrigin(0.5)
      .setAlpha(0);

    // Breve espera para que un clic mantenido no reinicie al instante.
    this.time.delayedCall(500, () => {
      this.tweens.add({ targets: prompt, alpha: 1, duration: 400, yoyo: true, repeat: -1, hold: 400 });
      const restart = () => this.scene.start('Game');
      this.input.once('pointerdown', restart);
      this.input.keyboard?.once('keydown-SPACE', restart);
    });
  }
}
