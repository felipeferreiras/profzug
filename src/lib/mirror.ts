/**
 * Adversário que joga como o aluno: repete as aberturas dele e, depois, erra na mesma
 * medida em que ele erra, por fase e por tipo de posição (crítica ou comum).
 */
import { repertoire } from './coach'
import { engine, winPct } from './engine'
import { phaseOf, safeChess, playUci, turnOf, type Color } from './chessutil'
import type { GameRecord } from './record'
import type { Analyse } from './review'

export interface Style { book: ReturnType<typeof repertoire>; loss: Record<string, number[]> }
const slot = (phase: string, crit: boolean) => phase + (crit ? '!' : '')

export function styleOf(recs: GameRecord[], color: Color): Style {
  const loss: Record<string, number[]> = {}
  for (const g of recs) for (const m of g.my) (loss[slot(m.phase, !!m.crit)] ??= []).push(m.loss)
  return { book: repertoire(recs, color), loss }
}
export interface Choice { uci: string; from: 'repertorio' | 'motor'; loss: number }

export async function mirrorMove(fen: string, ply: number, style: Style, analyse: Analyse = (f, o) => engine.analyse(f, o), rnd = Math.random): Promise<Choice | null> {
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
