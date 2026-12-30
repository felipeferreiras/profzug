import { calibration, CALIB_MIN } from '../lib/calibra'
import { useStore } from '../lib/store'

/** Confiança declarada contra acerto real, e o índice de falso alarme. */
export default function Calibragem() {
  const labs = useStore((s) => s.labs)
  const c = calibration(labs)
  if (!c.n && !c.alarm.of) return null
  return (
    <section aria-label="Confiança e acerto">
      <h2 className="sec">Confiança e acerto</h2>
      <p className="sec-intro">Na Partida real, você diz o quanto confia no lance antes de ver a resposta. {c.n > 0 && c.text}</p>
      <table className="tbl">
        <thead><tr><th>Você disse</th><th>Lances certos</th><th>Acerto</th></tr></thead>
        <tbody>
          {c.rows.map((r) => <tr key={r.id}><td>{r.t}</td><td>{r.n ? `${r.ok} de ${r.n}` : 'nenhum ainda'}</td><td>{r.pct === null ? 'amostra pequena' : `${r.pct}%`}</td></tr>)}
          <tr><td>Falso alarme</td><td>{c.alarm.of ? `${c.alarm.n} de ${c.alarm.of} posições calmas` : 'nenhum ainda'}</td><td>{c.alarm.pct === null ? 'amostra pequena' : `${c.alarm.pct}%`}</td></tr>
        </tbody>
      </table>
      <p className="tiny muted" style={{ marginBottom: 0 }}>Falso alarme é ver um ganho onde não havia nada forçado. As porcentagens aparecem com {CALIB_MIN} respostas ou mais.</p>
    </section>
  )
}
