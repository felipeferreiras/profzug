/**
 * Cobertura do repertório: de cada 100 partidas contra adversários de uma faixa, em quantas o aluno
 * ainda tem resposta própria até certo lance. As frequências vêm de partidas públicas (livro.json).
 */
import { safeChess, START_FEN, type Color } from './chessutil'
import { posKey } from './lines'
import type { RepNode } from './coach'

export type BookSite = 'lichess' | 'chesscom'
/** Por posição: [lance, partidas por faixa..., pontos de quem jogou] */
export interface Book { when: string; bands: number[]; games: Record<BookSite, number[]>; plies: number; pos: Record<BookSite, Record<string, Record<string, number[]>>> }
let loading: Promise<Book> | null = null
export const loadBook = (): Promise<Book> => (loading ??= import('../data/livro.json').then((m) => m.default as unknown as Book).catch((e) => {
  loading = null
  throw e
}))

/** Chave curta da posição (53 bits): o arquivo não repete o tabuleiro inteiro. */
export function hashPos(key: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
/** Abaixo disto o livro não sabe o que se joga ali. */
export const MIN_BOOK = 25

/** O que se joga numa posição, numa faixa. `total` inclui os lances raros ('*'), que não têm nome no livro.
 * Com poucas partidas na faixa, soma as duas vizinhas: a abertura muda devagar de uma para a outra. */
export function replies(book: Book, site: BookSite, band: number, fen: string): { total: number; moves: { san: string; n: number }[] } {
  const p = book.pos[site][hashPos(posKey(fen))] ?? {}
  const at = (bands: number[]) => Object.entries(p).map(([san, v]) => ({ san, n: bands.reduce((x, b) => x + (v[b] ?? 0), 0) }))
  let all = at([band])
  if (all.reduce((x, m) => x + m.n, 0) < MIN_BOOK) all = at([band - 1, band, band + 1].filter((b) => b >= 0 && b < book.bands.length))
  return { total: all.reduce((x, m) => x + m.n, 0), moves: all.filter((m) => m.san !== '*' && m.n).sort((a, b) => b.n - a.n) }
}
/** Escolhas nessa posição em todas as faixas, com o aproveitamento de quem jogou. */
export function practice(book: Book, site: BookSite, fen: string): { san: string; n: number; score: number }[] {
  const k = book.bands.length
  return Object.entries(book.pos[site][hashPos(posKey(fen))] ?? {}).filter(([s]) => s !== '*').map(([san, v]) => {
    const n = v.slice(0, k).reduce((x, y) => x + y, 0)
    return { san, n, score: n ? Math.round((v[k] / n) * 100) : 0 }
  }).sort((a, b) => b.n - a.n)
}

export interface Gap { path: string[]; fen: string; p: number; seen: number; loss?: number; san?: string; score?: number }
export interface Coverage { covered: number; gap: number; rare: number; unknown: number; gaps: Gap[]; fragile: Gap[] }

/**
 * Percorre o que o adversário costuma jogar, seguindo a resposta do aluno em cada posição.
 * Resposta própria = linha planejada ou lance jogado em 2 partidas ou mais.
 * Lance raro do adversário e posição sem dados são contados à parte, nunca como cobertos.
 */
export function coverage(o: { nodes: Map<string, RepNode>; planned: Map<string, { san: string }>; book: Book; site: BookSite; band: number; color: Color; moves: number }): Coverage {
  const { nodes, planned, book, site, band, color } = o
  const maxPly = Math.min(book.plies, o.moves * 2)
  const out: Coverage = { covered: 0, gap: 0, rare: 0, unknown: 0, gaps: [], fragile: [] }
  const add = (list: Gap[], g: Gap) => {
    const same = list.find((x) => posKey(x.fen) === posKey(g.fen))
    if (same) same.p += g.p
    else list.push(g)
  }
  const walk = (fen: string, path: string[], p: number) => {
    if (path.length >= maxPly) return void (out.covered += p)
    const ch = safeChess(fen)
    if (ch.isGameOver()) return void (out.covered += p)
    const node = nodes.get(posKey(fen))
    if (ch.turn() === color) {
      const plan = planned.get(posKey(fen))?.san
      const edges = [...(node?.edges.values() ?? [])].sort((a, b) => b.n - a.n)
      const played = plan ? edges.find((e) => e.san === plan) : edges[0]
      const san = plan ?? (played && played.n >= 2 ? played.san : undefined)
      if (!san) {
        out.gap += p
        return add(out.gaps, { path, fen, p, seen: node?.n ?? 0 })
      }
      const loss = played && played.loss.length >= 2 ? played.loss.reduce((x, y) => x + y, 0) / played.loss.length : 0
      if (loss >= 6) add(out.fragile, { path, fen, p, seen: played!.n, loss, san, score: Math.round((played!.pts / played!.n) * 100) })
      try {
        ch.move(san)
      } catch {
        out.gap += p
        return
      }
      return walk(ch.fen(), [...path, san], p)
    }
    const { total, moves } = replies(book, site, band, fen)
    if (total < MIN_BOOK) return void (out.unknown += p)
    let named = 0
    for (const m of moves) {
      named += m.n
      const q = (p * m.n) / total
      if (q < 0.002) {
        out.rare += q
        continue
      }
      const next = safeChess(fen)
      try {
        next.move(m.san)
      } catch {
        out.rare += q
        continue
      }
      walk(next.fen(), [...path, m.san], q)
    }
    out.rare += (p * (total - named)) / total
  }
  walk(START_FEN, [], 1)
  out.gaps.sort((a, b) => b.p - a.p)
  out.fragile.sort((a, b) => b.p * b.loss! - a.p * a.loss!)
  return out
}

export interface Deviation { url: string; date: number; ply: number; played: string; plan: string; line: string; fen: string }
/** Primeiro lance, em cada partida, em que o aluno saiu da linha que planejou. */
export function deviations(games: { color: Color; moves: string[]; url: string; date: number }[], planned: Map<string, { san: string; line: string }>, color: Color, plies = 24): Deviation[] {
  const out: Deviation[] = []
  if (!planned.size) return out
  for (const g of games) {
    if (g.color !== color) continue
    const ch = safeChess()
    let inside = false
    for (let i = 0; i < Math.min(plies, g.moves.length); i++) {
      const fen = ch.fen()
      const want = planned.get(posKey(fen))
      let san: string
      try {
        san = ch.move(g.moves[i]).san
      } catch {
        break
      }
      if (want && want.san === san) inside = true
      else if (want) {
        // escolher outro primeiro lance é jogar outra abertura, não esquecer a linha
        if (inside) out.push({ url: g.url, date: g.date, ply: i + 1, played: san, plan: want.san, line: want.line, fen })
        break
      }
    }
  }
  return out.sort((a, b) => b.date - a.date)
}
