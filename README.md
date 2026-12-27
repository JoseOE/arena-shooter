# Arena Shooter

Shooter 2D visto desde arriba, en una sola arena. Sobrevive a oleadas cada vez más grandes, elige una mejora al terminar cada una y derrota al jefe que aparece cada 5 oleadas.

**[Jugar en el navegador](https://joseoe.github.io/arena-shooter/)** (con teclado y mouse)

![Una oleada con los tres tipos de enemigos](docs/oleada.png)

| Menú principal | Mejoras entre oleadas | Jefe |
|---|---|---|
| ![Menú principal](docs/menu.png) | ![Elección entre tres mejoras](docs/mejoras.png) | ![Pelea contra el jefe](docs/jefe.png) |

## Controles

| Acción | Control |
|---|---|
| Moverse | `W` `A` `S` `D` |
| Apuntar | Mouse |
| Disparar | Clic izquierdo (mantener para automático) |
| Dash, si tienes la mejora | `Espacio` |
| Elegir mejora | Clic, o `1` `2` `3` |
| Pausa | `Esc` |
| Moverse por los menús | Mouse, o flechas y `Enter` |
| Silenciar | `M` |
| Volumen | `+` y `-`, o el control de la esquina |

## Desarrollo

Hecho con Phaser 3, TypeScript y Vite. Necesita Node 22.12 o posterior.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # revisa los tipos y genera dist/
npm run preview  # sirve dist/ para probar la versión de producción
```

- **Balance:** velocidades, vida, daño, oleadas, efectos y colores están en `src/config/balance.ts`.
- **Música:** es opcional. Pon tu archivo en `public/audio/musica.mp3` y sonará en loop. Si subes el proyecto, usa música que tengas permiso de distribuir.

## Publicación

Cada push a `master` compila el juego y lo publica en GitHub Pages con `.github/workflows/deploy.yml`. En el repositorio, **Settings → Pages → Source** debe estar en **GitHub Actions**.

## Créditos

Sprites de [Kenney](https://kenney.nl) (CC0). Los efectos visuales y de sonido se generan por código.
