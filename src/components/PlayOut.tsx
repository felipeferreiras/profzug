/** Jogar uma posição até o fim contra o Stockfish, com um objetivo: converter ou resistir. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Board from './Board'
import Coach, { type Tone } from './Coach'
import { Icon } from './Icon'
import { engine, winPct } from '../lib/engine'
import { safeChess, playUci, sanPt, uciLineToSan, turnOf, type Color } from '../lib/chessutil'
import { sfx, sfxForSan } from '../lib/sound'
import { rest } from '../lib/movimento'

/** Lances do aluno até o objetivo contar como cumprido. */
const LENGTH = 15
export default function PlayOut({ fen: from, me, goal, onDone }: { fen: string; me: Color; goal: 'converter' | 'resistir'; onDone?: (ok: boolean) => void }) {
  const [hist, setHist] = useState<{ fen: string; last: [string, string] | null }[]>([{ fen: from, last: null }])
  const [state, setState] = useState<'play' | 'busy' | 'ok' | 'bad'>('busy')
  const [wp, setWp] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: '', e: 'neutro' })
  const live = useRef(true)
  const start = useRef(50)
  const cur = hist[hist.length - 1]
  const mine = useMemo(() => hist.filter((h, i) => i && turnOf(h.fen) !== me).length, [hist, me])
  const pov = (x: number) => (me === 'w' ? x : 100 - x)

  useEffect(() => {
    live.current = true
    void begin()
    return () => {
      live.current = false
    }
  }, []) // eslint-disable-line

  const end = (ok: boolean, t: string) => {
    setState(ok ? 'ok' : 'bad')
    setMsg({ t, e: ok ? 'certo' : 'atencao' })
    sfx(ok ? 'win' : 'fail')
    onDone?.(ok)
  }
  const fail = () => live.current && (setState('play'), setMsg({ t: 'O motor não respondeu. Tente o lance de novo.', e: 'atencao' }))
  const begin = async () => {
    setState('busy')
    setHist([{ fen: from, last: null }])
    setMsg({ t: goal === 'converter' ? `Você está melhor. Não deixe a vantagem escapar: resista à pressa e tire o contrajogo. São até ${LENGTH} lances.` : `Você está pior. O objetivo é resistir ${LENGTH} lances criando problemas, ou chegar ao empate.`, e: 'pensar' })
    try {
      const r = await engine.analyse(from, { depth: 13 })
      if (!live.current) return
      start.current = pov(winPct(r.lines[0]))
      setWp(start.current)
      if (turnOf(from) === me) setState('play')
      else await reply(from, 0)
    } catch {
      fail()
    }
  }
  const reply = async (fen: string, n: number) => {
    const since = Date.now()
    const r = await engine.analyse(fen, { depth: 13 })
    await rest(since)
    if (!live.current) return
    const now = pov(winPct(r.lines[0]))
    setWp(now)
    if (n && goal === 'converter' && now < 60) {
      const best = uciLineToSan(fen, r.lines[0].pv, 3).map(sanPt).join(' ')
      return end(false, `A vantagem escapou aqui: sua chance caiu para ${Math.round(now)}%. O adversário tem ${best}. Volte o lance e procure o que impede isso.`)
    }
    if (n && goal === 'resistir' && now < Math.min(3, start.current - 1)) return end(false, 'A posição ficou sem defesa. Volte o lance e procure o que mais atrapalha o adversário.')
    if (n >= LENGTH) return end(true, goal === 'converter' ? `Você segurou a vantagem por ${LENGTH} lances contra o motor: ${Math.round(now)}% de chance de vitória.` : `Você resistiu ${LENGTH} lances contra o motor na força máxima.`)
    const ch = safeChess(fen)
    const m = r.bestmove ? playUci(ch, r.bestmove) : null
    if (!m) return setState('play')
    sfxForSan(m.san)
    setHist((h) => [...h, { fen: ch.fen(), last: [m.from, m.to] }])
    if (ch.isCheckmate()) return end(false, 'Mate do adversário.')
    if (ch.isGameOver()) return end(goal === 'resistir', goal === 'resistir' ? 'Empate. Posição salva.' : 'Empate: a vantagem escapou.')
    setState('play')
  }
  const onMove = (a: string, b: string, promo?: string) => {
    if (state !== 'play') return
    const ch = safeChess(cur.fen)
    const m = playUci(ch, a + b + (promo ?? ''))
    if (!m) return
    sfxForSan(m.san)
    setHist((h) => [...h, { fen: ch.fen(), last: [m.from, m.to] }])
    if (ch.isCheckmate()) return end(true, 'Xeque-mate.')
    if (ch.isGameOver()) return end(goal === 'resistir', goal === 'resistir' ? 'Empate. Posição salva.' : ch.isStalemate() ? 'Afogamento: o rei dele ficou sem lances. Empate.' : 'Empate: a vantagem escapou.')
    setState('busy')
    reply(ch.fen(), mine + 1).catch(fail)
  }
  const back = () => {
    // volta até a última vez em que era a vez do aluno
    let h = hist.slice(0, -1)
    while (h.length > 1 && turnOf(h[h.length - 1].fen) !== me) h = h.slice(0, -1)
    if (!h.length || turnOf(h[h.length - 1].fen) !== me) return void begin()
    setHist(h)
    setState('play')
    setMsg({ t: 'Voltamos. O que o adversário quer fazer agora?', e: 'pensar' })
  }
  return (
    <div className="study">
      <div className="board-col">
        <Board fen={cur.fen} orientation={me} lastMove={cur.last} movable={state === 'play' ? me : 'none'} onMove={state === 'play' ? onMove : undefined} />
        <div className="ctrl">
          <button className="btn" onClick={back} disabled={state === 'busy' || hist.length < 2}><Icon n="undo" />Voltar lance</button>
          <button className="btn" onClick={() => void begin()} disabled={state === 'busy'}><Icon n="retry" />Recomeçar</button>
          <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(cur.fen)}`}><Icon n="analise" />Analisar</a>
        </div>
      </div>
      <div className="panel">
        <Coach text={msg.t} tone={msg.e} />
        {state === 'busy' && <div className="result-banner info">Stockfish pensando…</div>}
        {state === 'ok' && <div className="result-banner ok"><Icon n="check" />Objetivo cumprido</div>}
        {state === 'bad' && <div className="result-banner bad"><Icon n="x" />Ainda não. Volte o lance ou recomece</div>}
        <div className="small muted">Lance {Math.min(mine + 1, LENGTH)} de {LENGTH}{wp !== null && <> · sua chance de vitória: {Math.round(wp)}%</>}</div>
      </div>
    </div>
  )
}
