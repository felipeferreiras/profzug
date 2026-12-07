import { Icon } from './Icon'
/**
 * Jogador de puzzle genérico.
 * solution: lances UCI alternando solucionador/adversário, começando pelo solucionador.
 * setup: lance UCI do adversário que antecede o puzzle (formato do Lichess), animado no início.
 * Qualquer lance que dê mate é aceito (como no Lichess).
 * acceptByEngine: aceita lance com perda ≤ 40 cp em relação ao melhor (puzzles das suas partidas).
 */
import { useEffect, useRef, useState } from 'react'
import Board from './Board'
import ZugCoach, { type Expr } from './Zug'
import { safeChess, playUci, turnOf, uciLineToSan, sanPt, formatLine } from '../lib/chessutil'
import { engine, winPct } from '../lib/engine'
import { sfx, sfxForSan } from '../lib/sound'
import type { Shape } from '../lib/pgn'

export interface PuzzleSpec {
  id: string
  fen: string
  solution: string[]
  setup?: string
  title?: string
  hint?: string
  zug?: string
  acceptByEngine?: boolean
}
type Status = 'play' | 'wrong' | 'solved' | 'shown' | 'checking'

export default function PuzzlePlayer({ spec, onResult, onNext, compact }: { spec: PuzzleSpec; onResult: (ok: boolean, info: { hint: boolean; tries: number }) => void; onNext?: () => void; compact?: boolean }) {
  const [fen, setFen] = useState(spec.fen)
  const [idx, setIdx] = useState(0)
  const [status, setStatus] = useState<Status>('play')
  const [last, setLast] = useState<[string, string] | null>(null)
  const [hint, setHint] = useState<Shape[]>([])
  const [msg, setMsg] = useState<{ t: string; e: Expr }>({ t: spec.title ? `${spec.title}. ${turnOf(spec.fen) === 'w' ? 'Brancas' : 'Pretas'} jogam.` : 'Encontre o melhor lance.', e: 'pensativo' })
  const reported = useRef(false)
  const tries = useRef(0)
  const usedHint = useRef(false)
  const solverColor = useRef(turnOf(spec.fen))
  const startFen = useRef(spec.fen)

  useEffect(() => {
    reported.current = false
    tries.current = 0
    usedHint.current = false
    setHint([])
    setStatus('play')
    setIdx(0)
    setLast(null)
    if (spec.setup) {
      const ch = safeChess(spec.fen)
      const m = playUci(ch, spec.setup)
      solverColor.current = m ? ch.turn() : turnOf(spec.fen)
      startFen.current = ch.fen()
      setFen(spec.fen)
      setMsg({ t: 'Observe o lance do adversário…', e: 'pensativo' })
      const t = setTimeout(() => {
        if (m) {
          setFen(ch.fen())
          setLast([m.from, m.to])
          sfxForSan(m.san)
        }
        setMsg({ t: `${solverColor.current === 'w' ? 'Brancas' : 'Pretas'} jogam. Encontre o melhor lance.`, e: 'pensativo' })
      }, 700)
      return () => clearTimeout(t)
    } else {
      solverColor.current = turnOf(spec.fen)
      startFen.current = spec.fen
      setFen(spec.fen)
      setMsg({ t: spec.title ? `${spec.title}. ${turnOf(spec.fen) === 'w' ? 'Brancas' : 'Pretas'} jogam.` : 'Encontre o melhor lance.', e: 'pensativo' })
    }
  }, [spec])

  const finish = (ok: boolean) => {
    if (reported.current) return
    reported.current = true
    onResult(ok, { hint: usedHint.current, tries: tries.current })
  }

  const onMove = async (from: string, to: string, promotion?: string) => {
    if (status !== 'play' && status !== 'wrong') return
    const uci = from + to + (promotion ?? '')
    const ch = safeChess(fen)
    const m = playUci(ch, uci)
    if (!m) return
    const expected = spec.solution[idx]
    const isMate = ch.isCheckmate()
    let correct = uci === expected || (expected && expected.slice(0, 4) === uci.slice(0, 4) && !expected[4] && !promotion) || isMate
    setHint([])
    if (!correct && spec.acceptByEngine && idx === 0) {
      setStatus('checking')
      setMsg({ t: 'Deixa eu conferir esse lance com o motor…', e: 'pensativo' })
      const [best, mine] = await Promise.all([
        engine.analyse(fen, { depth: 14 }),
        engine.analyse(ch.fen(), { depth: 13 }),
      ])
      const pov = (x: number) => (solverColor.current === 'w' ? x : 100 - x)
      const diff = pov(winPct(best.lines[0])) - pov(winPct(mine.lines[0]))
      correct = diff <= 4
    }
    setFen(ch.fen())
    setLast([m.from, m.to])
    sfxForSan(m.san)
    if (!correct) {
      tries.current++
      setStatus('wrong')
      sfx('fail')
      setMsg({ t: `${sanPt(m.san)}? Não é isso. Volte e tente de novo — ou peça a solução.`, e: 'impaciente' })
      finish(false)
      return
    }
    const nextIdx = idx + 1
    if (nextIdx >= spec.solution.length || isMate || spec.acceptByEngine) {
      setStatus('solved')
      sfx('ok')
      setMsg({ t: spec.zug ? `Isso! ${spec.zug}` : isMate ? 'Xeque-mate! Bonito.' : 'Resolvido. Bom olho.', e: 'entusiasmado' })
      finish(true)
      return
    }
    setStatus('play')
    setMsg({ t: 'Boa! Continue…', e: 'confiante' })
    setTimeout(() => {
      const reply = spec.solution[nextIdx]
      const m2 = playUci(ch, reply)
      if (m2) {
        setFen(ch.fen())
        setLast([m2.from, m2.to])
        sfxForSan(m2.san)
      }
      setIdx(nextIdx + 1)
      if (nextIdx + 1 >= spec.solution.length) {
        setStatus('solved')
        finish(true)
      }
    }, 450)
    setIdx(nextIdx)
  }

  const retry = () => {
    // volta à posição antes do lance errado
    const ch = safeChess(startFen.current)
    for (let i = 0; i < idx; i++) playUci(ch, spec.solution[i])
    setFen(ch.fen())
    setStatus('play')
    setMsg({ t: 'De novo. Calma: xeques, capturas e ameaças.', e: 'pensativo' })
  }
  const showHint = () => {
    usedHint.current = true
    const u = spec.solution[idx]
    if (u) setHint([{ orig: u.slice(0, 2), brush: 'P' }])
    setMsg({ t: spec.hint ?? 'Olhe para a peça marcada…', e: 'pensativo' })
  }
  const showSolution = () => {
    finish(false)
    const ch = safeChess(startFen.current)
    for (let i = 0; i < idx; i++) playUci(ch, spec.solution[i])
    const sans = uciLineToSan(ch.fen(), spec.solution.slice(idx))
    setHint(spec.solution.slice(idx, idx + 1).map((u) => ({ orig: u.slice(0, 2), dest: u.slice(2, 4), brush: 'G' as const })))
    setFen(ch.fen())
    setStatus('shown')
    setMsg({ t: `Solução: ${formatLine(ch.fen(), sans)}. ${spec.zug ?? ''}`, e: 'confiante' })
  }

  return (
    <div className="study">
      <div className="board-col">
        <Board fen={fen} orientation={solverColor.current} onMove={status === 'play' ? onMove : undefined} movable={status === 'play' ? solverColor.current : 'none'} lastMove={last} autoShapes={hint} />
      </div>
      <div className="panel">
        <ZugCoach text={msg.t} expr={msg.e} arms={status === 'solved' ? 'point' : status === 'wrong' ? 'crossed' : 'chin'} compact={compact} />
        {status === 'solved' && <div className="result-banner ok"><Icon n="check" />Resolvido</div>}
        {status === 'wrong' && <div className="result-banner bad"><Icon n="x" />Errou. Conta como falha, mas dá para tentar de novo</div>}
        {status === 'shown' && <div className="result-banner info">Solução mostrada</div>}
        {status === 'checking' && <div className="result-banner info">Conferindo com o Stockfish…</div>}
        <div className="row">
          {status === 'play' && <button className="btn" onClick={showHint}><Icon n="dica" />Dica</button>}
          {status === 'wrong' && <button className="btn pri" onClick={retry}><Icon n="retry" />Tentar de novo</button>}
          {(status === 'play' || status === 'wrong') && <button className="btn ghost" onClick={showSolution}>Ver solução</button>}
          {(status === 'solved' || status === 'shown' || status === 'wrong') && onNext && <button className="btn gold" onClick={onNext}>Próximo →</button>}
          {(status === 'solved' || status === 'shown') && (
            <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(startFen.current)}`}><Icon n="analise" />Analisar posição</a>
          )}
        </div>
      </div>
    </div>
  )
}
