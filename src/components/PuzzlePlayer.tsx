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
import Coach, { type Tone } from './Coach'
import { safeChess, playUci, turnOf, uciLineToSan, sanPt, formatLine } from '../lib/chessutil'
import { engine, winPct } from '../lib/engine'
import { sfx, sfxForSan } from '../lib/sound'
import { PAUSE } from '../lib/movimento'
import { useSequence } from '../lib/useSequence'
import SeqControls from './SeqControls'
import { closeLast, logOutcome, outcomeOf, remember, type Outcome, type Place } from '../lib/aprendizado'
import type { Shape } from '../lib/pgn'

export interface PuzzleSpec {
  id: string
  fen: string
  solution: string[]
  setup?: string
  title?: string
  hint?: string
  note?: string
  acceptByEngine?: boolean
  /** outros primeiros lances que resolvem igualmente */
  alt?: string[]
}
type Status = 'play' | 'wrong' | 'solved' | 'shown' | 'checking'

export default function PuzzlePlayer({ spec, onResult, onOutcome, onNext, nextLabel = 'Próximo →', compact, place, learn = true }: { spec: PuzzleSpec; /** primeira resposta: vale para rating e revisão */ onResult: (ok: boolean, info: { hint: boolean; tries: number }) => void; /** desfecho: sozinho, com ajuda ou com a solução aberta */ onOutcome?: (o: Outcome) => void; onNext?: () => void; nextLabel?: string; compact?: boolean; /** para onde "Continuar" volta; sem isto a posição não é guardada */ place?: Place; /** entra na conta do que o aluno aprendeu */ learn?: boolean }) {
  const [fen, setFen] = useState(spec.fen)
  const [idx, setIdx] = useState(0)
  const [status, setStatus] = useState<Status>('play')
  const [last, setLast] = useState<[string, string] | null>(null)
  const [hint, setHint] = useState<Shape[]>([])
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: spec.title ? `${spec.title}. ${turnOf(spec.fen) === 'w' ? 'Brancas' : 'Pretas'} jogam.` : 'Encontre o melhor lance.', e: 'pensar' })
  const reported = useRef(false)
  const tries = useRef(0)
  const usedHint = useRef(false)
  // dica em degraus: 1 = o tema, 2 = a peça, 3 = o lance
  const [step, setStep] = useState(0)
  const solverColor = useRef(turnOf(spec.fen))
  const startFen = useRef(spec.fen)
  const timer = useRef(0)
  const q = useSequence()
  const settled = useRef(false)
  const settle = (o: Outcome) => {
    if (settled.current) return
    settled.current = true
    if (learn) logOutcome('taticas', o)
    if (place && o !== 'erro') closeLast(startFen.current)
    onOutcome?.(o)
  }
  const leave = useRef(() => {})
  // saiu depois de errar e sem resolver
  leave.current = () => { if (tries.current) settle('erro') }

  useEffect(() => {
    reported.current = false
    tries.current = 0
    usedHint.current = false
    settled.current = false
    q.stop()
    setHint([])
    setStep(0)
    setStatus('play')
    setIdx(0)
    setLast(null)
    if (spec.setup) {
      const ch = safeChess(spec.fen)
      const m = playUci(ch, spec.setup)
      solverColor.current = m ? ch.turn() : turnOf(spec.fen)
      startFen.current = ch.fen()
      setFen(spec.fen)
      setMsg({ t: 'Observe o lance do adversário…', e: 'pensar' })
      timer.current = window.setTimeout(() => {
        if (m) {
          setFen(ch.fen())
          setLast([m.from, m.to])
          sfxForSan(m.san)
        }
        setMsg({ t: `${solverColor.current === 'w' ? 'Brancas' : 'Pretas'} jogam. Encontre o melhor lance.`, e: 'pensar' })
      }, PAUSE)
    } else {
      solverColor.current = turnOf(spec.fen)
      startFen.current = spec.fen
      setFen(spec.fen)
      setMsg({ t: spec.title ? `${spec.title}. ${turnOf(spec.fen) === 'w' ? 'Brancas' : 'Pretas'} jogam.` : 'Encontre o melhor lance.', e: 'pensar' })
    }
    if (place) remember(place, startFen.current, solverColor.current)
    return () => { clearTimeout(timer.current); leave.current() }
  }, [spec]) // eslint-disable-line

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
    const other = !correct && idx === 0 && !!spec.alt?.includes(uci)
    if (other) correct = true
    setHint([])
    setStep(0)
    if (!correct && spec.acceptByEngine && idx === 0) {
      setStatus('checking')
      setMsg({ t: 'Conferindo esse lance com o motor…', e: 'pensar' })
      let two
      try {
        two = await Promise.all([engine.analyse(fen, { depth: 14 }), engine.analyse(ch.fen(), { depth: 13 })])
      } catch {
        // sem motor não dá para dizer se o lance serve: não conta como erro
        setStatus('play')
        setMsg({ t: `O motor não respondeu, então não sei dizer se ${sanPt(m.san)} também serve. Nada foi contado. Tente outro lance ou veja a solução.`, e: 'neutro' })
        return
      }
      const [best, mine] = two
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
      setMsg({ t: `${sanPt(m.san)}? Não é isso. Volte e tente de novo — ou peça a solução.`, e: 'atencao' })
      finish(false)
      return
    }
    const nextIdx = idx + 1
    if (nextIdx >= spec.solution.length || isMate || other || spec.acceptByEngine) {
      setStatus('solved')
      sfx('ok')
      settle(outcomeOf({ tries: tries.current, hint: usedHint.current }))
      setMsg({ t: other ? `${sanPt(m.san)} também resolve. A linha do banco é ${formatLine(spec.fen, uciLineToSan(spec.fen, spec.solution))}.` : spec.note ? `Isso. ${spec.note}` : isMate ? 'Xeque-mate.' : 'Resolvido. Bom olho.', e: 'certo' })
      finish(true)
      return
    }
    setStatus('play')
    setMsg({ t: 'Certo. O adversário responde…', e: 'neutro' })
    timer.current = window.setTimeout(() => {
      const reply = spec.solution[nextIdx]
      const m2 = playUci(ch, reply)
      if (m2) {
        setFen(ch.fen())
        setLast([m2.from, m2.to])
        sfxForSan(m2.san)
        setMsg({ t: `Ele jogou ${sanPt(m2.san)}. Continue.`, e: 'pensar' })
      }
      setIdx(nextIdx + 1)
      if (nextIdx + 1 >= spec.solution.length) {
        setStatus('solved')
        settle(outcomeOf({ tries: tries.current, hint: usedHint.current }))
        finish(true)
      }
    }, PAUSE)
    setIdx(nextIdx)
  }

  const retry = () => {
    // volta à posição antes do lance errado
    const ch = safeChess(startFen.current)
    for (let i = 0; i < idx; i++) playUci(ch, spec.solution[i])
    setFen(ch.fen())
    setLast(null)
    setStatus('play')
    setMsg({ t: 'De novo. Calma: xeques, capturas e ameaças.', e: 'pensar' })
  }
  const showHint = () => {
    usedHint.current = true
    const u = spec.solution[idx]
    // sem dica escrita, começa direto pela peça
    const n = step === 0 && !spec.hint ? 2 : step + 1
    setStep(n)
    if (n >= 2 && u) setHint([n === 2 ? { orig: u.slice(0, 2), brush: 'P' } : { orig: u.slice(0, 2), dest: u.slice(2, 4), brush: 'P' }])
    setMsg({ t: n === 1 ? spec.hint! : n === 2 ? 'É a peça marcada que joga.' : 'Este é o lance. Antes de jogar, diga por que ele funciona.', e: 'pensar' })
  }
  const showSolution = () => {
    finish(false)
    settle('solucao')
    clearTimeout(timer.current)
    const ch = safeChess(startFen.current)
    for (let i = 0; i < idx; i++) playUci(ch, spec.solution[i])
    const sans = uciLineToSan(ch.fen(), spec.solution.slice(idx))
    setHint([])
    setFen(ch.fen())
    setLast(null)
    q.play(ch.fen(), spec.solution.slice(idx))
    setStatus('shown')
    setMsg({ t: `Solução: ${formatLine(ch.fen(), sans)}. ${spec.note ?? ''}`, e: 'neutro' })
  }

  return (
    <div className="study">
      <div className={'board-col' + (status === 'solved' ? ' fx-ok' : status === 'wrong' ? ' fx-bad1' : '')}>
        <Board fen={q.cur?.fen ?? fen} orientation={solverColor.current} onMove={status === 'play' ? onMove : undefined} movable={status === 'play' ? solverColor.current : 'none'} lastMove={q.cur ? q.cur.last : last} autoShapes={hint} />
      </div>
      <div className="panel">
        <Coach text={msg.t} tone={msg.e} compact={compact} />
        <SeqControls q={q} />
        {status === 'solved' && <div className="result-banner ok"><Icon n="check" />{usedHint.current ? 'Resolvido com dica' : tries.current ? 'Resolvido depois de errar' : 'Resolvido de primeira'}</div>}
        {status === 'wrong' && <div className="result-banner bad"><Icon n="x" />Errou. Conta como falha, mas dá para tentar de novo</div>}
        {status === 'shown' && <div className="result-banner info">Solução mostrada</div>}
        {status === 'checking' && <div className="result-banner info">Conferindo com o Stockfish…</div>}
        <div className="row">
          {status === 'play' && step < 3 && <button className="btn" onClick={showHint}><Icon n="dica" />{step === 0 ? 'Dica' : step === 1 ? 'Qual peça?' : 'Qual lance?'}</button>}
          {status === 'wrong' && <button className="btn pri" onClick={retry}><Icon n="retry" />Tentar de novo</button>}
          {(status === 'play' || status === 'wrong') && <button className="btn ghost" onClick={showSolution}>Ver solução</button>}
          {(status === 'solved' || status === 'shown' || status === 'wrong') && onNext && <button className={'btn' + (status === 'wrong' ? '' : ' pri')} onClick={() => { leave.current(); onNext() }}>{nextLabel}</button>}
          {(status === 'solved' || status === 'shown') && (
            <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(startFen.current)}`}><Icon n="analise" />Analisar posição</a>
          )}
        </div>
      </div>
    </div>
  )
}
