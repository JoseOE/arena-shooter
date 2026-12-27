import Phaser from 'phaser';
import { addMenu, addOverlay, addTitle, onEscape } from '../ui';

/** Se muestra encima de la escena Game, que queda en pausa. */
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create(): void {
    const resume = () => {
      this.scene.stop();
      this.scene.resume('Game');
    };
    const leaveTo = (scene: string) => {
      this.scene.stop('Game');
      this.scene.start(scene);
    };

    addOverlay(this);
    addTitle(this, 170, 'PAUSA');
    addMenu(this, 260, [
      { label: 'Continuar', action: resume },
      { label: 'Opciones', action: () => this.scene.start('Options', { from: 'Pause' }) },
      { label: 'Reiniciar', action: () => leaveTo('Game') },
      { label: 'Menú principal', action: () => leaveTo('Menu') },
    ]);
    onEscape(this, resume);
  }
}
