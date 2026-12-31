/** O que o aluno resolveu sozinho e onde precisou de ajuda. Conta uma vez por exercício, no desfecho. */
import { addDays } from './ciclos'
import { treinou } from './missao'
import { getState, setState, today, type State } from './store'

export const OUTCOMES = ['primeira', 'dica', 'nova', 'solucao', 'erro'] as const
export type Outcome = (typeof OUTCOMES)[number]
export type Area = 'taticas' | 'finais' | 'repertorio'
export const AREAS: [Area, string][] = [['taticas', 'Táticas'], ['finais', 'Finais'], ['repertorio', 'Repertório']]
export type Counts = Record<Outcome, number>
/** Um ano basta para comparar; o resto sairia só ocupando espaço. */
const KEEP = 366

export const none = (): Counts => ({ primeira: 0, dica: 0, nova: 0, solucao: 0, erro: 0 })
export const helped = (o: Outcome) => o !== 'primeira'
/** Dica usada vale como ajuda mesmo que o acerto venha depois de um erro. */
export const outcomeOf = (o: { tries: number; hint: boolean }): Outcome => (o.hint ? 'dica' : o.tries ? 'nova' : 'primeira')
export function tally(list: Outcome[]): Counts {
  const c = none()
  for (const o of list) c[o]++
  return c
}
export const totalOf = (c: Counts) => OUTCOMES.reduce((a, o) => a + c[o], 0)

export function addOutcome(learn: State['learn'], area: Area, o: Outcome, day: string): State['learn'] {
  const from = addDays(day, -KEEP)
  const out = Object.fromEntries(Object.entries(learn).filter(([d]) => d > from))
  const row = [...(out[day]?.[area] ?? OUTCOMES.map(() => 0))]
  row[OUTCOMES.indexOf(o)]++
  out[day] = { ...out[day], [area]: row }
  return out
}
export function logOutcome(area: Area, o: Outcome) {
  setState((s) => { s.learn = addOutcome(s.learn, area, o, today()) })
  // olhar a solução não é treinar: não fecha passo da missão
  if (o !== 'solucao') treinou(1)
}

/** Soma dos últimos `days` dias, de uma área ou de todas. */
export function learned(learn: State['learn'], day: string, days: number, area?: Area): Counts {
  const from = addDays(day, 1 - days)
  const c = none()
  for (const [d, areas] of Object.entries(learn)) {
    if (d < from || d > day) continue
    for (const [a, row] of Object.entries(areas)) if (!area || a === area) OUTCOMES.forEach((o, i) => { c[o] += row[i] ?? 0 })
  }
  return c
}

/* ───────── última posição ───────── */
export interface Last { fen: string; side: 'w' | 'b'; title: string; href: string; at: number; done: boolean; /** o que muda ao voltar, quando a mesma posição não reabre */ note?: string }
export type Place = Pick<Last, 'title' | 'href' | 'note'>
/** Guarda onde o aluno está. `side` é a cor que ele joga. */
export function remember(p: Place, fen: string, side: 'w' | 'b', done = false) {
  const l = getState().last
  if (l && l.fen === fen && l.href === p.href && l.done === done) return
  setState((s) => { s.last = { ...p, fen, side, at: Date.now(), done } })
}
export function closeLast(fen: string) {
  const l = getState().last
  if (l && !l.done && l.fen === fen) setState((s) => { s.last!.done = true })
}
/** Já usou a plataforma? Quem ainda não usou vê a apresentação. */
export const started = (s: State) => s.xp > 0 || !!s.last || !!s.profile.report || !!s.ciclos.cur || !!s.ciclos.entry || !!s.finalsCourse.level || s.studies.length > 0 || !!s.name
