/**
 * Gera src/data/referencia.json: médias por site, ritmo e faixa de rating, com as mesmas funções do app.
 * Entrada: um arquivo com um registro por linha, { site, band, tc, my }, em que `my` vem de
 * recordGame() rodando no navegador (mesmo Stockfish e mesma profundidade que o aluno usa).
 * Uso: npx tsx tools/gen_referencia.ts registros.nd "dezembro de 2026"
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { metrics, separates, METRICS, type Band } from '../src/lib/coach.ts'
import { bootstrap } from '../src/lib/stats.ts'
import type { GameRecord } from '../src/lib/record.ts'

const [file, when] = process.argv.slice(2)
/** Faixa com menos partidas que isto fica de fora: a média seria só ruído. */
const MIN_GAMES = 20
type Row = { site: string; band: number; tc: string; my: GameRecord['my'] }
const rows = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Row)
const of = (all: Row[], site: string, tc: string, ci = true): Band[] =>
  [...new Set(all.filter((r) => r.tc === tc && r.site === site).map((r) => r.band))].sort((a, b) => a - b).map((band) => {
    const g = all.filter((r) => r.tc === tc && r.site === site && r.band === band) as unknown as GameRecord[]
    const m = metrics(g)
    if (ci) for (const { id } of METRICS) {
      const [lo, hi] = bootstrap(g, (s) => metrics(s)[id].v)
      Object.assign(m[id], { lo: Math.round(lo * 100) / 100, hi: Math.round(hi * 100) / 100 })
    }
    return { min: band, max: band + 300, games: g.length, m }
  }).filter((b) => !ci || b.games >= MIN_GAMES)
const site = Object.fromEntries(['lichess', 'chesscom'].map((s) => [s, { blitz: of(rows, s, 'blitz'), rapid: of(rows, s, 'rapid') }]))
writeFileSync('src/data/referencia.json', JSON.stringify({ when, site }) + '\n')
for (const [s, tcs] of Object.entries(site)) for (const [tc, bands] of Object.entries(tcs)) {
  for (const b of bands) console.log(s, tc, b.min, b.games, Object.entries(b.m).map(([k, x]) => `${k} ${x.v}`).join(' · '))
  // a ordem entre as faixas se mantém em cada metade da amostra?
  const half = [0, 1].map((h) => of(rows.filter((_, i) => i % 2 === h), s, tc, false))
  console.log('  separa as faixas:', METRICS.map((x) => `${x.id} ${separates(bands, x.id, x.low) ? 'sim' : 'não'} (metades ${half.map((b) => (separates(b, x.id, x.low) ? 's' : 'n')).join('')})`).join(' · '))
}
