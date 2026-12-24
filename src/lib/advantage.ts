/** Conversão de vantagens e salvamento de posições inferiores. Um episódio por partida: a mesma vantagem não conta duas vezes. */
import type { GameRecord, MyMove } from './record'
import type { Spot } from './coach'
import { THREATS, patternOf } from './coach'

export const WIN = 75
export const LOSE = 25
/** Lances seguidos do aluno para a situação contar. */
export const HOLD = 3
export interface Episode { game: GameRecord; from: MyMove; turn?: Spot; ok: boolean }

function start(my: MyMove[], f: (wp: number) => boolean): number {
  let run = 0
  for (let i = 0; i < my.length; i++) {
    run = f(my[i].wp) ? run + 1 : 0
    if (run >= HOLD) return i - HOLD + 1
  }
  return -1
}
export function advantageReport(games: GameRecord[]) {
  const wins: Episode[] = []
  const saves: Episode[] = []
  for (const g of games) {
    const w = start(g.my, (x) => x >= WIN)
    if (w >= 0) {
      // primeiro lance em que a vantagem deixou de ser clara
      const bad = g.my.slice(w).find((m) => m.loss >= 10 && m.wp - m.loss < 60)
      wins.push({ game: g, from: g.my[w], ok: g.result === 'win', ...(bad && { turn: { game: g, move: bad } }) })
    }
    const l = start(g.my, (x) => x <= LOSE)
    // se já teve vantagem antes, é a mesma história contada acima
    if (l >= 0 && (w < 0 || l < w)) saves.push({ game: g, from: g.my[l], ok: g.result !== 'loss' })
  }
  const wasted = wins.filter((e) => !e.ok)
  const why = new Map<string, number>()
  for (const e of wasted) {
    const c = causeOf(e)
    why.set(c, (why.get(c) ?? 0) + 1)
  }
  return { wins, saves, wasted, converted: wins.length - wasted.length, saved: saves.filter((e) => e.ok).length, causes: [...why].sort((a, b) => b[1] - a[1]) }
}
/** O que estava acontecendo no lance que mudou a partida. */
export function causeOf(e: Episode): string {
  const t = e.turn?.move
  if (!t) return 'Sem um erro único: tempo, abandono ou perda aos poucos'
  if (t.left !== undefined && e.game.initial && t.left < e.game.initial * 0.1) return 'Pouco tempo no relógio'
  if (t.threat && t.threat.o !== 'ok') return `Ameaça não resolvida (${THREATS[t.threat.k].toLowerCase()})`
  if (t.trade) return 'Troca que ajudou o adversário'
  if (t.err && patternOf(t.err, t.phase).startsWith('mate')) return 'Mate permitido ou perdido'
  if (t.phase === 'final') return 'Técnica de final'
  if (t.err && !patternOf(t.err, t.phase).startsWith('posicional')) return 'Perda de material'
  return 'Contrajogo do adversário'
}
