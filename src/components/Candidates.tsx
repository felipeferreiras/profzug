/** O aluno marca até três lances no tabuleiro, sem que nada seja jogado, e depois escolhe um. */
import { useState } from 'react'
import Board from './Board'
import { Icon } from './Icon'
import { safeChess, playUci, moveToUci, sanPt, turnOf } from '../lib/chessutil'

export interface Cand { uci: string; san: string }
export const MAX_CANDS = 3
export function useCands(fen: string) {
  const [cands, set] = useState<Cand[]>([])
  const add = (from: string, to: string, promo?: string) => {
    const m = playUci(safeChess(fen), from + to + (promo ?? ''))
    if (!m) return
    const c = { uci: moveToUci(m), san: m.san }
    set((l) => (l.some((x) => x.uci === c.uci) || l.length >= MAX_CANDS ? l : [...l, c]))
  }
  return { cands, add, remove: (uci: string) => set((l) => l.filter((x) => x.uci !== uci)) }
}
export function CandBoard({ fen, cands, add, off }: { fen: string; cands: Cand[]; add: (f: string, t: string, p?: string) => void; off?: boolean }) {
  const me = turnOf(fen)
  return <Board fen={fen} orientation={me} movable={off || cands.length >= MAX_CANDS ? 'none' : me} onMove={off ? undefined : add} autoShapes={cands.map((c) => ({ orig: c.uci.slice(0, 2), dest: c.uci.slice(2, 4), brush: 'B' as const }))} />
}
export function CandList({ cands, remove }: { cands: Cand[]; remove: (uci: string) => void }) {
  return (
    <div className="row" style={{ gap: 8, minHeight: 36 }} aria-live="polite">
      {cands.length ? cands.map((c) => <button key={c.uci} className="theme-chip on" aria-label={`Tirar ${sanPt(c.san)}`} onClick={() => remove(c.uci)}>{sanPt(c.san)} <Icon n="x" size={12} /></button>) : <span className="small muted">Nenhum candidato ainda.</span>}
    </div>
  )
}
