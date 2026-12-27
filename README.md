# Arena Shooter

Shooter 2D top-down con Phaser 3 + TypeScript + Vite. Solo figuras geométricas.

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # typecheck + build de producción
```

**Controles:** WASD para moverse · mouse para apuntar · clic izquierdo (mantener) para disparar · clic o ESPACIO para reiniciar.

**Balance:** todos los valores (velocidades, vida, daño, cadencia, oleadas, efectos) están en `src/config/balance.ts`.

## Estructura
- `src/main.ts`: configuración de Phaser
- `src/scenes/GameScene.ts`: arena, jugador, disparos, enemigos, oleadas, HUD y efectos
- `src/scenes/GameOverScene.ts`: puntaje final, mejor puntaje (localStorage) y reinicio
