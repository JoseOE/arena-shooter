# Arena Shooter

Shooter 2D top-down con Phaser 3 + TypeScript + Vite. Sprites de [Kenney](https://kenney.nl) (CC0) en `public/sprites`.

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # typecheck + build de producción
```

**Controles:** WASD para moverse · mouse para apuntar · clic izquierdo (mantener) para disparar · ESPACIO para el dash (si tienes la mejora) · clic o 1/2/3 para elegir mejora · clic o ESPACIO para reiniciar · M para silenciar · + y - para el volumen (o el control de la esquina).

**Música:** pon tu archivo en `public/audio/musica.mp3` y sonará en loop. Es opcional: sin él, el juego funciona solo con efectos.

**Balance:** todos los valores (velocidades, vida, daño, cadencia, oleadas, efectos) están en `src/config/balance.ts`.

## Estructura
- `src/main.ts`: configuración de Phaser
- `src/audio.ts`: efectos generados por código, música, volumen y silencio
- `src/scenes/GameScene.ts`: arena, jugador, disparos, enemigos, oleadas, HUD y efectos
- `src/entities/Boss.ts`: jefe de cada 5 oleadas (entrada, ataques, segunda fase y barra de vida)
- `src/scenes/UpgradeScene.ts`: elección de mejora entre oleadas
- `src/upgrades.ts`: catálogo de mejoras y estadísticas del jugador
- `src/scenes/GameOverScene.ts`: puntaje final, mejor puntaje (localStorage) y reinicio
