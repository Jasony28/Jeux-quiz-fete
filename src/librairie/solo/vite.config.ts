/** Version solo : `npm run build:librairie` la prépare dans dist-solo/, sans lire la configuration Firebase. */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { espaces } from '../../../scripts/espaces.ts';

export default defineConfig({
  root: 'src/librairie/solo',
  base: './',
  envDir: false,
  define: { 'import.meta.env.VITE_LIBRAIRIE_SOLO': '"1"' },
  plugins: [espaces(), react(), tailwindcss()],
  build: { outDir: '../../../dist-solo', emptyOutDir: true },
});
