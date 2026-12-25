/** Aviso de limite do plano. `Gate` decide ao montar: quem começou termina, mesmo que a última unidade tenha acabado de ser usada. */
import { useState } from 'react'
import { PLANS } from '../config/plans'
import { isMonthly, left, planOf, type Meter } from '../lib/usage'
import { useStore } from '../lib/store'

const WHAT: Record<Meter, [one: string, many: string, free: string]> = {
  deep: ['partida analisada lance a lance', 'partidas analisadas lance a lance', 'O que já foi analisado continua disponível.'],
  puzzles: ['puzzle novo', 'puzzles novos', 'A revisão e os erros das suas partidas continuam abertos.'],
  finals: ['rodada de finais', 'rodadas de finais', 'As revisões de finais continuam abertas.'],
  opponents: ['adversário preparado', 'adversários preparados', ''],
}
export default function LimitNote({ m }: { m: Meter }) {
  const plan = useStore((s) => PLANS[planOf(s)])
  const n = plan.limits[m]
  const [one, many, free] = WHAT[m]
  return (
    <div className="notice" role="status">
      O plano {plan.name} inclui {n} {n === 1 ? one : many} por {isMonthly(m) ? 'mês' : 'dia'}, e você já usou. Volta {isMonthly(m) ? 'no dia 1º' : 'amanhã'}. {free} <a href="#/planos">Comparar planos</a>
      {m === 'puzzles' && <> · <a href="#/taticas/revisao">Ir para a revisão</a></>}
    </div>
  )
}
export function Gate({ m, children }: { m: Meter; children: React.ReactNode }) {
  const [ok] = useState(() => left(m) > 0)
  return ok ? <>{children}</> : <LimitNote m={m} />
}
