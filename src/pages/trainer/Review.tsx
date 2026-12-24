/** Conferir diagnósticos: o aluno ou o professor diz se cada rótulo está certo. */
import { useMemo, useState } from 'react'
import Board from '../../components/Board'
import { precision, sample, type Verdict } from '../../lib/checks'
import { GROUPS, labelInfo } from '../../lib/evidence'
import { formatLine, playUci, safeChess, uciLineToSan } from '../../lib/chessutil'
import { bestSan, type GameRecord } from '../../lib/record'
import { setState, useStore } from '../../lib/store'
import { toast } from '../../lib/router'
import { fenAt } from './Spots'

const NAMES: Record<Verdict, string> = { certo: 'Certo', errado: 'Errado', duvida: 'Não sei' }
export default function Review({ recs }: { recs: GameRecord[] }) {
  const checks = useStore((s) => s.checks)
  const list = useMemo(() => sample(recs), [recs])
  const [i, setI] = useState(() => Math.max(0, list.findIndex((c) => !checks[c.id])))
  const cur = list[Math.min(i, list.length - 1)]
  const rows = useMemo(() => precision(checks), [checks])
  const pos = useMemo(() => {
    if (!cur) return null
    const { game, move } = cur.spot
    const fen = fenAt(game, move.ply)
    const c = safeChess(fen)
    playUci(c, move.uci)
    return { fen, after: c.fen() }
  }, [cur])
  if (!cur || !pos) return <p className="muted">Ainda não há erros rotulados para conferir. Analise mais partidas.</p>
  const { game, move } = cur.spot
  const e = move.err!
  const info = labelInfo(cur.label)
  const mark = checks[cur.id]
  const done = list.filter((c) => checks[c.id]).length
  const set = (v: Verdict) => {
    setState((s) => { s.checks[cur.id] = { v, l: cur.label, n: s.checks[cur.id]?.n ?? '', at: Date.now() } })
    if (!mark && i + 1 < list.length) setI(i + 1)
  }
  const note = (n: string) => setState((s) => { if (s.checks[cur.id]) s.checks[cur.id].n = n.slice(0, 400) })
  const copy = () => {
    const text = ['Conferência dos diagnósticos', '', ...rows.map((r) => `${r.name}. Certos: ${r.ok}; errados: ${r.bad}; dúvida: ${r.doubt}`), '', ...list.filter((c) => checks[c.id]).map((c) => `[${NAMES[checks[c.id].v]}] ${labelInfo(c.label).label} | ${fenAt(c.spot.game, c.spot.move.ply)} | jogado ${c.spot.move.san}${checks[c.id].n ? ` | ${checks[c.id].n}` : ''}`)].join('\n')
    navigator.clipboard.writeText(text).then(() => toast('Conferência copiada'), () => toast('O navegador não deixou copiar'))
  }
  return (
    <div className="col" style={{ gap: 18 }}>
      <p className="muted" style={{ margin: 0, maxWidth: 680 }}>O programa classifica cada erro por regras. Diga se a classificação está certa; se você tem professor, peça a ele. São {list.length} casos, de todos os tipos que aparecem nas suas partidas.</p>
      <div className="spots">
        <div className="spots-board"><Board fen={pos.fen} orientation={game.color} movable="none" autoShapes={[{ orig: move.uci.slice(0, 2), dest: move.uci.slice(2, 4), brush: 'R' }, { orig: e.best.slice(0, 2), dest: e.best.slice(2, 4), brush: 'G' }]} /></div>
        <div className="col spots-side">
          <span className="small muted">Caso {i + 1} de {list.length} · {done} {done === 1 ? 'conferido' : 'conferidos'}</span>
          <div><span className="small muted">{GROUPS[info.group]}</span><h3 style={{ margin: 0 }}>{info.label}</h3></div>
          <div className="small">
            <p style={{ marginBottom: 4 }}>Jogado: <b>{formatLine(pos.fen, [move.san])}</b>, {Math.round(move.loss)} pontos perdidos. {e.why}</p>
            {e.reply.length > 0 && <p style={{ marginBottom: 4 }}>Resposta: {formatLine(pos.after, uciLineToSan(pos.after, e.reply, 5))}.</p>}
            <p style={{ marginBottom: 4 }}>Melhor: <b>{bestSan(e)}</b>, {formatLine(e.fen, uciLineToSan(e.fen, e.line, 5))}.</p>
          </div>
          <div className="row" role="group" aria-label="A classificação está certa?">
            {(Object.keys(NAMES) as Verdict[]).map((v) => <button key={v} className={'btn' + (mark?.v === v ? ' pri' : '')} aria-pressed={mark?.v === v} onClick={() => set(v)}>{NAMES[v]}</button>)}
          </div>
          {mark && <label className="small">Observação<textarea className="input" key={cur.id} defaultValue={mark.n} maxLength={400} onBlur={(ev) => note(ev.target.value)} /></label>}
          <div className="row">
            <button className="btn sm" disabled={!i} onClick={() => setI(i - 1)}>Anterior</button>
            <button className="btn sm" disabled={i + 1 >= list.length} onClick={() => setI(i + 1)}>Próximo</button>
            <a className="small" href={`#/analise/fen/${encodeURIComponent(pos.fen)}`}>Analisar posição</a>
          </div>
        </div>
      </div>
      {rows.length > 0 && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <h3>Resultado até agora</h3>
          <table className="tbl"><thead><tr><th>Classificação</th><th>Certos</th><th>Errados</th><th>Dúvida</th><th>Acerto real provável</th></tr></thead><tbody>
            {rows.map((r) => <tr key={r.label}><td>{r.name}</td><td>{r.ok}</td><td>{r.bad}</td><td>{r.doubt}</td><td>{r.ok + r.bad >= 3 ? `${r.lo} a ${r.hi}%` : 'poucos casos'}</td></tr>)}
          </tbody></table>
          <button className="btn sm mt" onClick={copy}>Copiar conferência</button>
        </div>
      )}
    </div>
  )
}
