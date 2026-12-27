import Phaser from 'phaser';
import { playSfx } from '../audio';
import { BALANCE } from '../config/balance';
import { addOverlay, addPanel, addText, addTitle, setPanelActive } from '../ui';
import type { Upgrade, UpgradeLevels } from '../upgrades';

const { arena, upgrades: U } = BALANCE;

export interface UpgradeSceneData {
  options: Upgrade[];
  levels: UpgradeLevels;
  onPick: (upgrade: Upgrade) => void;
}

const CARD = { width: 260, height: 270, gap: 30 };

/** Se muestra encima de la escena Game, que queda en pausa hasta elegir. */
export class UpgradeScene extends Phaser.Scene {
  constructor() {
    super('Upgrade');
  }

  create({ options, levels, onPick }: UpgradeSceneData): void {
    const { width, height } = arena;
    addOverlay(this);
    addTitle(this, 110, 'ELIGE UNA MEJORA');
    addText(this, width / 2, height - 95, 'Clic o teclas 1, 2, 3', 16);

    // Breve espera para no elegir sin querer por venir disparando.
    let ready = false;
    this.time.delayedCall(U.inputDelayMs, () => (ready = true));
    const pick = (upgrade: Upgrade) => {
      if (!ready) return;
      ready = false;
      this.scene.stop();
      this.scene.resume('Game');
      playSfx('upgrade');
      onPick(upgrade);
    };

    const step = CARD.width + CARD.gap;
    options.forEach((upgrade, i) => {
      const x = width / 2 + (i - (options.length - 1) / 2) * step;
      const card = this.createCard(x, height / 2, i + 1, upgrade, levels[upgrade.id] ?? 0);
      card.on('pointerdown', () => pick(upgrade));
      this.input.keyboard?.on(`keydown-${['ONE', 'TWO', 'THREE'][i]}`, () => pick(upgrade));
    });
  }

  private createCard(x: number, y: number, key: number, upgrade: Upgrade, level: number): Phaser.GameObjects.Rectangle {
    const { color, name, description } = upgrade;
    const top = y - CARD.height / 2;
    const wrap = CARD.width - 32;

    const card = addPanel(this, x, y, CARD.width, CARD.height, color).setInteractive();
    addText(this, x, top + 34, String(key), 26, color).setFontStyle('bold');
    addText(this, x, top + 84, name, 21).setFontStyle('bold').setWordWrapWidth(wrap);
    addText(this, x, top + 116, description, 16).setOrigin(0.5, 0).setWordWrapWidth(wrap);
    addText(this, x, y + CARD.height / 2 - 26, level === 0 ? 'NUEVA' : `NIVEL ${level} > ${level + 1}`, 16, color);

    card.on('pointerover', () => setPanelActive(card, true, color));
    card.on('pointerout', () => setPanelActive(card, false, color));
    return card;
  }
}
