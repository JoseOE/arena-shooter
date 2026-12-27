import Phaser from 'phaser';
import { BALANCE } from './config/balance';

const { arena, sprites: SP, ui: UI, colors: C } = BALANCE;

/** Piezas compartidas por todas las pantallas, para que se vean iguales. */

export const cssColor = (color: number): string => Phaser.Display.Color.IntegerToColor(color).rgba;

export function textStyle(size: number, color: number = C.text): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: 'monospace', fontSize: `${size}px`, color: cssColor(color), align: 'center' };
}

export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color?: number,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, textStyle(size, color)).setOrigin(0.5);
}

export function addTitle(scene: Phaser.Scene, y: number, text: string, size = 40, color?: number): void {
  addText(scene, arena.width / 2, y, text, size, color).setFontStyle('bold');
}

/** Velo sobre la partida en pausa. */
export function addOverlay(scene: Phaser.Scene): void {
  scene.add.rectangle(0, 0, arena.width, arena.height, C.background, UI.overlayAlpha).setOrigin(0);
}

/** Piso y muros de la arena, para las pantallas sin partida detrás. */
export function addArenaBackdrop(scene: Phaser.Scene): void {
  const { width, height, wallThickness: t } = arena;
  scene.add.tileSprite(0, 0, width, height, SP.floorFile).setOrigin(0);
  scene.add.rectangle(0, 0, width, height, C.background, UI.overlayAlpha).setOrigin(0);
  for (const y of [0, height - t]) scene.add.rectangle(0, y, width, t, C.wall).setOrigin(0);
  for (const x of [0, width - t]) scene.add.rectangle(x, 0, t, height, C.wall).setOrigin(0);
}

export function addPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(x, y, width, height, C.panel).setStrokeStyle(2, color);
}

export function setPanelActive(panel: Phaser.GameObjects.Rectangle, active: boolean, color: number): void {
  panel.setFillStyle(active ? C.wall : C.panel).setStrokeStyle(active ? 4 : 2, color);
}

export interface MenuItem {
  /** Puede ser una función si el texto cambia, como en las opciones. */
  label: string | (() => string);
  /** Clic, ENTER o ESPACIO. */
  action?: () => void;
  /** Flechas o A/D, y clic en cada mitad del botón si no hay `action`. */
  adjust?: (direction: -1 | 1) => void;
}

/** Menú vertical con mouse y teclado: flechas o W/S para moverse, ENTER o ESPACIO para elegir. */
export function addMenu(scene: Phaser.Scene, top: number, items: readonly MenuItem[]): void {
  const { width, height, gap } = UI.button;
  const x = arena.width / 2;
  let selected = 0;
  let ready = false;
  // Breve espera: el clic o la tecla que abrió la pantalla no debe elegir también aquí.
  scene.time.delayedCall(UI.inputDelayMs, () => (ready = true));

  const labelOf = (item: MenuItem) => (typeof item.label === 'string' ? item.label : item.label());
  const buttons = items.map((item, i) => {
    const y = top + i * (height + gap);
    const panel = addPanel(scene, x, y, width, height, C.player).setInteractive();
    const text = addText(scene, x, y, labelOf(item), 20);
    panel.on('pointerover', () => select(i));
    panel.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!ready) return;
      if (item.action) item.action();
      else item.adjust?.(pointer.worldX < x ? -1 : 1);
    });
    return { panel, text };
  });

  const select = (index: number) => {
    selected = Phaser.Math.Wrap(index, 0, items.length);
    buttons.forEach(({ panel }, i) => setPanelActive(panel, i === selected, C.player));
  };
  const adjust = (direction: -1 | 1) => ready && items[selected].adjust?.(direction);
  // Ignorar la repetición: mantener ESPACIO (dash) al morir no debe reiniciar solo.
  const confirm = (event: KeyboardEvent) => ready && !event.repeat && items[selected].action?.();

  const bindings: Array<[string, (event: KeyboardEvent) => unknown]> = [
    ['UP', () => select(selected - 1)],
    ['W', () => select(selected - 1)],
    ['DOWN', () => select(selected + 1)],
    ['S', () => select(selected + 1)],
    ['LEFT', () => adjust(-1)],
    ['A', () => adjust(-1)],
    ['RIGHT', () => adjust(1)],
    ['D', () => adjust(1)],
    ['ENTER', confirm],
    ['SPACE', confirm],
  ];
  for (const [key, handler] of bindings) scene.input.keyboard?.on(`keydown-${key}`, handler);

  // Los textos variables se refrescan solos, p. ej. si el volumen cambia con las teclas + y -.
  const refresh = () => buttons.forEach(({ text }, i) => text.setText(labelOf(items[i])));
  scene.events.on(Phaser.Scenes.Events.UPDATE, refresh);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, refresh));
  select(0);
}

/** Ejecuta `action` con ESC, sin contar la repetición de la tecla. */
export function onEscape(scene: Phaser.Scene, action: () => void): void {
  scene.input.keyboard?.on('keydown-ESC', (event: KeyboardEvent) => !event.repeat && action());
}

/** Milisegundos a m:ss. */
export function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
