/** Finais com até 7 peças: o resultado exato, na tabela pública do Lichess. Só a posição é enviada. */
import { piecesFromFen, safeChess } from './chessutil'
import type { GameRecord } from './record'

export type Verdict = 'vitória' | 'empate' | 'derrota'
const OF: Record<string, Verdict> = { win: 'vitória', 'syzygy-win': 'vitória', loss: 'derrota', 'syzygy-loss': 'derrota', draw: 'empate', 'cursed-win': 'empate', 'blessed-loss': 'empate' }
const FLIP: Record<Verdict, Verdict> = { vitória: 'derrota', empate: 'empate', derrota: 'vitória' }
export interface TbMove { uci: string; san: string; v: Verdict | null }
export interface TbResult { v: Verdict | null; moves: TbMove[] }
const cache = new Map<string, TbResult>()
/** Sem resposta neste prazo, a tela segue sem a tabela e avisa. */
export const TIMEOUT = 8000
export const NO_TABLE = 'Resultado exato indisponível agora.'

/** Acima de 7 peças não há tabela pública: o que existe é avaliação do motor. */
export const beyond = (fen: string) => piecesFromFen(fen).length > 7
export const eligible = (fen: string) => piecesFromFen(fen).length <= 7 && !/[KQkq]/.test(fen.split(' ')[2] ?? '')
export function parseTable(j: { category?: string; moves?: { uci: string; san: string; category: string }[] }): TbResult {
  const v = (c?: string) => OF[c ?? ''] ?? null
  // a categoria de cada lance vem do ponto de vista do adversário
  return { v: v(j.category), moves: (j.moves ?? []).map((m) => ({ uci: m.uci, san: m.san, v: v(m.category) ? FLIP[v(m.category)!] : null })) }
}
/** Partida acabada no tabuleiro não precisa de consulta. */
export function local(fen: string): TbResult | null {
  const ch = safeChess(fen)
  if (ch.isCheckmate()) return { v: 'derrota', moves: [] }
  if (ch.isStalemate() || ch.isInsufficientMaterial()) return { v: 'empate', moves: [] }
  return null
}
export async function probe(fen: string): Promise<TbResult> {
  const hit = cache.get(fen)
  if (hit) return hit
  const over = local(fen)
  if (over) return over
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), TIMEOUT)
  let j: Parameters<typeof parseTable>[0]
  try {
    const r = await fetch('https://tablebase.lichess.ovh/standard?fen=' + encodeURIComponent(fen.replace(/ /g, '_')), { signal: stop.signal })
    if (!r.ok) throw new Error(r.status === 429 ? 'A tabela pediu para esperar um minuto.' : `${NO_TABLE} A tabela de finais não respondeu.`)
    j = await r.json()
  } catch (e) {
    throw (e as Error).name === 'AbortError' || e instanceof TypeError ? new Error(`${NO_TABLE} A tabela de finais demorou ou está fora do ar.`) : e
  } finally {
    clearTimeout(timer)
  }
  const out = parseTable(j)
  // posição fora da cobertura não fica guardada: a próxima consulta pergunta de novo
  if (out.v) cache.set(fen, out)
  return out
}
export interface Slip { ply: number; fen: string; from: Verdict; to: Verdict; best: string[] }
/** Lances do aluno que mudaram o resultado teórico. Uma consulta por vez. */
export async function checkEnding(g: GameRecord, onStep?: (i: number, n: number) => void): Promise<{ checked: number; slips: Slip[] }> {
  const ch = safeChess()
  const todo: { ply: number; fen: string; uci: string }[] = []
  g.moves.forEach((san, i) => {
    const fen = ch.fen()
    const mine = ch.turn() === g.color
    try {
      const m = ch.move(san)
      if (mine && eligible(fen)) todo.push({ ply: i + 1, fen, uci: m.from + m.to + (m.promotion ?? '') })
    } catch {
      /* partida cortada */
    }
  })
  const slips: Slip[] = []
  const list = todo.slice(0, 40)
  const rank = { vitória: 2, empate: 1, derrota: 0 }
  for (let i = 0; i < list.length; i++) {
    onStep?.(i + 1, list.length)
    const t = await probe(list[i].fen)
    const played = t.moves.find((m) => m.uci === list[i].uci)
    if (t.v && played?.v && rank[played.v] < rank[t.v]) slips.push({ ...list[i], from: t.v, to: played.v, best: t.moves.filter((m) => m.v === t.v).map((m) => m.san) })
  }
  return { checked: list.length, slips }
}
