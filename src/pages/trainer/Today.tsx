import { glide } from '../../lib/gestos'
import { useMemo } from 'react'
import { Icon } from '../../components/Icon'
import { buildPlan, TIMES, type Task } from '../../lib/plan'
import { finalsShare, levelGuess } from '../../lib/finais'
import { dayOf, phase, restDays } from '../../lib/ciclos'
import { useStore, useToday, setState, today } from '../../lib/store'
import type { GameRecord } from '../../lib/record'

/** Uma tarefa conta como feita quando é aberta: o app não consegue medir o treino inteiro, e a tela diz isso. */
export function usePlan(recs: GameRecord[]) {
  const s = useStore((x) => x)
  const day = useToday()
  const done = s.plan.day === today() ? s.plan.done : []
  // montado uma vez por dia e por tempo escolhido: não muda enquanto o aluno treina
  const tasks = useMemo(() => buildPlan(s, recs, s.plan.minutes), [recs, s.plan.minutes, s.plan.day, day]) // eslint-disable-line
  const open = (t: Task) => setState((x) => {
    const d = today()
    if (x.plan.day !== d) x.plan = { ...x.plan, day: d, done: [] }
    if (!x.plan.done.includes(t.id)) x.plan.done = [...x.plan.done, t.id]
  })
  return { tasks, done, open, minutes: s.plan.minutes }
}

export function PlanList({ recs }: { recs: GameRecord[] }) {
  const { tasks, done, open, minutes } = usePlan(recs)
  const cic = useStore((s) => s.ciclos.cur)
  const rest = cic && restDays(cic).includes(today())
  const ph = cic && phase(cic, dayOf())
  const total = tasks.reduce((a, t) => a + t.min, 0)
  return (
    <>
      <div className="row mb" style={{ justifyContent: 'space-between' }}>
        <h2 className="sec" style={{ margin: 0 }}>Treino de hoje{!rest && <span className="small muted"> · {total} min no total</span>}</h2>
        <div className="tabs" ref={glide} role="group" aria-label="Tempo disponível">
          {TIMES.map((t) => <button key={t} className={minutes === t ? 'on' : ''} aria-pressed={minutes === t} onClick={() => setState((s) => (s.plan = { ...s.plan, minutes: t }))}>{t} min</button>)}
        </div>
      </div>
      {ph?.k === 'descanso' && !rest && <p className="small muted">{cic!.mode === 'livre' ? `Ciclo ${ph.n - 1} concluído. O ciclo ${ph.n} abre amanhã. No modo flexível o resto do treino continua: é uma adaptação nossa, porque no método original há um dia inteiro sem xadrez.` : `Ciclo ${ph.n - 1} concluído. Amanhã é dia de descanso, sem xadrez. Retome em ${ph.until.split('-').reverse().join('/')}.`}</p>}
      <ol className="plan sumula-dia">
        {tasks.map((t) => {
          const did = done.includes(t.id)
          return (
            <li key={t.id}>
              <a href={t.href} onClick={() => open(t)} className={did ? 'did' : ''}>
                <Icon n={did ? 'check' : t.icon} />
                <span className="grow"><b>{t.title}</b><span className="small muted">{t.why}</span></span>
                <span className="plan-min">{did ? 'aberto hoje' : t.id === 'desc' ? '' : `${t.min} min`}</span>
              </a>
            </li>
          )
        })}
      </ol>
    </>
  )
}
export default function Today({ recs }: { recs: GameRecord[] }) {
  const share = useStore((s) => Math.round(finalsShare(levelGuess(s)) * 100))
  return (
    <div className="col" style={{ gap: 16, maxWidth: 820 }}>
      <PlanList recs={recs} />
      <p className="small muted">O plano junta o que venceu para revisão, a dificuldade mais frequente nas suas partidas que ainda não foi superada e um treino misturado. O tema principal se alterna entre as suas três maiores dificuldades. No seu nível, táticas e finais dividem o tempo dos dois cursos em cerca de {100 - share}% e {share}%.</p>
    </div>
  )
}
