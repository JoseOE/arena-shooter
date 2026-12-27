# Arena Shooter

Shooter 2D top-down con Phaser 3 + TypeScript + Vite. Sprites de [Kenney](https://kenney.nl) (CC0) en `public/sprites`.

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # typecheck + build de producción
```

**Controles:** WASD para moverse · mouse para apuntar · clic izquierdo (mantener) para disparar · ESPACIO para el dash (si tienes la mejora) · clic o 1/2/3 para elegir mejora · Esc para pausar · en los menús, mouse o flechas y Enter · M para silenciar · + y - para el volumen (o el control de la esquina).

**Música:** pon tu archivo en `public/audio/musica.mp3` y sonará en loop. Es opcional: sin él, el juego funciona solo con efectos.

**Balance:** todos los valores (velocidades, vida, daño, cadencia, oleadas, efectos) están en `src/config/balance.ts`.

## Estructura
- `src/main.ts`: configuración de Phaser
- `src/audio.ts`: efectos generados por código, música, volumen y silencio
- `src/scenes/GameScene.ts`: arena, jugador, disparos, enemigos, oleadas, HUD y efectos
- `src/entities/Boss.ts`: jefe de cada 5 oleadas (entrada, ataques, segunda fase y barra de vida)
- `src/scenes/UpgradeScene.ts`: elección de mejora entre oleadas
- `src/upgrades.ts`: catálogo de mejoras y estadísticas del jugador
- `src/scenes/MenuScene.ts`, `PauseScene.ts`, `OptionsScene.ts`: menú principal, pausa y opciones
- `src/scenes/GameOverScene.ts`: puntaje, oleada, enemigos eliminados y tiempo
- `src/ui.ts`: estilo y piezas compartidas por todas las pantallas
- `src/storage.ts`: mejor puntaje y opciones guardadas en el navegador
