import { defineConfig } from 'vite';

// Relative Basis: läuft unter https://<nutzer>.github.io/tz-app-schadenkonten/ und lokal.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 1000,
  },
});
