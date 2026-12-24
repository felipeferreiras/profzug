/**
 * Gera src/data/livro.json: o que se joga em cada posição de abertura, por site e faixa de rating.
 * Entrada: uma partida por linha, { site, w, b, res, m, only }. `only` = "w" ou "b" conta só esse lado:
 * nas partidas baixadas pelo mês inteiro de um jogador, entram os lances dos adversários, não os dele.
 * Só contagens saem daqui, sem nomes.
 * Uso: npx tsx tools/gen_livro.ts partidas.nd "dezembro de 2026"
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { hashPos, type Book, type BookSite } from '../src/lib/coverage.ts'
import { posKey } from '../src/lib/lines.ts'
const [file, when] = process.argv.slice(2)
const BANDS = [900, 1200, 1500, 1800, 2100], PLIES = 16, K = BANDS.length
/** Posição entra se apareceu 25 vezes em alguma faixa; lance com menos de 2% vira "*". */
const KEEP = 25
const pos: Record<BookSite, Map<string, Map<string, number[]>>> = { lichess: new Map(), chesscom: new Map() }
const games: Book['games'] = { lichess: Array(K).fill(0), chesscom: Array(K).fill(0) }
for (const line of readFileSync(file, 'utf8').trim().split('\n')) {
  const g = JSON.parse(line) as { site: BookSite; w: number; b: number; res: string; m: string; only?: 'w' | 'b' }
  const band = [g.w, g.b].map((r) => BANDS.findIndex((x) => r >= x && r < x + 300))
  if (band[0] < 0 && band[1] < 0) continue
  const ch = new Chess()
  const seen = new Set<string>()
  let ok = 0
  for (const [i, san] of g.m.split(' ').slice(0, PLIES).entries()) {
    const key = hashPos(posKey(ch.fen()))
    let s: string
    try { s = ch.move(san).san } catch { break }
    ok++
    const b = band[i % 2]
    if (b < 0 || seen.has(key) || (g.only && (g.only === 'w') !== (i % 2 === 0))) continue
    seen.add(key)
    let p = pos[g.site].get(key)
    if (!p) pos[g.site].set(key, (p = new Map()))
    let v = p.get(s)
    if (!v) p.set(s, (v = Array(K + 1).fill(0)))
    v[b]++
    v[K] += g.res === '1/2-1/2' ? 0.5 : (g.res === '1-0') === (i % 2 === 0) ? 1 : 0
  }
  if (ok) for (const b of new Set(band.filter((_, i) => !g.only || (g.only === 'w') === (i === 0)))) if (b >= 0) games[g.site][b]++
}
const pack = (m: Map<string, Map<string, number[]>>) => {
  const out: Book['pos'][BookSite] = {}
  for (const [key, p] of m) {
    const tot = Array(K).fill(0)
    for (const v of p.values()) for (let i = 0; i < K; i++) tot[i] += v[i]
    if (Math.max(...tot) < KEEP) continue
    const o: Record<string, number[]> = {}
    const rest = Array(K + 1).fill(0)
    for (const [san, v] of p) {
      if (tot.some((t, i) => t >= KEEP && v[i] / t >= 0.02)) o[san] = v
      else v.forEach((x, i) => (rest[i] += x))
    }
    if (rest.some(Boolean)) o['*'] = rest
    out[key] = o
  }
  return out
}
const book: Book = { when, bands: BANDS, games, plies: PLIES, pos: { lichess: pack(pos.lichess), chesscom: pack(pos.chesscom) } }
writeFileSync('src/data/livro.json', JSON.stringify(book) + '\n')
console.log(games, Object.keys(book.pos.lichess).length, Object.keys(book.pos.chesscom).length)
