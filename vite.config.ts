import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // GitHub Pages sert le site sous /<repo>/ : VITE_BASE=/jeux-quiz-fete/
  base: process.env.VITE_BASE || '/',
  plugins: [react(), tailwindcss()],
  server: { host: true },
  test: { environment: 'node' },
} as never)
