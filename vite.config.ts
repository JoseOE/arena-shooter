import { defineConfig } from 'vite';

export default defineConfig({
  build: { chunkSizeWarningLimit: 1600 }, // Phaser es grande por sí solo
});
