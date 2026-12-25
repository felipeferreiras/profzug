import { winPct, fmtEval, type Line } from '../lib/engine'
import { endOf, type Color } from '../lib/chessutil'

export default function EvalBar({ fen, line, orientation = 'w' }: { fen: string; line: Line | null | undefined; orientation?: Color }) {
  const end = endOf(fen)
  const wp = end?.wp ?? winPct(line)
  const txt = end?.score ?? fmtEval(line)
  const whiteAhead = wp >= 50
  return (
    <div className={'evalbar ' + (orientation === 'b' ? 'flip' : '')} title={`Avaliação: ${txt}`}>
      <div className="evalbar-white" style={{ height: `${wp}%` }} />
      <span className={'evalbar-txt ' + (whiteAhead ? 'bottom' : 'top')}>{txt.replace('+', '')}</span>
    </div>
  )
}
