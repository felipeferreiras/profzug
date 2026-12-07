/** Linhas do motor ao vivo (MultiPV), clicáveis. */
import { useEffect, useState } from 'react'
import { engine, fmtEval, type AnalysisResult } from '../lib/engine'
import { uciLineToSan, formatLine, safeChess } from '../lib/chessutil'

export function useLiveEngine(fen: string, on: boolean, multipv = 3, depth = 20) {
  const [res, setRes] = useState<AnalysisResult | null>(null)
  useEffect(() => {
    setRes(null)
    if (!on) {
      engine.stopInteractive()
      return
    }
    const ch = safeChess(fen)
    if (ch.isGameOver()) return
    let alive = true
    const t = setTimeout(() => {
      engine.analyse(fen, { depth, multipv, interruptible: true, onInfo: (r) => alive && setRes(r) }).then((r) => alive && r.lines.length && setRes(r))
    }, 60)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [fen, on, multipv, depth])
  useEffect(() => () => engine.stopInteractive(), [])
  return res
}

export default function EnginePanel({ fen, res, onPlay }: { fen: string; res: AnalysisResult | null; onPlay?: (uci: string) => void }) {
  return (
    <div className="card flat" style={{ padding: 12 }}>
      <div className="row small" style={{ justifyContent: 'space-between' }}>
        <b>♞ Stockfish 18</b>
        <span className="muted">{res ? `profundidade ${res.depth}` : 'pensando…'}</span>
      </div>
      <div className="col" style={{ gap: 6, marginTop: 8 }}>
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
