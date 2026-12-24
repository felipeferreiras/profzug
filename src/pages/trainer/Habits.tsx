import { useMemo, useState } from 'react'
import Spots from './Spots'
import { heatmap, habits, clockReport } from '../../lib/habits'
import { ERR, type GameRecord } from '../../lib/record'
import { br } from '../../lib/coach'

const PIECES = [['', 'Todas'], ['p', 'Peões'], ['n', 'Cavalos'], ['b', 'Bispos'], ['r', 'Torres'], ['q', 'Dama'], ['k', 'Rei']]
const PHASES = [['', 'Partida toda'], ['abertura', 'Abertura'], ['meio-jogo', 'Meio-jogo'], ['final', 'Final']]
const F = 'abcdefgh'
/** Com menos lances que isso a taxa da casa não significa nada. */
const MIN = 5

export default function Habits({ recs }: { recs: GameRecord[] }) {
  const [piece, setPiece] = useState('')
  const [phase, setPhase] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const h = useMemo(() => heatmap(recs, { piece: piece || undefined, phase: phase || undefined }), [recs, piece, phase])
  const facts = useMemo(() => habits(recs), [recs])
  const clock = useMemo(() => clockReport(recs), [recs])
  const cell = (sq: string) => h.cells.find((c) => c.sq === sq)
  const cur = sel ? cell(sel) : undefined
  const pct = (x: number) => br(Math.round(x * 1000) / 10) + '%'
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="grid g2">
        <div className="card">
          <h3>Onde seus lances dão errado</h3>
          <div className="row mb">
            <label className="small">Peça <select className="input" value={piece} onChange={(e) => setPiece(e.target.value)}>{PIECES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            <label className="small">Fase <select className="input" value={phase} onChange={(e) => setPhase(e.target.value)}>{PHASES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          </div>
          <div className="heatboard" role="group" aria-label="Erros por casa de destino">
            {[8, 7, 6, 5, 4, 3, 2, 1].flatMap((r) => [...F].map((f) => {
              const sq = f + r
              const c = cell(sq)
              const a = c && c.n >= MIN && h.base ? Math.min(1, Math.max(0, (c.rate / h.base - 0.6) / 2)) : 0
              return <button key={sq} className={sel === sq ? 'on' : ''} disabled={!c?.errs.length} onClick={() => setSel(sq)} style={{ background: a ? `rgba(216,68,63,${0.12 + a * 0.75})` : undefined }} aria-label={c ? `${sq}: ${c.errs.length} erros em ${c.n} lances` : `${sq}: sem lances`}><span>{c?.errs.length ? c.errs.length : ''}</span>{c && c.n < MIN && c.errs.length > 0 && <i>poucos</i>}</button>
            }))}
          </div>
          <p className="tiny muted mt">Sempre visto do seu lado: a sua primeira fileira está embaixo, também de pretas. O número é a quantidade de erros (perda de {ERR} pontos ou mais); a cor compara a taxa da casa com a sua média de {pct(h.base)}, só nas casas com {MIN} lances ou mais.</p>
        </div>
        <div className="card">
          <h3>Como são as suas partidas</h3>
          <table className="tbl"><tbody>{facts.map((f) => <tr key={f.t}><td>{f.t}</td><td><b>{f.v}</b></td></tr>)}</tbody></table>
          <p className="tiny muted mt">São contagens, não um rótulo de estilo.</p>
        </div>
      </div>
      {cur && cur.errs.length > 0 && <div className="card"><h3>{cur.errs.length} {cur.errs.length === 1 ? 'erro' : 'erros'} em {cur.n} lances para {sel} (vista do seu lado)</h3><Spots key={sel + piece + phase} list={cur.errs} /></div>}
      {clock.n > 0 && (
        <div className="card">
          <h3>Relógio</h3>
          <table className="tbl"><tbody>
            <tr><td>Erros com menos de 10% do tempo</td><td>{clock.low.n ? <><b>{br(clock.low.rate)}%</b> dos {clock.low.n} lances</> : 'nenhum lance nessa situação'}</td></tr>
            <tr><td>Erros com mais tempo</td><td>{clock.rest.n ? <><b>{br(clock.rest.rate)}%</b> dos {clock.rest.n} lances</> : 'sem dados'}</td></tr>
            <tr><td>Decisões críticas rápidas que deram errado</td><td><b>{clock.rushed.length}</b></td></tr>
            <tr><td>Tempo em lances longos sem decisão crítica, por partida</td><td><b>{clock.slowTime} s</b></td></tr>
          </tbody></table>
          <p className="tiny muted mt">Depois da abertura. Rápida: menos de 60% da sua média. Longa: mais de 3 vezes a média, em posição sem ameaça e em que você não perdeu nada; pensar ali pode ter sido útil, então leia como pista.</p>
          {clock.rushed.length > 0 && <div className="mt"><Spots list={clock.rushed} /></div>}
        </div>
      )}
    </div>
  )
}
