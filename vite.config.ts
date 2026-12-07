import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base relativo: o build roda em qualquer hospedagem estática (Vercel, Netlify, Cloudflare Pages, S3)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1200 },
})
