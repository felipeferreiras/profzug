/**
 * Gera src/data/silhuetas.json: a silhueta de cada peça branca em alguns conjuntos com licença livre.
 * Uso: npx tsx tools/silhuetas.mts <pasta>, com <pasta>/<conjunto>/w{K,Q,R,B,N,P}.svg baixados de
 * lichess-org/lila (public/piece). Precisa do Playwright. Créditos em public/licencas/silhuetas.txt.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { packBits, silhouette, TYPES } from '../src/lib/foto'

const SETS = ['cburnett', 'chessnut', 'fantasy', 'spatial', 'celtic', 'rhosgfx', 'kiwen-suwi']
const Q = 64
const dir = process.argv[2]
const b = await chromium.launch({ executablePath: process.env.NAVEGADOR })
const p = await b.newPage()
const out: [string, string, number, number][] = []
for (const set of SETS) {
  const urls = TYPES.map((t) => 'data:image/svg+xml;base64,' + readFileSync(`${dir}/${set}/w${t}.svg`).toString('base64'))
  const data = await p.evaluate(async ([urls, q]) => {
    const c = document.createElement('canvas')
    c.width = q * urls.length
    c.height = q
    const g = c.getContext('2d')!
    g.fillStyle = '#888'
    g.fillRect(0, 0, c.width, q)
    for (const [i, u] of urls.entries()) { const im = new Image(); im.src = u; await im.decode(); g.drawImage(im, i * q, 0, q, q) }
    return Array.from(g.getImageData(0, 0, c.width, q).data)
  }, [urls, Q] as const)
  const im = { data: Uint8Array.from(data), w: Q * urls.length, h: Q }
  TYPES.forEach((t, i) => { const s = silhouette(im, i * Q, 0, Q); if (s) out.push([t, packBits(s.bits), +s.h.toFixed(3), +s.w.toFixed(3)]) })
}
writeFileSync(new URL('../src/data/silhuetas.json', import.meta.url), JSON.stringify(out))
console.log(out.length, 'silhuetas')
await b.close()
