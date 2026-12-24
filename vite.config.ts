import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { BRAND } from './src/config/brand.ts'

// base relativo: o build roda em qualquer hospedagem estática (Vercel, Netlify, Cloudflare Pages, S3)
export default defineConfig({
  base: './',
  plugins: [
    react(),
    // título e descrição do index.html vêm de src/config/brand.ts
    { name: 'brand-html', transformIndexHtml: (html) => html.replace(/%BRAND_NAME%/g, BRAND.name).replace(/%BRAND_DESCRIPTION%/g, BRAND.description) },
  ],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'embed.html'] } },
})
