import { useMemo, useState } from 'react'
import Board from '../../components/Board'
import { safeChess, sanPt, formatLine, uciLineToSan } from '../../lib/chessutil'
import { bestSan, type GameRecord } from '../../lib/record'
import { br, type Spot } from '../../lib/coach'
import type { Shape } from '../../lib/pgn'

export function fenAt(g: GameRecord, ply: number): string {
  const ch = safeChess()
  for (const san of g.moves.slice(0, ply - 1)) {
    try {
      ch.move(san)
    } catch {
      break
    }
  }
  return ch.fen()
}
const day = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })

/** Lista de momentos das partidas do aluno com o tabuleiro de cada um. */
export default function Spots({ list, note }: { list: Spot[]; note?: (s: Spot) => string | null }) {
  const sorted = useMemo(() => [...list].sort((a, b) => b.game.date - a.game.date || a.move.ply - b.move.ply).slice(0, 60), [list])
  const [i, setI] = useState(0)
  const cur = sorted[Math.min(i, sorted.length - 1)]
  const fen = useMemo(() => (cur ? fenAt(cur.game, cur.move.ply) : ''), [cur])
  if (!cur) return <p className="small muted">Nenhum momento desse tipo ainda.</p>
  const { game, move } = cur
  const e = move.err
  const shapes: Shape[] = [{ orig: move.uci.slice(0, 2), dest: move.uci.slice(2, 4), brush: 'R' }]
  if (e) shapes.push({ orig: e.best.slice(0, 2), dest: e.best.slice(2, 4), brush: 'G' })
  const extra = note?.(cur)
  return (
    <div className="spots">
      <div className="spots-board"><Board fen={fen} orientation={game.color} movable="none" autoShapes={shapes} /></div>
      <div className="col spots-side">
        <div className="small" aria-live="polite">
          <p className="muted" style={{ marginBottom: 4 }}>{day(game.date)} · {game.family} · {game.color === 'w' ? 'brancas' : 'pretas'}{move.t !== undefined && <> · {br(move.t)} s pensando</>}</p>
          <p style={{ marginBottom: 4 }}>Você jogou <b>{formatLine(fen, [move.san])}</b> e perdeu {Math.round(move.loss)} pontos de chance de vitória.</p>
          {e && <p style={{ marginBottom: 4 }}>{e.why}</p>}
          {e && <p style={{ marginBottom: 4 }}>Melhor era <b>{bestSan(e)}</b>: {formatLine(e.fen, uciLineToSan(e.fen, e.line, 5))}.</p>}
          {extra && <p style={{ marginBottom: 4 }}>{extra}</p>}
          <div className="row">
            <a className="small" href={`#/analise/fen/${encodeURIComponent(fen)}`}>Analisar posição</a>
            {game.url && <a className="small" href={game.url} target="_blank" rel="noreferrer">Partida original ↗</a>}
          </div>
        </div>
        <div className="spots-list" role="group" aria-label="Momentos">
          {sorted.map((s, k) => (
            <button key={s.game.key + s.move.ply} className={'spot' + (s === cur ? ' on' : '')} aria-pressed={s === cur} onClick={() => setI(k)}>
              <span>{Math.ceil(s.move.ply / 2)}{s.game.color === 'w' ? '.' : '...'} {sanPt(s.move.san)}</span>
              <span className="muted tiny">{s.game.family} · {day(s.game.date)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
