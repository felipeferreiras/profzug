/** Rótulos de cada erro (vários ao mesmo tempo) e a evidência que os sustenta. Só fatos do tabuleiro e do relógio. */
import { themesOf, RELIABLE, type Theme } from './themes'
import { safeChess, playUci } from './chessutil'
import { spots, binomTail, type Spot } from './coach'
import { wilson, trustOf, type Trust } from './stats'
import type { GameRecord } from './record'

export type Group = 'tatica' | 'chance' | 'defesa' | 'vantagem' | 'final' | 'relogio'
export const GROUPS: Record<Group, string> = {
  tatica: 'Tática que você sofreu', chance: 'Tática que você deixou passar', defesa: 'Defesa', vantagem: 'Resultado e vantagem', final: 'Finais', relogio: 'Relógio',
}
export const THEME_NAME: Record<Theme, string> = {
  garfo: 'Garfo', cravada: 'Cravada', espeto: 'Espeto', ataqueDescoberto: 'Ataque descoberto', xequeDuplo: 'Xeque duplo', pecaSolta: 'Peça sem defesa', desvio: 'Desvio', atracao: 'Atração',
  eliminacaoDefensor: 'Eliminação do defensor', sacrificio: 'Sacrifício', primeiraFileira: 'Mate do corredor', mateAbafado: 'Mate abafado', mate: 'Mate', promocao: 'Promoção',
}
const FACTS: Record<string, [Group, string]> = {
  'd:ameaca': ['defesa', 'Ameaça que já existia e foi ignorada'],
  'd:resposta': ['defesa', 'Ameaça respondida do jeito errado'],
  'd:retomada': ['defesa', 'Não retomar a peça trocada'],
  'v:ganha': ['vantagem', 'Vantagem grande desperdiçada'],
  'v:igual': ['vantagem', 'Posição igual que ficou perdida'],
  'f:final': ['final', 'Erro no final'],
  'r:apuro': ['relogio', 'Erro com menos de 10% do relógio'],
  'r:pressa': ['relogio', 'Lance rápido em posição decisiva'],
}
export function labelInfo(id: string): { group: Group; label: string } {
  if (FACTS[id]) return { group: FACTS[id][0], label: FACTS[id][1] }
  const [side, theme] = id.split(':')
  return { group: side === 't' ? 'tatica' : 'chance', label: THEME_NAME[theme as Theme] ?? theme }
}

const memo = new WeakMap<object, string[]>()
export function labelsOf(s: Spot): string[] {
  const { game, move } = s
  const e = move.err
  if (!e) return []
  const hit = memo.get(move)
  if (hit) return hit
  const out: string[] = []
  const good = (l: Theme[]) => l.filter((t) => RELIABLE.includes(t))
  const ch = safeChess(e.fen)
  if (playUci(ch, move.uci) && e.reply.length && move.loss >= 12) {
    // só chama de tática sofrida se a resposta de fato pune: mate ou material
    if (e.motif !== 'posicional') for (const t of good(themesOf(ch.fen(), e.reply))) out.push('t:' + t)
  }
  if (e.kind !== 'sofrido' && /ganha|mate|garfo|sem defesa/i.test(e.why) || e.kind === 'chance' || e.motif === 'mate') {
    if (e.kind !== 'sofrido') for (const t of good(themesOf(e.fen, e.line))) out.push('c:' + t)
  }
  if (move.threat?.o === 'ignorada') out.push('d:ameaca')
  if (move.threat?.o === 'mal') out.push('d:resposta')
  const prev = game.moves[move.ply - 2]
  if (prev?.includes('x') && prev.replace(/[+#]|=.*/g, '').slice(-2) === e.best.slice(2, 4) && move.uci.slice(2, 4) !== e.best.slice(2, 4)) out.push('d:retomada')
  const after = move.wp - move.loss
  if (move.wp >= 75 && after < 60) out.push('v:ganha')
  else if (move.wp >= 40 && move.wp <= 60 && after < 25) out.push('v:igual')
  if (move.phase === 'final') out.push('f:final')
  if (move.left !== undefined && game.initial && move.left < game.initial * 0.1) out.push('r:apuro')
  else if (move.crit && move.t !== undefined && move.t <= 2) out.push('r:pressa')
  memo.set(move, out)
  return out
}

export interface Evidence {
  /** ocorrências, posições distintas e partidas com o erro */
  n: number
  distinct: number
  games: number
  total: number
  /** a cada 100 lances do aluno */
  rate: number
  /** % das partidas em que apareceu, com intervalo de 95% */
  share: number
  ci: [number, number]
  /** perda média por ocorrência */
  cost: number
  last: number
  trend: 'subindo' | 'caindo' | 'estável' | null
  trust: Trust
}
/** `list`: ocorrências do erro; `games`: todas as partidas analisadas. */
export function evidenceOf(list: Spot[], games: GameRecord[]): Evidence {
  const with_ = new Set(list.map((s) => s.game.key)).size
  const moves = games.reduce((x, g) => x + g.my.length, 0)
  const sorted = [...games].sort((a, b) => a.date - b.date)
  const half = Math.floor(sorted.length / 2)
  let trend: Evidence['trend'] = null
  if (sorted.length >= 20) {
    const old = new Set(sorted.slice(0, half).map((g) => g.key))
    const a = list.filter((s) => old.has(s.game.key)).length
    const b = list.length - a
    const p = sorted.slice(half).reduce((x, g) => x + g.my.length, 0) / Math.max(1, moves)
    trend = !list.length ? 'estável' : binomTail(b, list.length, p) < 0.1 ? 'caindo' : binomTail(a, list.length, 1 - p) < 0.1 ? 'subindo' : 'estável'
  }
  return {
    n: list.length, distinct: new Set(list.map((s) => s.move.err!.fen.split(' ').slice(0, 4).join(' ') + s.move.uci)).size, games: with_, total: games.length,
    rate: moves ? Math.round((list.length / moves) * 1000) / 10 : 0, share: games.length ? Math.round((with_ / games.length) * 100) : 0, ci: wilson(with_, games.length),
    cost: list.length ? Math.round(list.reduce((x, s) => x + s.move.loss, 0) / list.length) : 0, last: Math.max(0, ...list.map((s) => s.game.date)), trend,
    // poucos casos não sustentam conclusão, mesmo com muitas partidas
    trust: list.length < 5 ? 'baixa' : trustOf(games.length),
  }
}
export interface LabelRow { id: string; group: Group; label: string; spots: Spot[] }
export function labelRows(games: GameRecord[], among: Spot[] = spots(games)): LabelRow[] {
  const by = new Map<string, Spot[]>()
  for (const s of among) for (const id of labelsOf(s)) by.set(id, [...(by.get(id) ?? []), s])
  return [...by].map(([id, l]) => ({ id, ...labelInfo(id), spots: l })).sort((a, b) => b.spots.length - a.spots.length)
}
