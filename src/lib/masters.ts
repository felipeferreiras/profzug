/** Jogue como os mestres: partidas históricas em que o aluno assume o lado do mestre. */
import { winPct } from './engine'
import { START_FEN, playUci, safeChess, turnOf } from './chessutil'
import { mainline, parsePgn, splitPgn } from './pgn'
import type { Analyse } from './review'

export interface MasterTurn {
  /** índice do lance na partida */
  ply: number
  /** quanto custou o lance do mestre, em pontos de chance de vitória */
  loss: number
  /** chance de vitória do mestre antes do lance */
  wp: number
  /** lances do motor e custo de cada um */
  cands: [string, number][]
  line: string[]
  best: string[]
  /** estimativa de quantos escolheriam o lance do mestre: até 1100, 1500, 2000 ou mais (%) */
  h: [number, number, number]
  sac?: boolean
  key?: 1
  w?: number
}
export interface MasterGame { id: string; master: string; color: 'w' | 'b'; white: string; black: string; event: string; year: number; end: string; moves: string[]; turns: MasterTurn[] }

/** Prepara uma partida trazida pelo aluno: a análise de cada lance acontece durante o jogo. */
export function ownGame(pgn: string, color: 'w' | 'b'): MasterGame | null {
  const t = parsePgn(splitPgn(pgn)[0] ?? '')
  const ml = mainline(t.root).slice(1)
  if (t.root.fen !== START_FEN || ml.length < 24) return null
  const h = t.headers
  const [white, black] = [h.White || 'Brancas', h.Black || 'Pretas']
  const turns = ml.flatMap((_, ply) => (ply >= 14 && (ply % 2 === 0) === (color === 'w') ? [{ ply, loss: -1, wp: 50, cands: [], line: [], best: [], h: [-1, -1, -1] as [number, number, number] }] : []))
  return { id: 'sua', master: color === 'w' ? white : black, color, white, black, event: h.Event && h.Event !== '?' ? h.Event : 'Partida trazida por você', year: +(h.Date ?? '').slice(0, 4) || 0, end: '', moves: ml.map((n) => n.san!), turns }
}
/** Analisa um lance que não veio pronto. */
export async function fill(t: MasterTurn, fen: string, uci: string, analyse: Analyse): Promise<MasterTurn> {
  const pov = (w: number) => (turnOf(fen) === 'w' ? w : 100 - w)
  const r = await analyse(fen, { depth: 13, multipv: 5 })
  const lines = r.lines.filter((l) => l?.pv.length)
  if (!lines.length) throw new Error('sem análise')
  const top = pov(winPct(lines[0]))
  const cands = lines.map((l) => [l.pv[0], Math.round(Math.max(0, top - pov(winPct(l))))] as [string, number])
  const own = lines.find((l) => l.pv[0] === uci)
  return { ...t, wp: Math.round(top), cands, best: lines[0].pv.slice(0, 7), line: own?.pv.slice(0, 7) ?? [uci], loss: cands.find((c) => c[0] === uci)?.[1] ?? (await costOf(fen, uci, top, analyse)) }
}
/** Custo de um lance fora da lista do motor. */
export async function costOf(fen: string, uci: string, top: number, analyse: Analyse): Promise<number> {
  const ch = safeChess(fen)
  playUci(ch, uci)
  if (ch.isCheckmate()) return 0
  const w = ch.isGameOver() ? 50 : winPct((await analyse(ch.fen(), { depth: 13 })).lines[0])
  return Math.round(Math.max(0, top - (turnOf(fen) === 'w' ? w : 100 - w)))
}

export const loadMasters = () => import('../data/mestres.json').then((m) => m.default as unknown as MasterGame[])

export type Grade = 'mestre' | 'igual' | 'bom' | 'fraco'
/** `loss` é o custo do lance do aluno. Um lance tão bom quanto o do mestre vale o mesmo que o dele. */
export function grade(played: string, master: string, loss: number, masterLoss: number): Grade {
  if (played === master) return 'mestre'
  if (loss < 5 || loss <= masterLoss) return 'igual'
  return loss < 10 ? 'bom' : 'fraco'
}
export const POINTS: Record<Grade, number> = { mestre: 3, igual: 3, bom: 1, fraco: 0 }
/** Cinco faixas, para a chance estimada não parecer medida exata. */
export const rarity = (p: number) => (p >= 60 ? 'a maioria escolheria' : p >= 30 ? 'cerca de um terço ou mais escolheria' : p >= 10 ? 'poucos escolheriam' : 'quase ninguém escolheria')
