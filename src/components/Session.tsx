/** Sessão de puzzles com começo, meio e fim. No fim, os que precisaram de ajuda voltam sem mexer no rating. */
import { useRef, useState, type ReactNode } from 'react'
import { Gate } from './LimitNote'
import PuzzlePlayer, { type PuzzleSpec } from './PuzzlePlayer'
import SessionEnd from './SessionEnd'
import type { Step } from './NextSteps'
import { helped, type Outcome, type Place } from '../lib/aprendizado'
import type { Meter } from '../lib/usage'

export interface Ex { spec: PuzzleSpec; onResult: (ok: boolean, info: { hint: boolean }) => void; place?: Place; foot?: ReactNode }
export interface Done { ex: Ex; o: Outcome }
export default function Session({ next, size = 10, gate, steps = [], note, again = 'Nova sessão', done: given }: { /** próximo exercício, fora os já feitos; null encerra */ next: (done: string[]) => Ex | null; size?: number; gate?: Meter; steps?: (Step | false | null)[]; note?: string; again?: string; /** sessão feita em outra tela: mostra o resumo e cuida só da revisão */ done?: Done[] }) {
  const [cur, setCur] = useState<Ex | null>(() => (given ? null : next([])))
  const [queue, setQueue] = useState<Ex[] | null>(null)
  const [at, setAt] = useState(0)
  const [run, setRun] = useState(0)
  const [over, setOver] = useState(!!given)
  const log = useRef<Done[]>(given ?? [])
  const [, bump] = useState(0)
  const ex = queue ? queue[at] : cur
  const advance = () => {
    if (queue) return at + 1 < queue.length ? setAt(at + 1) : setOver(true)
    const n = log.current.length < size ? next(log.current.map((x) => x.ex.spec.id)) : null
    if (n) setCur(n)
    else setOver(true)
  }
  const restart = (q: Ex[] | null) => {
    log.current = []
    setQueue(q)
    setAt(0)
    setRun(run + 1)
    if (!q) setCur(next([]))
    setOver(false)
  }
  const done = log.current.length
  if (over || !ex) return done ? (
    <SessionEnd list={log.current.map((x) => x.o)} review={!!queue} note={note}
      onReview={() => restart(log.current.filter((x) => helped(x.o)).map((x) => x.ex))}
      steps={[!given && { onClick: () => restart(null), label: again, icon: 'play' }, ...steps]} />
  ) : null
  const player = (
    <PuzzlePlayer key={ex.spec.id + run} spec={ex.spec} learn={!queue} place={queue ? undefined : ex.place} nextLabel={(queue ? at + 1 >= queue.length : done >= size) ? 'Ver o resumo' : undefined}
      onResult={queue ? () => {} : ex.onResult}
      onOutcome={(o) => { log.current.push({ ex, o }); bump((x) => x + 1) }}
      onNext={advance} />
  )
  const total = queue ? queue.length : size
  return (
    <div className="col">
      <div className="row session-top">
        <span className="small muted">{queue ? 'Revisão' : 'Sessão'}: {Math.min(done + (log.current[done - 1]?.ex === ex ? 0 : 1), total)} de {total}</span>
        <span className="pips" aria-hidden>{Array.from({ length: total }, (_, i) => <i key={i} className={log.current[i] ? 'k-' + ({ primeira: 'a', dica: 'b', nova: 'b', solucao: 'c', erro: 'c' } as const)[log.current[i].o] : ''} />)}</span>
        {done > 0 && done < total && <button className="btn sm ghost" onClick={() => setOver(true)}>Encerrar e ver o resumo</button>}
      </div>
      {gate && !queue ? <Gate key={ex.spec.id + run} m={gate}>{player}</Gate> : player}
      {ex.foot}
    </div>
  )
}
