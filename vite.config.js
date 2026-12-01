import { defineConfig } from 'vite';

// base './' : le jeu fonctionne quel que soit le dossier où il est publié (GitHub Pages...).
export default defineConfig({
  base: './',
  server: { port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
});
