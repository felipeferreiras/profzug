/** Linhas do motor ao vivo (MultiPV), clicáveis. */
import { useEffect, useState } from 'react'
import { engine, fmtEval, type AnalysisResult } from '../lib/engine'
import { uciLineToSan, formatLine, endOf } from '../lib/chessutil'

export function useLiveEngine(fen: string, on: boolean, multipv = 3, depth = 20) {
  const [res, setRes] = useState<AnalysisResult | null>(null)
  const [off, setOff] = useState(false)
  useEffect(() => {
    setRes(null)
    setOff(false)
    if (!on) {
      engine.stopInteractive()
      return
    }
    if (endOf(fen)) {
      engine.stopInteractive()
      return
    }
    let alive = true
    const t = setTimeout(() => {
      engine.analyse(fen, { depth, multipv, interruptible: true, onInfo: (r) => alive && setRes(r) }).then((r) => { if (alive && r.lines.length) setRes(r) }, () => alive && setOff(true))
    }, 60)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [fen, on, multipv, depth])
  useEffect(() => () => engine.stopInteractive(), [])
  // resposta de uma posição anterior não vale para esta
  return off ? { fen, depth: 0, lines: [], bestmove: null, off } : res?.fen === fen ? res : null
}

export default function EnginePanel({ fen, res, onPlay }: { fen: string; res: AnalysisResult | null; onPlay?: (uci: string) => void }) {
  const end = endOf(fen)
  return (
    <div className="card flat" style={{ padding: 12 }}>
      <div className="row small" style={{ justifyContent: 'space-between' }}>
        <b>Stockfish 18</b>
        <span className="muted">{end ? 'partida encerrada' : res?.off ? 'não respondeu' : res ? `profundidade ${res.depth}` : 'pensando…'}</span>
      </div>
      <div className="col" style={{ gap: 6, marginTop: 8 }}>
        {end && <p className="small" style={{ margin: 0 }} role="status"><b>{end.t}</b></p>}
        {res?.off && !end && <p className="small" style={{ margin: 0 }} role="status">O motor não abriu. Mude de lance ou desligue e ligue o motor para tentar de novo.</p>}
        {(res?.lines ?? []).filter(Boolean).map((l) => (
          <div key={l.multipv} className="row small" style={{ flexWrap: 'nowrap', gap: 8, cursor: onPlay ? 'pointer' : 'default' }} onClick={() => l.pv[0] && onPlay?.(l.pv[0])}>
            <span className="tag" style={{ minWidth: 58, justifyContent: 'center', background: (l.mate ?? l.cp ?? 0) >= 0 ? '#eee' : '#333', color: (l.mate ?? l.cp ?? 0) >= 0 ? '#222' : '#eee' }}>{fmtEval(l)}</span>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{formatLine(fen, uciLineToSan(fen, l.pv, 10))}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
