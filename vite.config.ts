import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // rutas relativas: GitHub Pages sirve el juego en /<repositorio>/
  build: { chunkSizeWarningLimit: 1600 }, // Phaser es grande por sí solo
});
