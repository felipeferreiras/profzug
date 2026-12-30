/** Onde o aluno sai do caminho numa abertura: o primeiro lance que se repete e custa caro. */
import { breaks, repertoire, type RepGame } from './coach'
import { safeChess, type Color } from './chessutil'
import type { GameRecord } from './record'

export interface Focus { kind: 'lance' | 'resultado' | 'comum'; path: string[]; fen: string; san?: string; n: number; score?: number; loss?: number; /** partidas analisadas por trás da perda média */ lossN?: number; url?: string; /** melhor lance já conferido na análise das partidas */ best?: string }
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

type Look = (fen: string) => Promise<{ win: number; best?: string }>
/** Numa linha sem desvio medido, o motor procura o primeiro lance do aluno que custa caro. `win`: chance das brancas, de 0 a 100. */
export async function firstSlip(line: string[], color: Color, look: Look, min = 10): Promise<Pick<Focus, 'path' | 'fen' | 'san' | 'loss' | 'best'> | null> {
  const ch = safeChess()
  const mine = (w: number) => (color === 'w' ? w : 100 - w)
  let prev = await look(ch.fen())
  for (let i = 0; i < line.length; i++) {
    const fen = ch.fen()
    const my = ch.turn() === color
    ch.move(line[i])
    const next = ch.isCheckmate() ? { win: ch.turn() === 'w' ? 0 : 100 } : ch.isGameOver() ? { win: 50 } : await look(ch.fen())
    const loss = mine(prev.win) - mine(next.win)
    if (my && loss >= min && prev.best) return { path: line.slice(0, i), fen, san: line[i], loss: Math.round(loss), best: prev.best }
    prev = next
  }
  return null
}

export function focusOf(games: RepGame[], recs: GameRecord[], color: Color): Focus | null {
  if (!games.length) return null
  const rep = repertoire(games, color)
  const b = breaks(rep, true).filter((x) => x.kind !== 'aposta').sort((x, y) => y.n - x.n || x.path.length - y.path.length)[0]
  const at = (f: Focus): Focus => {
    const hit = recs.flatMap((r) => r.my).find((m) => m.err && key(m.err.fen) === key(f.fen))
    return hit?.err ? { ...f, best: hit.err.best } : f
  }
  if (b) return at({ kind: b.kind as 'lance' | 'resultado', path: b.path, fen: b.fen, san: b.san, n: b.n, score: b.score, loss: b.loss ?? undefined, lossN: b.lossN, url: b.url })
  // sem desvio repetido: segue a linha mais jogada até ela se dividir
  const ch = safeChess()
  const path: string[] = []
  let last: Focus | null = null
  for (let k = rep.root; ;) {
    if (ch.isGameOver()) return last && at(last)
    const node = rep.nodes.get(k)!
    if (ch.turn() === color) last = { kind: 'comum', path: [...path], fen: ch.fen(), n: node.n }
    const e = [...node.edges.values()].sort((x, y) => y.n - x.n)[0]
    if (!e || path.length >= 24 || (e.n < 2 && path.length >= 6)) return last && at(last)
    ch.move(e.san)
    path.push(e.san)
    k = e.to
  }
}
