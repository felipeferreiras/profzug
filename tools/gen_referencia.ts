/**
 * Gera src/data/referencia.json: médias por faixa de rating, calculadas com as mesmas funções do app.
 * Entrada: um arquivo com um registro por linha, { band, tc, res, initial, my }, em que `my` vem de
 * recordGame() rodando no navegador (mesmo Stockfish e mesma profundidade que o aluno usa).
 * Uso: npx tsx tools/gen_referencia.ts registros.nd "dezembro de 2026"
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { metrics, type Band } from '../src/lib/coach.ts'
import type { GameRecord } from '../src/lib/record.ts'

const [file, when] = process.argv.slice(2)
const rows = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { band: number; tc: string; my: GameRecord['my'] })
const of = (tc: string): Band[] =>
  [...new Set(rows.filter((r) => r.tc === tc).map((r) => r.band))].sort((a, b) => a - b).map((band) => {
    const g = rows.filter((r) => r.tc === tc && r.band === band) as unknown as GameRecord[]
    return { min: band, max: band + 300, games: g.length, m: metrics(g) }
  })
const out = { when, tc: { blitz: of('blitz'), rapid: of('rapid') } }
writeFileSync('src/data/referencia.json', JSON.stringify(out) + '\n')
for (const [tc, bands] of Object.entries(out.tc)) for (const b of bands) console.log(tc, b.min, b.games, Object.entries(b.m).map(([k, x]) => `${k} ${x.v} (${x.n})`).join(' · '))
