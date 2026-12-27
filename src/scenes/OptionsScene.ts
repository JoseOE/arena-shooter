import Phaser from 'phaser';
import { audioSettings, changeVolume, toggleMute } from '../audio';
import { BALANCE } from '../config/balance';
import { isShakeOn, toggleShake } from '../storage';
import { addArenaBackdrop, addMenu, addOverlay, addText, addTitle, onEscape } from '../ui';

const { arena } = BALANCE;

/** Se abre desde el menú o desde la pausa, y vuelve a la misma pantalla. */
export class OptionsScene extends Phaser.Scene {
  constructor() {
    super('Options');
  }

  create({ from }: { from: 'Menu' | 'Pause' }): void {
    const back = () => this.scene.start(from);

    if (from === 'Pause') addOverlay(this);
    else addArenaBackdrop(this);
    addTitle(this, 170, 'OPCIONES');
    addMenu(this, 260, [
      { label: () => `<  Volumen ${Math.round(audioSettings.volume * 100)}%  >`, adjust: changeVolume },
      { label: () => `Sonido: ${audioSettings.muted ? 'No' : 'Sí'}`, action: toggleMute, adjust: toggleMute },
      { label: () => `Sacudida de pantalla: ${isShakeOn() ? 'Sí' : 'No'}`, action: toggleShake, adjust: toggleShake },
      { label: 'Volver', action: back },
    ]);
    addText(this, arena.width / 2, 520, 'Flechas para moverte y ajustar  ·  Enter elegir  ·  Esc volver', 16);
    onEscape(this, back);
  }
}
