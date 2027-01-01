/** Um foco por dia, tirado do Raio-X, e se ele coube na missão. */
import { usePlan } from '../pages/trainer/Today'
import { buildPlan, hasFocus, postponed, weekFocus } from '../lib/plan'
import type { Report } from '../lib/profile'
import type { GameRecord } from '../lib/record'
import { today, useDemo, useStore } from '../lib/store'

export const weekday = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
export default function Focos({ report, recs, ready }: { report: Report; recs: GameRecord[]; ready: boolean }) {
  const s = useStore((x) => x)
  const demo = useDemo()
  const { tasks, missao } = usePlan(recs, ready)
  return (
    <section>
      <h2 className="sec">Focos da semana{demo ? ' (demonstração)' : ''}</h2>
      <p className="sec-intro">Um por dia. Entra na missão quando cabe no tempo que você escolheu.</p>
      <ol className="plan">
        {weekFocus(report.plan ?? [], today(), s.ciclos.cur).map((w, i) => (
          <li key={w.day}>{w.focus ? <a href={w.focus.route}><span className="week-day">{i ? weekday(w.day) : 'Hoje'}</span><span className="grow"><b>{w.focus.title}</b>{i === 0 && <span className="small">{hasFocus(missao.passos, w.focus) ? 'Está na missão de hoje' : hasFocus(missao.extras, w.focus) ? 'Está nos treinos extras de hoje' : postponed(tasks, w.focus, s.plan.minutes, (m) => buildPlan(s, recs, m))}</span>}<span className="small muted">{w.focus.why.replace(/(\d)\.(\d)/g, '$1,$2')}</span></span></a>
            : <div className="week-off"><span className="week-day">{i ? weekday(w.day) : 'Hoje'}</span>Descanso dos ciclos, sem xadrez</div>}</li>
        ))}
      </ol>
    </section>
  )
}
