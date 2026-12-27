# Arena Shooter

Shooter 2D top-down en una sola arena: el jugador se mueve con WASD, apunta y dispara con el mouse, y sobrevive a oleadas cada vez más grandes de enemigos que lo persiguen. Al morir se muestra el puntaje y se puede reiniciar.

Phaser 3 (física arcade) + TypeScript + Vite. Personajes y piso usan sprites de Kenney (CC0) en `public/sprites`; balas, efectos visuales y sonidos se generan por código. La música es opcional: `public/audio/musica.mp3`. Los sprites son solo aspecto: las colisiones salen de los `radius` de `balance.ts`. Textos del juego y comentarios en español.

## Cómo correrlo

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # solo tipos
npm run build      # typecheck + build de producción en dist/
```

No hay tests automáticos.

## Estructura

```
index.html                  página que carga el juego
src/main.ts                 configuración de Phaser y lista de escenas
src/audio.ts                efectos de sonido por código, música, volumen y silencio
src/config/balance.ts       todos los valores de balance, efectos, sonido y colores
src/scenes/GameScene.ts     arena, jugador, disparos, enemigos, oleadas, HUD y efectos
src/entities/Boss.ts        jefe de cada 5 oleadas: entrada, ataques, segunda fase y barra de vida
src/upgrades.ts             catálogo de mejoras y estadísticas del jugador por partida
src/scenes/UpgradeScene.ts  elección de mejora entre oleadas (Game queda en pausa)
src/scenes/MenuScene.ts     menú principal; también carga los sprites
src/scenes/PauseScene.ts    pausa con Esc
src/scenes/OptionsScene.ts  opciones, desde el menú o la pausa
src/scenes/GameOverScene.ts puntaje, oleada, enemigos eliminados y tiempo
src/ui.ts                   estilo, menús y piezas compartidas por todas las pantallas
src/storage.ts              mejor puntaje y opciones guardadas en el navegador
src/smoothing.ts            suavizado igual a cualquier Hz: úsalo en vez de un lerp fijo por frame
.github/workflows/deploy.yml  publica en GitHub Pages con cada push a master
docs/                       capturas del README
```

La escena `Game` se reutiliza al reiniciar: todo estado nuevo debe reiniciarse en `create()`. Para medir tiempo dentro de la partida usa `this.clock`, no `this.time.now`, que sigue corriendo en pausa.

## Reglas

1. **Cambios pequeños.** Haz solo lo que se pidió, una cosa a la vez, sin refactors de paso.
2. **Balance en un solo archivo.** Velocidades, vida, daño, tiempos, oleadas, efectos y colores van en `src/config/balance.ts`, nunca como números sueltos en las escenas.
3. **Probar antes de decir que quedó.** `npm run build` no basta: abre el juego en el navegador, juega la parte que cambiaste y revisa que no haya errores en la consola. `window.game` está expuesto para inspeccionar el estado. Si no pudiste probarlo, dilo.
4. **Un commit por cada función terminada.** Hazlo cuando ya esté probada, sin mezclar funciones, con el mensaje en español.
