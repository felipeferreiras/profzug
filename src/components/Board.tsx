/**
 * Tabuleiro próprio em SVG/HTML (sem chessground → sem amarras GPL no front-end).
 * - arrastar e soltar + clique-clique, lances legais, promoção com escolha
 * - setas e círculos (botão direito; Shift=vermelho, Alt=azul, Ctrl=amarelo) no padrão Lichess
 * - animação de peças, destaque de último lance, xeque, coordenadas
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { piecesFromFen, sqToXY, xyToSq, legalDests, isPromotion, kingSquare, type Color } from '../lib/chessutil'
import type { Shape } from '../lib/pgn'
import { useStore } from '../lib/store'
import { SLIDE } from '../lib/movimento'

export const BRUSH: Record<Shape['brush'], string> = {
  G: '#15781B',
  R: '#C33',
  B: '#1F5FBF',
  Y: '#E8A400',
  O: '#E07A1F',
  P: '#7A4BC2',
}
const THEMES = {
  verde: ['#EBECD0', '#779556'],
  madeira: ['#F0D9B5', '#B58863'],
  azul: ['#DEE3E6', '#8CA2AD'],
}

export interface BoardProps {
  fen: string
  orientation?: Color
  movable?: Color | 'both' | 'none'
  onMove?: (from: string, to: string, promotion?: string) => void
  lastMove?: [string, string] | null
  shapes?: Shape[]
  autoShapes?: Shape[] // setas do motor/dicas (não editáveis)
  onShapesChange?: (s: Shape[]) => void
  highlights?: Record<string, string>
  /** Modo de marcar casas: recebe a casa tocada; o texto devolvido é anunciado ao leitor de tela. */
  onSquare?: (sq: string) => string | void
  coords?: boolean
  className?: string
  overlay?: React.ReactNode
}

interface PieceInst {
  id: number
  sq: string
  p: string
}

let pid = 1
function matchPieces(prev: PieceInst[], fen: string): PieceInst[] {
  const next = piecesFromFen(fen)
  const used = new Set<number>()
  const out: (PieceInst | null)[] = next.map((n) => {
    const same = prev.find((o) => o.sq === n.sq && o.p === n.p && !used.has(o.id))
    if (same) {
      used.add(same.id)
      return { ...same }
    }
    return null
  })
  next.forEach((n, i) => {
    if (out[i]) return
    let best: PieceInst | null = null
    let bd = 99
    for (const o of prev) {
      if (used.has(o.id) || o.p !== n.p) continue
      if (next.some((x) => x.sq === o.sq && x.p === o.p)) continue
      const [ax, ay] = sqToXY(o.sq, 'w')
      const [bx, by] = sqToXY(n.sq, 'w')
      const d = Math.abs(ax - bx) + Math.abs(ay - by)
      if (d < bd) {
        bd = d
        best = o
      }
    }
    if (best) {
      used.add(best.id)
      out[i] = { id: best.id, sq: n.sq, p: n.p }
    } else out[i] = { id: pid++, sq: n.sq, p: n.p }
  })
  return out as PieceInst[]
}

const PIECE_PT: Record<string, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' }

export const pieceUrl = (p: string) => new URL(`pieces/${p}.svg`, document.baseURI).href

export default function Board(props: BoardProps) {
  const { fen, orientation = 'w', onMove, lastMove, shapes = [], autoShapes = [], onShapesChange, highlights, onSquare } = props
  const settings = useStore((s) => s.settings)
  const coords = props.coords ?? settings.coords
  const [light, dark] = THEMES[settings.boardTheme] ?? THEMES.verde
  const ref = useRef<HTMLDivElement>(null)
  const prevPieces = useRef<PieceInst[]>([])
  const pieces = useMemo(() => {
    const r = matchPieces(prevPieces.current, fen)
    prevPieces.current = r
    return r
  }, [fen])
  const chess = useMemo(() => {
    try {
      return new Chess(fen)
    } catch {
      return null
    }
  }, [fen])
  const dests = useMemo(() => (chess ? legalDests(chess) : new Map<string, string[]>()), [chess])
  const turn = chess?.turn() ?? 'w'
  const movable = props.movable ?? (onMove ? turn : 'none')
  const canMove = (sq: string) => {
    if (!onMove || movable === 'none' || !chess) return false
    const p = chess.get(sq as never) as { color: Color } | undefined
    if (!p) return false
    if (movable !== 'both' && p.color !== movable) return false
    return p.color === turn
  }
  const checkSq = chess && chess.inCheck() ? kingSquare(chess, turn) : null

  const [sel, setSel] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ sq: string; p: string; x: number; y: number; id: number } | null>(null)
  const [promo, setPromo] = useState<{ from: string; to: string; color: Color } | null>(null)
  const [drawStart, setDrawStart] = useState<{ sq: string; brush: Shape['brush'] } | null>(null)
  const [drawHover, setDrawHover] = useState<string | null>(null)
  const noAnim = useRef<number | null>(null)
  // teclado: casa sob o cursor e se o tabuleiro está com foco
  const [cursor, setCursor] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [said, setSaid] = useState('')

  useEffect(() => {
    setSel(null)
    setPromo(null)
  }, [fen])

  const sqAt = (clientX: number, clientY: number): string | null => {
    const el = ref.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    const x = Math.floor(((clientX - r.left) / r.width) * 8)
    const y = Math.floor(((clientY - r.top) / r.height) * 8)
    if (x < 0 || x > 7 || y < 0 || y > 7) return null
    return xyToSq(x, y, orientation)
  }

  const tryMove = (from: string, to: string) => {
    if (!chess || !onMove) return false
    const d = dests.get(from)
    if (!d || !d.includes(to)) return false
    if (isPromotion(chess, from, to)) {
      setPromo({ from, to, color: turn })
      return true
    }
    onMove(from, to)
    return true
  }

  const brushFromEvent = (e: React.PointerEvent | React.MouseEvent): Shape['brush'] =>
    e.shiftKey ? 'R' : e.altKey ? 'B' : e.ctrlKey || e.metaKey ? 'Y' : 'G'

  const onPointerDown = (e: React.PointerEvent) => {
    const sq = sqAt(e.clientX, e.clientY)
    if (!sq) return
    if (e.button === 2) {
      if (onShapesChange) {
        setDrawStart({ sq, brush: brushFromEvent(e) })
        setDrawHover(sq)
      }
      return
    }
    if (e.button !== 0) return
    if (onSquare) {
      onSquare(sq)
      return
    }
    if (onShapesChange && shapes.length && !sel) onShapesChange([])
    if (promo) return
    if (sel && sel !== sq && tryMove(sel, sq)) {
      setSel(null)
      return
    }
    if (canMove(sq)) {
      const inst = pieces.find((p) => p.sq === sq)
      setSel(sq)
      if (inst) {
        ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
        setDrag({ sq, p: inst.p, x: e.clientX, y: e.clientY, id: inst.id })
      }
    } else setSel(null)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (drawStart) {
      setDrawHover(sqAt(e.clientX, e.clientY))
      return
    }
    if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY })
  }
  const onPointerUp = (e: React.PointerEvent) => {
    if (drawStart && onShapesChange) {
      const end = sqAt(e.clientX, e.clientY)
      if (end) {
        const shape: Shape = end === drawStart.sq ? { orig: end, brush: drawStart.brush } : { orig: drawStart.sq, dest: end, brush: drawStart.brush }
        const same = (s: Shape) => s.orig === shape.orig && s.dest === shape.dest
        const exists = shapes.find(same)
        if (exists && exists.brush === shape.brush) onShapesChange(shapes.filter((s) => !same(s)))
        else onShapesChange([...shapes.filter((s) => !same(s)), shape])
      }
      setDrawStart(null)
      setDrawHover(null)
      return
    }
    if (!drag) return
    const to = sqAt(e.clientX, e.clientY)
    const from = drag.sq
    const moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= 0
    setDrag(null)
    if (to && to !== from && moved) {
      noAnim.current = drag.id
      if (tryMove(from, to)) setSel(null)
    }
  }

  const describe = (sq: string) => {
    const pc = chess?.get(sq as never) as { type: string; color: Color } | undefined
    return pc ? `${sq}, ${PIECE_PT[pc.type]} ${pc.color === 'w' ? 'branco' : 'preto'}` : `${sq}, vazia`
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    const cur = cursor ?? sel ?? (orientation === 'w' ? 'e2' : 'e7')
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    if (e.key in arrows) {
      e.preventDefault()
      e.stopPropagation() // não deixa as setas trocarem de lance na partida
      const [dx, dy] = arrows[e.key]
      const [x, y] = sqToXY(cur, orientation)
      const nx = Math.min(7, Math.max(0, x + dx))
      const ny = Math.min(7, Math.max(0, y + dy))
      const next = xyToSq(nx, ny, orientation)
      setCursor(next)
      setSaid(describe(next))
      return
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (onSquare) {
        const r = onSquare(cur)
        setSaid(describe(cur) + (r ? `, ${r}.` : '.'))
        return
      }
      if (promo) return
      if (sel && sel !== cur && tryMove(sel, cur)) {
        setSel(null)
        return
      }
      if (canMove(cur)) {
        setSel(cur)
        setSaid(`${describe(cur)} selecionado. Escolha a casa de destino.`)
      } else {
        setSel(null)
        setSaid(sel ? `Lance impossível para ${cur}.` : describe(cur))
      }
      return
    }
    if (e.key === 'Escape' && sel) {
      e.stopPropagation()
      setSel(null)
      setSaid('Seleção cancelada.')
    }
  }

  // anuncia o último lance para leitores de tela
  useEffect(() => {
    if (!lastMove || !chess) return
    const pc = chess.get(lastMove[1] as never) as { type: string; color: Color } | undefined
    const who = pc ? `${pc.color === 'w' ? 'Brancas' : 'Pretas'}: ${PIECE_PT[pc.type]} de ${lastMove[0]} para ${lastMove[1]}` : `${lastMove[0]} para ${lastMove[1]}`
    setSaid(who + (chess.isCheckmate() ? ', xeque-mate.' : chess.inCheck() ? ', xeque.' : '.'))
  }, [fen])

  const pct = (sq: string) => {
    const [x, y] = sqToXY(sq, orientation)
    return { x, y }
  }

  const selDests = sel ? dests.get(sel) ?? [] : []
  const allShapes = [...autoShapes.map((s) => ({ ...s, auto: true })), ...shapes.map((s) => ({ ...s, auto: false }))]
  if (drawStart && drawHover) allShapes.push(drawHover === drawStart.sq ? { orig: drawHover, brush: drawStart.brush, auto: false } : { orig: drawStart.sq, dest: drawHover, brush: drawStart.brush, auto: false })

  const files = orientation === 'w' ? 'abcdefgh' : 'hgfedcba'
  const ranks = orientation === 'w' ? '87654321' : '12345678'
  const animate = settings.pieceAnim

  return (
    <div
      className={'board ' + (props.className ?? '')}
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      role="application"
      aria-roledescription="tabuleiro de xadrez"
      aria-label={onSquare ? 'Tabuleiro. Use as setas para escolher a casa e Enter para marcar ou desmarcar a peça.' : onMove && movable !== 'none' ? 'Tabuleiro. Use as setas para escolher a casa e Enter para pegar e soltar a peça. Esc cancela.' : 'Tabuleiro'}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onFocus={(e) => setFocused(e.currentTarget.matches(':focus-visible'))}
      onKeyUp={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <span className="sr-only" aria-live="polite">{said}</span>
      <svg viewBox="0 0 8 8" className="board-squares" shapeRendering="crispEdges">
        {Array.from({ length: 64 }, (_, i) => {
          const x = i % 8, y = Math.floor(i / 8)
          return <rect key={i} x={x} y={y} width={1} height={1} fill={(x + y) % 2 ? dark : light} />
        })}
        {lastMove &&
          lastMove.map((sq, i) => {
            const { x, y } = pct(sq)
            // origem: só o contorno, a casa ficou vazia; destino: casa cheia
            return i ? <rect key={'to' + sq} className="mark-to" x={x} y={y} width={1} height={1} fill="#F5F682" opacity={0.78} />
              : <g key={'from' + sq} className="mark-from"><rect x={x} y={y} width={1} height={1} fill="#F5F682" opacity={0.3} /><rect x={x + 0.05} y={y + 0.05} width={0.9} height={0.9} fill="none" stroke="#F5F682" strokeWidth={0.1} /></g>
          })}
        {highlights &&
          Object.entries(highlights).map(([sq, c]) => {
            const { x, y } = pct(sq)
            return <rect key={'hl' + sq} x={x} y={y} width={1} height={1} fill={c} opacity={0.55} />
          })}
        {sel && (() => {
          const { x, y } = pct(sel)
          return <rect x={x} y={y} width={1} height={1} fill="#F5F682" opacity={0.9} />
        })()}
        {checkSq && (() => {
          const { x, y } = pct(checkSq)
          return (
            <g>
              <defs>
                <radialGradient id="chk">
                  <stop offset="0%" stopColor="#ff0000" stopOpacity="1" />
                  <stop offset="60%" stopColor="#e70000" stopOpacity=".6" />
                  <stop offset="100%" stopColor="#a50000" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect x={x} y={y} width={1} height={1} fill="url(#chk)" />
            </g>
          )
        })()}
        {focused && (() => {
          const { x, y } = pct(cursor ?? sel ?? (orientation === 'w' ? 'e2' : 'e7'))
          return <rect x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} fill="none" stroke="var(--ouro2, #d8b878)" strokeWidth={0.08} />
        })()}
      </svg>
      {coords && (
        <div className="coords">
          {files.split('').map((f, i) => (
            <span key={f} className="cf" style={{ left: `${i * 12.5}%`, color: (i + 7) % 2 ? light : dark }}>{f}</span>
          ))}
          {ranks.split('').map((r, i) => (
            <span key={r} className="cr" style={{ top: `${i * 12.5}%`, color: i % 2 ? light : dark }}>{r}</span>
          ))}
        </div>
      )}
      <div className="pieces">
        {pieces.map((pc) => {
          const { x, y } = pct(pc.sq)
          const dragging = drag && drag.id === pc.id
          const skip = noAnim.current === pc.id
          if (skip) setTimeout(() => (noAnim.current = null), 0)
          return (
            <img
              key={pc.id}
              src={pieceUrl(pc.p)}
              draggable={false}
              className={'piece' + (dragging ? ' ghosted' : '')}
              style={{ transform: `translate(${x * 100}%, ${y * 100}%)`, transition: animate && !skip ? `transform ${SLIDE}ms cubic-bezier(.3, .1, .3, 1)` : 'none' }}
              alt={pc.p}
            />
          )
        })}
      </div>
      <svg viewBox="0 0 8 8" className="board-dests">
        {selDests.map((d) => {
          const { x, y } = pct(d)
          const occupied = pieces.some((p) => p.sq === d)
          return occupied ? (
            <circle key={d} cx={x + 0.5} cy={y + 0.5} r={0.46} fill="none" stroke="rgba(20,30,20,.28)" strokeWidth={0.08} />
          ) : (
            <circle key={d} cx={x + 0.5} cy={y + 0.5} r={0.16} fill="rgba(20,30,20,.26)" />
          )
        })}
      </svg>
      <svg viewBox="0 0 8 8" className="board-shapes">
        <defs>
          {Object.entries(BRUSH).map(([k, c]) => (
            <marker key={k} id={'ah-' + k} orient="auto" markerWidth="4" markerHeight="4" refX="2.05" refY="2">
              <path d="M0,0 V4 L3,2 Z" fill={c} />
            </marker>
          ))}
        </defs>
        {allShapes.map((s, i) => {
          const a = pct(s.orig)
          const col = BRUSH[s.brush] ?? BRUSH.G
          const op = s.auto ? 0.55 : 0.82
          if (!s.dest) return <circle key={i} cx={a.x + 0.5} cy={a.y + 0.5} r={0.45} fill="none" stroke={col} strokeWidth={0.07} opacity={op} />
          const b = pct(s.dest)
          const dx = b.x - a.x, dy = b.y - a.y
          const len = Math.hypot(dx, dy)
          const ex = a.x + 0.5 + (dx / len) * (len - 0.36)
          const ey = a.y + 0.5 + (dy / len) * (len - 0.36)
          return (
            <line
              key={i}
              x1={a.x + 0.5}
              y1={a.y + 0.5}
              x2={ex}
              y2={ey}
              stroke={col}
              strokeWidth={s.auto ? 0.13 : 0.16}
              strokeLinecap="round"
              markerEnd={`url(#ah-${s.brush})`}
              opacity={op}
            />
          )
        })}
      </svg>
      {drag && ref.current && (() => {
        const r = ref.current.getBoundingClientRect()
        const size = r.width / 8
        return (
          <img
            src={pieceUrl(drag.p)}
            className="piece-drag"
            style={{ width: size, height: size, left: drag.x - r.left - size / 2, top: drag.y - r.top - size / 2 }}
            alt=""
          />
        )
      })()}
      {promo && (
        <div className="promo" onPointerDown={(e) => e.stopPropagation()}>
          {(['q', 'n', 'r', 'b'] as const).map((p, i) => {
            const { x } = pct(promo.to)
            const top = orientation === promo.color ? i : 7 - i
            return (
              <button
                key={p}
                style={{ left: `${x * 12.5}%`, top: `${top * 12.5}%` }}
                onClick={() => {
                  onMove?.(promo.from, promo.to, p)
                  setPromo(null)
                }}
              >
                <img src={pieceUrl(promo.color + p.toUpperCase())} alt={p} />
              </button>
            )
          })}
          <div className="promo-bg" onClick={() => setPromo(null)} />
        </div>
      )}
      {props.overlay}
    </div>
  )
}
