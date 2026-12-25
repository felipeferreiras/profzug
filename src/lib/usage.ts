/** Consumo por dia ou por mês e o que ainda cabe no plano. */
import { ENFORCE, PLANS, type Limits, type PlanId } from '../config/plans'
import { getState, setState, today, useStore, type State } from './store'

export type Meter = 'deep' | 'puzzles' | 'finals' | 'opponents'
const MONTHLY: Record<Meter, boolean> = { deep: true, opponents: true, puzzles: false, finals: false }
type S = Pick<State, 'settings' | 'usage'>

/** `settings.plan` é a simulação escolhida na página de planos. */
export const planOf = (s: Pick<State, 'settings'>): PlanId => s.settings.plan ?? (ENFORCE ? 'gratis' : 'pro')
export const limitsOf = (s: Pick<State, 'settings'>): Limits => PLANS[planOf(s)].limits
const period = (m: Meter, day: string) => (MONTHLY[m] ? day.slice(0, 7) : day)
export const usedOf = (s: S, m: Meter, day = today()) => (s.usage[m]?.p === period(m, day) ? s.usage[m]!.n : 0)
export const leftOf = (s: S, m: Meter, day = today()) => Math.max(0, limitsOf(s)[m] - usedOf(s, m, day))
export const left = (m: Meter) => leftOf(getState(), m)
export function spend(m: Meter, n = 1) {
  setState((s) => { s.usage[m] = { p: period(m, today()), n: usedOf(s, m) + n } })
}
export const useLimits = () => useStore((s) => limitsOf(s))
export const isMonthly = (m: Meter) => MONTHLY[m]
