/** Decisão estratégica curta, avaliada de 0 a 2: um ponto pelo lance, conferido na tabela, e um pelo motivo. */
import { useState } from 'react'
import Board from '../../components/Board'
import table from '../../data/finais-tabela.json'
import type { Decision } from '../../data/finais-temas'
import { sanPt } from '../../lib/chessutil'

const R = { v: 'ganho', e: 'empate', d: 'derrota' }
/** A tabela responde por quem joga, e depois do lance a vez é das pretas: inverte para as brancas. */
const valueOf = (d: Decision, i: number) => ({ v: 'd', e: 'e', d: 'v' } as const)[(table as Record<string, 'v' | 'e' | 'd'>)[d.opts[i][1]]]
export default function Decide({ d }: { d: Decision }) {
  const [open, setOpen] = useState(false)
  const [m, setM] = useState<number>()
  const [w, setW] = useState<number>()
  if (!open) return <div><button className="btn sm" onClick={() => setOpen(true)}>Decidir uma posição</button></div>
  const done = m !== undefined && w !== undefined
  const pts = done ? +(valueOf(d, m) === 'v') + +(w === d.right) : 0
  return (
    <div className="col">
      <div style={{ maxWidth: 300 }}><Board fen={d.fen} orientation="w" movable="none" /></div>
      <fieldset className="opts"><legend className="small">Brancas jogam. Qual lance?</legend>{d.opts.map(([san], i) => <button key={san} className="btn sm" aria-pressed={m === i} disabled={done} onClick={() => setM(i)}>{sanPt(san)}{done && ` · ${R[valueOf(d, i)]}`}</button>)}</fieldset>
      <fieldset className="opts why"><legend className="small">Qual é o motivo?</legend>{d.why.map((x, i) => <button key={x} className="btn sm" aria-pressed={w === i} disabled={done} onClick={() => setW(i)}>{x}</button>)}</fieldset>
      {done && <div className="col" role="status"><p className="small" style={{ margin: 0 }}><b>{pts} de 2.</b> {valueOf(d, m) === 'v' ? 'O lance vence.' : `Com ${sanPt(d.opts[m][0])} fica ${R[valueOf(d, m)]}.`} {w === d.right ? 'O motivo também está certo.' : `O motivo é outro: ${d.why[d.right].toLowerCase()}`} {d.note}</p><div><button className="btn sm" onClick={() => { setM(undefined); setW(undefined) }}>Tentar de novo</button></div></div>}
    </div>
  )
}
