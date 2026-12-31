/** Tempo ativo e o que ficou na memória: quanto rende cada hora de treino. */
import { addDays } from './ciclos'
import { treinou } from './missao'
import { getState, setState, today, type State } from './store'

const TICK = 15
/** Sem toque, tecla ou rolagem por esse tempo, a pessoa saiu da frente: o relógio para. */
const AWAY = 90
/** Antes disso a conta por hora oscila demais. */
export const RITMO_MIN = { hours: 2, kept: 10 }

/** Acertos de revisão feitos pelo menos um dia depois da vez anterior. */
export const keptOf = (s: Pick<State, 'srs' | 'repertoire' | 'finals'>) =>
  [...Object.values(s.srs), ...Object.values(s.repertoire), ...Object.values(s.finals).map((f) => f?.srs)].reduce((a, x) => a + (x?.kept ?? 0), 0)

export function addTime(time: State['time'], day: string, secs: number, kept: number): State['time'] {
  const from = addDays(day, -366)
  const [a, b] = time[day] ?? [0, 0]
  return { ...Object.fromEntries(Object.entries(time).filter(([d]) => d > from)), [day]: [a + secs, b + Math.max(0, kept)] }
}
export function rhythm(time: State['time'], day: string, days: number) {
  const from = addDays(day, 1 - days)
  let secs = 0, kept = 0, used = 0
  for (const [d, [s, k]] of Object.entries(time)) if (d >= from && d <= day) { secs += s; kept += k; used++ }
  const hours = secs / 3600
  return { secs, kept, days: used, perHour: hours >= RITMO_MIN.hours && kept >= RITMO_MIN.kept ? Math.round((kept / hours) * 10) / 10 : null }
}
export const clock = (secs: number) => { const m = Math.round(secs / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` }

/** Conta de 15 em 15 segundos, só com a página à vista e alguém mexendo nela. */
export function watchTime(): () => void {
  let last = performance.now()
  let kept = keptOf(getState())
  const touch = () => { last = performance.now() }
  const EV = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const
  EV.forEach((e) => window.addEventListener(e, touch, { passive: true }))
  const t = setInterval(() => {
    const k = keptOf(getState())
    const gain = k - kept
    kept = k
    const on = !document.hidden && performance.now() - last < AWAY * 1000
    if (on || gain > 0) setState((s) => { s.time = addTime(s.time, today(), on ? TICK : 0, gain) })
    if (on) treinou(0, TICK)
  }, TICK * 1000)
  return () => { clearInterval(t); EV.forEach((e) => window.removeEventListener(e, touch)) }
}
