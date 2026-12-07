import { winPct, fmtEval, type Line } from '../lib/engine'
import type { Color } from '../lib/chessutil'

export default function EvalBar({ line, orientation = 'w' }: { line: Line | null | undefined; orientation?: Color }) {
  const wp = winPct(line)
  const txt = fmtEval(line)
  const whiteAhead = wp >= 50
  return (
    <div className={'evalbar ' + (orientation === 'b' ? 'flip' : '')} title={`Avaliação: ${txt}`}>
      <div className="evalbar-white" style={{ height: `${wp}%` }} />
      <span className={'evalbar-txt ' + (whiteAhead ? 'bottom' : 'top')}>{txt.replace('+', '')}</span>
    </div>
  )
}
