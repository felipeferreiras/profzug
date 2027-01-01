import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { BRAND } from './src/config/brand.ts'

/** Cabeçalhos de segurança para a Cloudflare, tirados do cabecalhos.json, que os testes também usam. */
function headersCloudflare(): string {
  type Regra = { source: string; headers: { key: string; value: string }[] }
  const regras = (JSON.parse(readFileSync('cabecalhos.json', 'utf8')) as { headers: Regra[] }).headers
  const bloco = (caminho: string, h: Regra['headers'], troca = false) => [caminho, ...h.flatMap((x) => [...(troca ? [`  ! ${x.key}`] : []), `  ${x.key}: ${x.value}`])].join('\n')
  const geral = regras.filter((r) => r.source === '/(.*)' || r.source.startsWith('/((?!embed')).flatMap((r) => r.headers)
  const embed = regras.find((r) => r.source === '/embed.html')!.headers
  const pastas = regras.filter((r) => /^\/[a-z]+\/\(\.\*\)$/.test(r.source))
  if (geral.length < 4 || pastas.length + 3 !== regras.length) throw new Error('cabecalhos.json mudou: reveja headersCloudflare em vite.config.ts')
  // /embed.html vira /embed na Cloudflare: a regra vale para os dois endereços
  return [bloco('/*', geral), bloco('/embed', embed, true), bloco('/embed.html', embed, true), ...pastas.map((r) => bloco(r.source.replace('(.*)', '*'), r.headers, true))].join('\n\n') + '\n'
}

// base relativo: o build roda em qualquer hospedagem estática (Cloudflare, Netlify, S3)
export default defineConfig({
  base: './',
  define: { __VERSAO__: JSON.stringify([new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }), process.env.WORKERS_CI_COMMIT_SHA?.slice(0, 7)].filter(Boolean).join(' · ')) },
  plugins: [
    react(),
    { name: 'headers-cloudflare', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: '_headers', source: headersCloudflare() }) } },
    // título e descrição do index.html vêm de src/config/brand.ts
    { name: 'brand-html', transformIndexHtml: (html) => html.replace(/%BRAND_NAME%/g, BRAND.name).replace(/%BRAND_DESCRIPTION%/g, BRAND.description).replace(/%BRAND_SITE%/g, BRAND.site) },
  ],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'embed.html'] } },
})
