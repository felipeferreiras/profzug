/** Lances da linha e botões para ver de novo, voltar e avançar. */
import { Icon } from './Icon'
import type { Sequence } from '../lib/useSequence'

export default function SeqControls({ q, label = 'Sequência da solução' }: { q: Sequence; label?: string }) {
  if (!q.n) return null
  return (
    <div className="seq" role="group" aria-label={label}>
      <div className="seq-moves">
        {q.list.slice(1).map((b, i) => <button key={i} className={'mv' + (q.at === i + 1 ? ' cur' : '')} aria-current={q.at === i + 1 ? 'step' : undefined} onClick={() => q.go(i + 1)}>{b.san}</button>)}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn sm" disabled={!q.at} onClick={() => q.go(q.at - 1)}><Icon n="ant" />Voltar</button>
        <button className="btn sm" disabled={q.at >= q.n} onClick={() => q.go(q.at + 1)}>Avançar<Icon n="prox" /></button>
        <button className="btn sm ghost" disabled={q.auto || !q.at} onClick={q.replay}><Icon n="retry" />Ver de novo</button>
      </div>
    </div>
  )
}
