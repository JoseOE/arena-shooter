import Phaser from 'phaser';
import { playSfx } from '../audio';
import { BALANCE } from '../config/balance';
import type { Upgrade, UpgradeLevels } from '../upgrades';

const { arena, upgrades: U, colors: C } = BALANCE;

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
    const style = { fontFamily: 'monospace', color: '#e8f6ff', align: 'center' };

    this.add.rectangle(width / 2, height / 2, width, height, C.background, 0.8);
    this.add.text(width / 2, 110, 'ELIGE UNA MEJORA', { ...style, fontSize: '40px', fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(width / 2, height - 95, 'Clic o teclas 1, 2, 3', { ...style, fontSize: '18px' }).setOrigin(0.5);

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
      const card = this.createCard(x, height / 2, i + 1, upgrade, levels[upgrade.id] ?? 0, style);
      card.on('pointerdown', () => pick(upgrade));
      this.input.keyboard?.on(`keydown-${['ONE', 'TWO', 'THREE'][i]}`, () => pick(upgrade));
    });
  }

  private createCard(
    x: number,
    y: number,
    key: number,
    upgrade: Upgrade,
    level: number,
    style: Phaser.Types.GameObjects.Text.TextStyle,
  ): Phaser.GameObjects.Rectangle {
    const top = y - CARD.height / 2;
    const color = Phaser.Display.Color.IntegerToColor(upgrade.color).rgba;
    const wordWrap = { width: CARD.width - 32 };

    const card = this.add.rectangle(x, y, CARD.width, CARD.height, C.floorGrid).setStrokeStyle(2, upgrade.color);
    this.add.text(x, top + 34, String(key), { ...style, fontSize: '26px', fontStyle: 'bold', color }).setOrigin(0.5);
    this.add
      .text(x, top + 84, upgrade.name, { ...style, fontSize: '21px', fontStyle: 'bold', wordWrap })
      .setOrigin(0.5);
    this.add.text(x, top + 116, upgrade.description, { ...style, fontSize: '16px', wordWrap }).setOrigin(0.5, 0);
    const levelText = level === 0 ? 'NUEVA' : `NIVEL ${level} > ${level + 1}`;
    this.add.text(x, y + CARD.height / 2 - 26, levelText, { ...style, fontSize: '16px', color }).setOrigin(0.5);

    card.setInteractive();
    card.on('pointerover', () => card.setFillStyle(C.wall).setStrokeStyle(4, upgrade.color));
    card.on('pointerout', () => card.setFillStyle(C.floorGrid).setStrokeStyle(2, upgrade.color));
    return card;
  }
}
