/** Uma posição do conjunto ou da prova: uma tentativa, sem dica e sem dizer o tema. O relógio só conta com a página visível. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import { themeNames } from '../../lib/bank'
import { WHY, type Item, type Score } from '../../lib/ciclos'
import { formatLine, playUci, safeChess, sanPt, turnOf, uciLineToSan } from '../../lib/chessutil'
import { engine } from '../../lib/engine'
import { sfx, sfxForSan } from '../../lib/sound'
import type { Shape } from '../../lib/pgn'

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

export default function Solve({ it, fast, ask, onScore, onNext, last }: { it: Item; fast?: boolean; /** pergunta o motivo do erro */ ask?: (why: string) => void; onScore: (s: Score, move: string | null) => void; /** segundos totais, com a conferência */ onNext: (secs: number) => void; last?: boolean }) {
  const me = turnOf(it.fen)
  const need = it.trap || fast ? 1 : Math.ceil(it.line.length / 2)
  const [fen, setFen] = useState(it.fen)
  const [idx, setIdx] = useState(0)
  const [mark, setMark] = useState<[string, string] | null>(null)
  const [arrows, setArrows] = useState<Shape[]>([])
  const [end, setEnd] = useState<null | 'certo' | 'parte' | 'erro'>(null)
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: `${me === 'w' ? 'Brancas' : 'Pretas'} jogam. ${fast ? 'Confie no que reconhece.' : 'Calcule antes de mexer.'}`, e: 'pensar' })
  const [why, setWhy] = useState('')
  const [refute, setRefute] = useState<string | null>(null)
  const pts = useRef(0)
  const wrong = useRef('')
  const busy = useRef(false)
  const live = useRef(true)
  const secs = useActive()
  const btn = useRef<HTMLButtonElement>(null)
  const line = useMemo(() => formatLine(it.fen, uciLineToSan(it.fen, it.line)), [it])
  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])
  useEffect(() => { if (end) btn.current?.focus({ preventScroll: true }) }, [end])

  const about = it.trap ? '' : ` Tema: ${themeNames(it.themes.filter((t) => !['abertura', 'meioJogo', 'final'].includes(t))).toLowerCase() || 'cálculo'}.`
  const finish = (move: string | null, kind: 'certo' | 'parte' | 'erro', t: string) => {
    setEnd(kind)
    setMsg({ t, e: kind === 'certo' ? 'certo' : 'atencao' })
    sfx(kind === 'certo' ? 'ok' : 'fail')
    const first = pts.current > 0 ? 1 : 0
    onScore([first, pts.current, need, secs()], move)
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
    }, 380)
  }
  const giveUp = () => {
    show(fen, it.trap ? it.trap.ok[0] : it.line[idx])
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
      <div className="board-col"><Board fen={fen} orientation={me} onMove={end ? undefined : onMove} movable={end ? 'none' : me} lastMove={mark} autoShapes={arrows} /></div>
      <div className="panel">
        <Coach text={msg.t} tone={msg.e} />
        {!end && <div className="row"><button className="btn ghost" onClick={giveUp}>Não achei</button></div>}
        {end && end !== 'certo' && ask && (
          <div className="col" style={{ gap: 8 }}>
            <span className="small muted" id="why">O que faltou? (opcional)</span>
            <div className="row" role="group" aria-labelledby="why">{WHY.map((w) => <button key={w} className={'theme-chip' + (why === w ? ' on' : '')} aria-pressed={why === w} onClick={() => { setWhy(w); ask(w) }}>{w}</button>)}</div>
          </div>
        )}
        {refute && <p className="small" style={{ margin: 0 }} role="status">{refute}</p>}
        {end && (
          <div className="row">
            <button ref={btn} className="btn pri" onClick={() => onNext(secs())}>{last ? 'Concluir' : 'Próxima'}</button>
            {wrong.current && !refute && <button className="btn ghost" onClick={explain}>Por que não?</button>}
            <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(it.fen)}`}>Analisar</a>
          </div>
        )}
      </div>
    </div>
  )
}
