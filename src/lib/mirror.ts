/**
 * Adversário que joga como o aluno: repete as aberturas dele e, depois, erra na mesma
 * medida em que ele erra, por fase e por tipo de posição (crítica ou comum). Com o Maia-2 ativo,
 * o lance fora do repertório vem do que jogadores daquele nível costumam escolher.
 */
import { repertoire } from './coach'
import { engine, winPct } from './engine'
import { phaseOf, safeChess, playUci, turnOf, type Color } from './chessutil'
import type { GameRecord } from './record'
import type { Analyse } from './review'
import { difficulty, sample, type Predict } from './human'
import { loadBook, replies, type Book, type BookSite } from './coverage'

export interface Style { book: ReturnType<typeof repertoire>; loss: Record<string, number[]> }
const slot = (phase: string, crit: boolean) => phase + (crit ? '!' : '')

export const EMPTY: Style = { book: { nodes: new Map(), root: '' } as unknown as Style['book'], loss: {} }

export function styleOf(recs: GameRecord[], color: Color): Style {
  const loss: Record<string, number[]> = {}
  for (const g of recs) for (const m of g.my) (loss[slot(m.phase, !!m.crit)] ??= []).push(m.loss)
  return { book: repertoire(recs, color), loss }
}
export interface Choice { uci: string; from: 'repertorio' | 'motor' | 'humano' | 'livro'; loss: number }

export async function mirrorMove(fen: string, ply: number, style: Style, analyse: Analyse = (f, o) => engine.analyse(f, o), rnd = Math.random, level?: { rating: number; site?: BookSite; predict?: Predict; book?: () => Promise<Book> }): Promise<Choice | null> {
  const ch = safeChess(fen)
  const node = style.book.nodes.get(fen.split(' ').slice(0, 4).join(' '))
  const edges = node ? [...node.edges.values()].filter((e) => e.mine) : []
  const n = edges.reduce((x, e) => x + e.n, 0)
  if (n >= 2) {
    let pick = rnd() * n
    const e = edges.find((x) => (pick -= x.n) < 0) ?? edges[0]
    const m = ch.move(e.san)
    return { uci: m.from + m.to + (m.promotion ?? ''), from: 'repertorio', loss: 0 }
  }
  // fora do repertório, com o modelo de jogadores: o lance que alguém daquele nível escolheria
  if (level) {
    // na abertura, o que se joga de verdade naquela faixa; o modelo não aprendeu os primeiros lances
    const book = await (level.book ?? loadBook)().catch(() => null)
    if (book) {
      const band = Math.max(0, book.bands.findLastIndex((b) => level.rating >= b))
      const r = replies(book, level.site ?? 'chesscom', band, fen)
      let pick = rnd() * r.moves.reduce((a, m) => a + m.n, 0)
      const e = r.moves.find((m) => (pick -= m.n) < 0)
      const m = e && ch.move(e.san)
      if (m) return { uci: m.from + m.to + (m.promotion ?? ''), from: 'livro', loss: 0 }
    }
    const d = await difficulty(fen, level.rating, level.predict, analyse).catch(() => null)
    const m = d && sample(d.moves, rnd)
    if (m) return { uci: m.uci, from: 'humano', loss: d.moves.find((x) => x.uci === m.uci)!.loss }
  }
  const r = await analyse(fen, { depth: 10, multipv: 12 })
  const pov = (x: number) => (turnOf(fen) === 'w' ? x : 100 - x)
  const lines = r.lines.filter((l) => l?.pv.length && playUci(safeChess(fen), l.pv[0]))
  if (!lines.length) return r.bestmove ? { uci: r.bestmove, from: 'motor', loss: 0 } : null
  const top = pov(winPct(lines[0]))
  const cand = lines.map((l) => ({ uci: l.pv[0], loss: Math.max(0, top - pov(winPct(l))) }))
  const phase = phaseOf(fen, ply)
  const crit = cand.length > 1 && cand[1].loss >= 10
  // com poucos exemplos daquele tipo de posição, usa o conjunto da fase
  const own = style.loss[slot(phase, crit)] ?? []
  const pool = own.length >= 8 ? own : [...(style.loss[phase] ?? []), ...own]
  const target = pool.length ? pool[Math.floor(rnd() * pool.length)] : 0
  const best = Math.min(...cand.map((c) => Math.abs(c.loss - target)))
  // entre lances de custo parecido, sorteia: senão jogaria sempre igual
  const close = cand.filter((c) => Math.abs(c.loss - target) <= best + 1)
  return { ...close[Math.floor(rnd() * close.length)], from: 'motor' }
}
