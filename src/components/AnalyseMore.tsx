import { useStore } from '../lib/store'
import { useRecords } from '../lib/memory'
import { analyseNew, pending, recordsOf, stopAnalysis, useJob } from '../lib/scan'
import { toast } from '../lib/router'
import type { Report } from '../lib/profile'
import { leftOf, limitsOf } from '../lib/usage'
import LimitNote from './LimitNote'

/** Botões para analisar as partidas ainda sem registro, com andamento. */
export default function AnalyseMore() {
  const report = useStore((s) => s.profile.report) as Report | undefined
  const all = useRecords()
  const state = useStore((s) => s)
  const job = useJob()
  if (!report || !all) return null
  if (job)
    return (
      <div className="row" role="status">
        <span className="tag roxo">Partida {Math.min(job.done + 1, job.total)} de {job.total} · {Math.round(job.part * 100)}%</span>
        <button className="btn sm" onClick={stopAnalysis}>Parar depois desta</button>
      </div>
    )
  const quota = leftOf(state, 'deep')
  const all_ = pending(report, recordsOf(report, all)).length
  if (!all_) return <span className="small muted">Todas as partidas baixadas já foram analisadas.</span>
  if (!quota) return <LimitNote m="deep" />
  const left = Math.min(all_, quota)
  const run = async (n: number) => {
    const r = await analyseNew(n)
    if (r.error) toast(`A análise parou: ${r.error}`)
    else if (!r.saved) toast('Analisado, mas este navegador não deixou gravar')
    else toast(`${r.done} ${r.done === 1 ? 'partida analisada' : 'partidas analisadas'}`)
  }
  const sizes = [10, 40].filter((n) => n < left)
  return (
    <div className="row">
      {quota < 10 && quota < all_ && <span className="small">Restam {quota} {quota === 1 ? 'análise' : 'análises'} neste mês.</span>}
      {sizes.map((n, i) => <button key={n} className={'btn' + (i ? '' : ' pri')} onClick={() => run(n)}>Analisar {n} partidas</button>)}
      {left <= 40 && <button className={'btn' + (sizes.length ? '' : ' pri')} onClick={() => run(left)}>Analisar {left === 1 ? '1 partida' : left < all_ ? `${left} partidas` : `as ${left} restantes`}</button>}
      <span className="tiny muted">alguns segundos por partida{quota < 1000 && limitsOf(state).deep < 1000 && ` · ${quota} no plano até o fim do mês`}</span>
    </div>
  )
}
