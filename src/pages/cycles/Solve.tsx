/** Uma posição do conjunto ou da prova: uma tentativa, sem dica e sem dizer o tema. O relógio só conta com a página visível. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import { themeNames } from '../../lib/bank'
import { WHY, gradeLine, type Item, type Score } from '../../lib/ciclos'
import { formatLine, playUci, safeChess, sanPt, turnOf, uciLineToSan } from '../../lib/chessutil'
import { engine } from '../../lib/engine'
import { sfx, sfxForSan } from '../../lib/sound'
import type { Shape } from '../../lib/pgn'
import { PAUSE } from '../../lib/movimento'
import { useSequence } from '../../lib/useSequence'
import SeqControls from '../../components/SeqControls'
import { closeLast, remember, type Outcome, type Place } from '../../lib/aprendizado'

const CAP = 900
/** Segundos com a página à vista. */
export function useActive() {
  const acc = useRef(0)
  const from = useRef<number | null>(null)
  useEffect(() => {
    const flip = () => {
      const now = performance.now()
      if (from.current !== null) acc.current += now - from.current
      from.current = document.hidden ? null : now
    }
    flip()
    document.addEventListener('visibilitychange', flip)
    return () => document.removeEventListener('visibilitychange', flip)
  }, [])
  return () => Math.min(CAP, Math.round((acc.current + (from.current === null ? 0 : performance.now() - from.current)) / 100) / 10)
}

export default function Solve({ it, fast, exam, ask, onScore, onNext, last, place }: { place?: Place; it: Item; fast?: boolean; /** prova: nada é dito antes de confirmar a resposta */ exam?: boolean; /** pergunta o motivo do erro */ ask?: (why: string) => void; onScore: (s: Score, move: string | null, /** respondeu a linha inteira na primeira confirmação */ whole?: boolean, outcome?: Outcome) => void; /** segundos totais, com a conferência */ onNext: (secs: number) => void; last?: boolean }) {
  const me = turnOf(it.fen)
  const need = it.trap || fast ? 1 : Math.ceil(it.line.length / 2)
  const [fen, setFen] = useState(it.fen)
  const [idx, setIdx] = useState(0)
  const [mark, setMark] = useState<[string, string] | null>(null)
  const [arrows, setArrows] = useState<Shape[]>([])
  const [end, setEnd] = useState<null | 'certo' | 'parte' | 'erro'>(null)
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: `${me === 'w' ? 'Brancas' : 'Pretas'} jogam. ${exam ? (fast ? 'Faça o primeiro lance e confirme.' : 'Monte a linha inteira, com as respostas do adversário, e confirme.') : fast ? 'Confie no que reconhece.' : 'Calcule antes de mexer.'}`, e: 'pensar' })
  const [why, setWhy] = useState('')
  const [refute, setRefute] = useState<string | null>(null)
  /** prova: lances ainda não confirmados */
  const [buf, setBuf] = useState<string[]>([])
  const sent = useRef(0)
  const pts = useRef(0)
  const wrong = useRef('')
  const busy = useRef(false)
  const live = useRef(true)
  const gave = useRef(false)
  const q = useSequence()
  const secs = useActive()
  const btn = useRef<HTMLButtonElement>(null)
  const line = useMemo(() => formatLine(it.fen, uciLineToSan(it.fen, it.line)), [it])
  useEffect(() => {
    live.current = true
    if (place) remember(place, it.fen, me)
    return () => { live.current = false }
  }, [])
  useEffect(() => { if (end) btn.current?.focus({ preventScroll: true }) }, [end])

  const about = it.trap ? '' : ` Tema: ${themeNames(it.themes.filter((t) => !['abertura', 'meioJogo', 'final'].includes(t))).toLowerCase() || 'cálculo'}.`
  const finish = (move: string | null, kind: 'certo' | 'parte' | 'erro', t: string) => {
    setEnd(kind)
    setMsg({ t, e: kind === 'certo' ? 'certo' : 'atencao' })
    sfx(kind === 'certo' ? 'ok' : 'fail')
    const first = pts.current > 0 ? 1 : 0
    onScore(gave.current ? [first, pts.current, need, secs(), 1] : [first, pts.current, need, secs()], move, exam && need > 1 ? sent.current === 1 && kind === 'certo' : undefined, gave.current ? 'solucao' : kind === 'certo' ? 'primeira' : 'erro')
    if (kind === 'certo' || gave.current) closeLast(it.fen)
  }
  const show = (from: string, u: string) => { setFen(from); setMark(null); setArrows([{ orig: u.slice(0, 2), dest: u.slice(2, 4), brush: 'G' }]) }
  const trapText = () => {
    const x = it.trap!
    const t = safeChess(it.fen)
    const m = playUci(t, x.t)!
    const ok = x.ok.slice(0, 3).map((u) => sanPt(uciLineToSan(it.fen, [u])[0]))
    return `${sanPt(m.san)} é tentador e não funciona: ${formatLine(t.fen(), uciLineToSan(t.fen(), x.l))}. ${ok.length === 1 ? `O lance é ${ok[0]}.` : `Servem ${ok.join(', ')}${x.ok.length > 3 ? ' e outros' : ''}.`}`
  }
  const onMove = (from: string, to: string, promotion?: string) => {
    if (end || busy.current) return
    const uci = from + to + (promotion ?? '')
    const ch = safeChess(fen)
    const m = playUci(ch, uci)
    if (!m) return
    if (exam) {
      sfxForSan(m.san)
      setFen(ch.fen())
      setMark([m.from, m.to])
      setBuf([...buf, m.from + m.to + (m.promotion ?? '')])
      return
    }
    const mate = ch.isCheckmate()
    sfxForSan(m.san)
    setFen(ch.fen())
    setMark([m.from, m.to])
    if (it.trap) {
      const ok = it.trap.ok.includes(uci) || mate
      if (ok) pts.current = 1
      return finish(uci, ok ? 'certo' : 'erro', uci === it.trap.t ? `Você caiu na armadilha. ${trapText()}` : ok ? `Certo: não havia golpe a favor. ${trapText()}` : `${sanPt(m.san)} piora a posição. ${trapText()}`)
    }
    const want = it.line[idx]
    // outra solução conferida pelo motor vale o mesmo
    if (idx === 0 && it.alt?.includes(uci)) {
      pts.current = need
      return finish(uci, 'certo', `Certo: ${sanPt(m.san)} também resolve. A linha do banco é ${line}.${about}`)
    }
    if (uci !== want && !mate) {
      wrong.current = fen + '|' + uci
      const some = pts.current > 0
      const back = fen
      window.setTimeout(() => live.current && show(back, want), 650)
      return finish(idx ? null : uci, some ? 'parte' : 'erro', `${some ? `O começo está certo, mas ${sanPt(m.san)} não era a continuação` : `${sanPt(m.san)} não é o lance`}. A linha: ${line}.${about}`)
    }
    pts.current = mate ? need : pts.current + 1
    if (mate || fast || idx + 1 >= it.line.length) return finish(idx ? null : uci, 'certo', `${mate ? 'Mate.' : 'Certo.'} ${line}.${about}`)
    busy.current = true
    setMsg({ t: 'Certo até aqui. Continue a linha.', e: 'neutro' })
    window.setTimeout(() => {
      if (!live.current) return
      const r = playUci(ch, it.line[idx + 1])
      if (r) { setFen(ch.fen()); setMark([r.from, r.to]); sfxForSan(r.san) }
      setIdx(idx + 2)
      busy.current = false
    }, PAUSE)
  }
  /** Posição depois da linha já aceita e dos lances dados. */
  const after = (moves: string[]) => {
    const ch = safeChess(it.fen)
    let l: [string, string] | null = null
    for (const u of [...it.line.slice(0, idx), ...moves]) { const m = playUci(ch, u); if (m) l = [m.from, m.to] }
    return { ch, l }
  }
  const undo = () => {
    const b = buf.slice(0, -1)
    const { ch, l } = after(b)
    setBuf(b); setFen(ch.fen()); setMark(l)
  }
  const confirm = () => {
    if (!buf.length || end) return
    sent.current++
    const moves = [...it.line.slice(0, idx), ...buf]
    const mates = (k: number) => { const ch = safeChess(it.fen); for (const u of moves.slice(0, k + 1)) playUci(ch, u); return ch.isCheckmate() }
    const g = gradeLine(it, moves, !!fast, mates)
    pts.current = g.good
    if (g.st === 'segue') {
      const ch = safeChess(it.fen)
      let r = null
      for (const u of it.line.slice(0, g.at)) r = playUci(ch, u)
      setIdx(g.at); setBuf([]); setFen(ch.fen())
      if (r) { setMark([r.from, r.to]); setMsg({ t: `Resposta guardada. O adversário joga ${sanPt(r.san)}. Continue a linha daqui e confirme de novo.`, e: 'neutro' }) }
      return
    }
    setBuf([])
    if (it.trap) {
      const ok = g.st === 'certo'
      return finish(moves[0], ok ? 'certo' : 'erro', moves[0] === it.trap.t ? `Você caiu na armadilha. ${trapText()}` : ok ? `Certo: não havia golpe a favor. ${trapText()}` : `Este lance piora a posição. ${trapText()}`)
    }
    if (g.st === 'certo') return finish(moves[0], 'certo', `${it.alt?.includes(moves[0]) ? 'Certo, por outro caminho. A linha do banco é' : 'Certo.'} ${line}.${about}`)
    const ch = safeChess(it.fen)
    for (const u of moves.slice(0, g.bad)) playUci(ch, u)
    const back = ch.fen()
    wrong.current = back + '|' + moves[g.bad!]
    show(back, it.line[g.bad!])
    const m = playUci(ch, moves[g.bad!])!
    finish(g.bad ? null : moves[0], g.good ? 'parte' : 'erro', `${g.good ? `O começo está certo, mas ${sanPt(m.san)} não era a continuação` : `${sanPt(m.san)} não é o lance`}. A linha: ${line}.${about}`)
  }
  const giveUp = () => {
    gave.current = true
    show(exam ? after([]).ch.fen() : fen, it.trap ? it.trap.ok[0] : it.line[idx])
    setBuf([])
    finish(null, pts.current ? 'parte' : 'erro', it.trap ? trapText() : `A linha: ${line}.${about}`)
  }
  const explain = async () => {
    const [f, u] = wrong.current.split('|')
    setRefute('Calculando a resposta…')
    try {
      const ch = safeChess(f)
      const m = playUci(ch, u)!
      const a = await engine.analyse(ch.fen(), { depth: 14 })
      if (live.current) setRefute(`Depois de ${sanPt(m.san)}: ${formatLine(ch.fen(), uciLineToSan(ch.fen(), a.lines[0].pv, 5))}.`)
    } catch { if (live.current) setRefute('O motor não respondeu. Tente de novo.') }
  }
  return (
    <div className="study">
      <div className="board-col"><Board fen={q.cur?.fen ?? fen} orientation={me} onMove={end ? undefined : onMove} movable={end || (exam && fast && buf.length > 0) ? 'none' : exam ? turnOf(fen) : me} lastMove={q.cur ? q.cur.last : mark} autoShapes={q.cur ? [] : arrows} /></div>
      <div className="panel">
        <Coach text={msg.t} tone={msg.e} />
        {!end && exam && (
          <div className="col" style={{ gap: 8 }}>
            <p className="small" style={{ margin: 0 }} aria-live="polite"><b>Sua resposta:</b> {buf.length ? formatLine(after([]).ch.fen(), uciLineToSan(after([]).ch.fen(), buf)) : 'nenhum lance ainda'}</p>
            <div className="row">
              <button className="btn pri" disabled={!buf.length} onClick={confirm}>Confirmar resposta</button>
              <button className="btn" disabled={!buf.length} onClick={undo}>Desfazer</button>
              <button className="btn ghost" onClick={giveUp}>Não achei</button>
            </div>
          </div>
        )}
        {!end && !exam && <div className="row"><button className="btn ghost" onClick={giveUp}>Não achei</button></div>}
        {end && end !== 'certo' && ask && (
          <div className="col" style={{ gap: 8 }}>
            <span className="small muted" id="why">O que faltou? (opcional)</span>
            <div className="row" role="group" aria-labelledby="why">{WHY.map((w) => <button key={w} className={'theme-chip' + (why === w ? ' on' : '')} aria-pressed={why === w} onClick={() => { setWhy(w); ask(w) }}>{w}</button>)}</div>
          </div>
        )}
        {refute && <p className="small" style={{ margin: 0 }} role="status">{refute}</p>}
        <SeqControls q={q} />
        {end && (
          <div className="row">
            <button ref={btn} className="btn pri" onClick={() => onNext(secs())}>{last ? 'Concluir' : 'Próxima'}</button>
            {!q.n && (it.trap ? 0 : it.line.length) > 0 && <button className="btn" onClick={() => q.play(it.fen, it.line)}>Ver a linha</button>}
            {wrong.current && !refute && <button className="btn ghost" onClick={explain}>Por que não?</button>}
            <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(it.fen)}`}>Analisar</a>
          </div>
        )}
      </div>
    </div>
  )
}
