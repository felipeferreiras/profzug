import { Icon } from '../components/Icon'
import { useEffect, useRef, useState } from 'react'
import Mini from '../components/Mini'
import Board from '../components/Board'
import Coach, { type Tone } from '../components/Coach'
import data from '../data/endgames.json'
import NextSteps from '../components/NextSteps'
import CourseHead from '../components/CourseHead'
import { closeLast, logOutcome, outcomeOf, remember } from '../lib/aprendizado'
import { rest } from '../lib/movimento'
import { Course, Mixed, ThemePage } from './finals/Course'
import { ExecPage, FlowPage, FunPage, StepPage } from './finals/Step'
import { FLOWS, FUN, STEPS } from '../data/finais-temas'
import { EXEC, themeOf, type ExecId } from '../lib/finais'
import { engine, winPct } from '../lib/engine'
import { safeChess, playUci, piecesFromFen, type Color } from '../lib/chessutil'
import { sfx, sfxForSan } from '../lib/sound'
import { useStore, setState, gainXp, getState } from '../lib/store'

interface EG { id: string; cat: string; title: string; fen: string; goal: 'mate' | 'promote' | 'draw' | 'stop'; maxMoves: number; side: Color; level: number; book: string; ideas: string[]; note: string }
const LIST = data as EG[]
const GOAL_TXT = { mate: 'Dê xeque-mate', promote: 'Promova o peão (e vença)', draw: 'Segure o empate', stop: 'Impeça a promoção' }

export default function Endgames({ args }: { args: string[] }) {
  const done = useStore((s) => s.endgames)
  const cur = LIST.find((e) => e.id === args[0])
  if (args[0] === 'tema' && themeOf(args[1] ?? '')) return <ThemePage key={args[1] + '/' + args[2]} id={args[1]} mode={args[2]} />
  if (args[0] === 'misturado') return <Mixed />
  if (args[0] === 'etapa' && args[1] === 'mates' && EXEC.includes(args[2] as ExecId)) return <ExecPage key={args[2]} id={args[2] as ExecId} />
  if (args[0] === 'etapa' && STEPS.some((s) => s.id === args[1])) return <StepPage key={args[1]} id={args[1]} />
  if (args[0] === 'fluxo' && FLOWS.some((s) => s.id === args[1])) return <FlowPage key={args[1]} id={args[1]} />
  if (args[0] === 'prazer' && FUN.some((s) => s.id === args[1])) return <FunPage key={args[1]} id={args[1]} />
  if (cur) return <Trainer key={cur.id} eg={cur} />
  const cats = [...new Set(LIST.map((e) => e.cat))]
  return (
    <div>
      <CourseHead art="finais" title="Finais" sub="Só o que serve ao seu nível, uma etapa de cada vez, de baixo para cima." />
      <Course />
      <h2 className="sec">Posições clássicas</h2>
      <p className="sec-intro">{LIST.length} posições para jogar contra o Stockfish na força máxima, com limite de lances.</p>
      {cats.map((c) => (
        <section key={c} className="galeria-s">
          <h3>{c}</h3>
          <div className="galeria">
            {LIST.filter((e) => e.cat === c).map((e) => (
              <a key={e.id} href={'#/finais/' + e.id}>
                <Mini fen={e.fen} side={e.side} />
                <b>{done[e.id]?.done && <Icon n="check" size={14} className="ok" />}{e.title}</b>
                <span className="small">{GOAL_TXT[e.goal]}, de {e.side === 'w' ? 'brancas' : 'pretas'}</span>
                <span className="meta">nível {e.level} de 3 · {e.book}</span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Trainer({ eg }: { eg: EG }) {
  const [history, setHistory] = useState<string[]>([eg.fen])
  const [last, setLast] = useState<[string, string] | null>(null)
  const [state, setStateL] = useState<'play' | 'thinking' | 'won' | 'lost'>('play')
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: `${GOAL_TXT[eg.goal]}. ${eg.note}`, e: 'neutro' })
  const [showIdeas, setShowIdeas] = useState(false)
  const userMoves = useRef(0)
  const tries = useRef(0)
  const counted = useRef(false)
  const helpSeen = useRef(false)
  const fen = history[history.length - 1]
  const opp: Color = eg.side === 'w' ? 'b' : 'w'

  useEffect(() => {
    engine.newGame()
    remember({ title: `Final: ${eg.title}`, href: '#/finais/' + eg.id }, eg.fen, eg.side)
    // se não for a vez do aluno, o motor começa
    if (safeChess(eg.fen).turn() !== eg.side) engineMove(eg.fen)
  }, []) // eslint-disable-line

  const count = (f: string, p: string) => piecesFromFen(f).filter((x) => x.p === p).length
  const pawns = (f: string, c: Color) => count(f, c + 'P')

  const judgeAfterUser = async (f: string): Promise<boolean> => {
    const ch = safeChess(f)
    if (ch.isCheckmate()) return win('Xeque-mate! Técnica de livro.')
    if (eg.goal === 'promote' && count(f, eg.side + 'Q') > count(eg.fen, eg.side + 'Q') && count(f, opp + 'Q') === 0) {
      // conferir que não perde a dama em seguida
      const r = await engine.analyse(f, { depth: 12 })
      const wp = winPct(r.lines[0])
      if ((eg.side === 'w' ? wp : 100 - wp) > 85) return win('Promoveu e a vitória está garantida!')
    }
    if (eg.goal === 'stop' && pawns(f, opp) === 0) return win('Peão capturado. Regra do quadrado aplicada!')
    if (ch.isDraw() || ch.isStalemate()) {
      if (eg.goal === 'draw' || eg.goal === 'stop') return win('Empate garantido. Defesa perfeita!')
      return lose(ch.isStalemate() ? 'Afogamento: você deixou o rei sem lances. Empate.' : 'Empate. A vitória escapou.')
    }
    if (eg.goal === 'mate' && userMoves.current >= eg.maxMoves) return lose(`Passou de ${eg.maxMoves} lances. Dá para ser mais eficiente!`)
    if (eg.goal === 'promote' || eg.goal === 'mate') {
      const r = await engine.analyse(f, { depth: 14 })
      const wp = winPct(r.lines[0])
      if ((eg.side === 'w' ? wp : 100 - wp) < 70) return lose('Esse lance deixou escapar a vitória. Volte e tente outra ideia.')
    }
    return false
  }
  const judgeAfterEngine = (f: string): boolean => {
    const ch = safeChess(f)
    if (ch.isCheckmate()) return lose('Você levou mate.')
    if (ch.isDraw() || ch.isStalemate()) {
      if (eg.goal === 'draw' || eg.goal === 'stop') return win('Empate garantido!')
      return lose('Empate. A vitória escapou.')
    }
    if ((eg.goal === 'stop' || eg.goal === 'draw') && count(f, opp + 'Q') > count(eg.fen, opp + 'Q')) return lose('O peão coroou. Revise as ideias e tente de novo.')
    if ((eg.goal === 'draw' || eg.goal === 'stop') && userMoves.current >= eg.maxMoves) return win(`Você segurou ${eg.maxMoves} lances. Missão cumprida!`)
    return false
  }
  const win = (t: string) => {
    setStateL('won')
    closeLast(eg.fen)
    if (!counted.current) { counted.current = true; logOutcome('finais', outcomeOf({ tries: tries.current, hint: helpSeen.current })) }
    setMsg({ t, e: 'certo' })
    sfx('win')
    const first = !getState().endgames[eg.id]?.done
    setState((s) => (s.endgames[eg.id] = { done: true, tries: (s.endgames[eg.id]?.tries ?? 0) + 1 }))
    gainXp(first ? 50 : 15, 'endgame')
    return true
  }
  const lose = (t: string) => {
    tries.current++
    setStateL('lost')
    setMsg({ t, e: 'atencao' })
    sfx('fail')
    setState((s) => (s.endgames[eg.id] = { done: s.endgames[eg.id]?.done ?? false, tries: (s.endgames[eg.id]?.tries ?? 0) + 1 }))
    return true
  }

  /** sem motor não há adversário nem conferência: volta ao último lance do aluno e nada é contado */
  const offline = () => {
    userMoves.current = Math.max(0, userMoves.current - 1)
    setStateL('play')
    setHistory((h) => (safeChess(h[h.length - 1]).turn() !== eg.side && h.length > 1 ? h.slice(0, -1) : h))
    setMsg({ t: 'O motor não respondeu. Nada foi contado. Tente o lance de novo ou recomece o final.', e: 'atencao' })
  }
  const engineMove = async (f: string) => {
    setStateL('thinking')
    const since = Date.now()
    let r
    try { r = await engine.analyse(f, { movetime: 700 }) } catch { return offline() }
    await rest(since)
    const ch = safeChess(f)
    const m = r.bestmove ? playUci(ch, r.bestmove) : null
    if (!m) {
      setStateL('play')
      return
    }
    sfxForSan(m.san)
    setLast([m.from, m.to])
    setHistory((h) => [...h, ch.fen()])
    if (!judgeAfterEngine(ch.fen())) setStateL('play')
  }

  const onMove = async (from: string, to: string, promotion?: string) => {
    if (state !== 'play') return
    const ch = safeChess(fen)
    const m = playUci(ch, from + to + (promotion ?? ''))
    if (!m) return
    sfxForSan(m.san)
    userMoves.current++
    setLast([m.from, m.to])
    const nf = ch.fen()
    setHistory((h) => [...h, nf])
    setStateL('thinking')
    try {
      if (!(await judgeAfterUser(nf))) await engineMove(nf)
    } catch { offline() }
  }
  const takeback = () => {
    tries.current++
    if (history.length < 3) return reset()
    userMoves.current = Math.max(0, userMoves.current - 1)
    setHistory((h) => h.slice(0, -2))
    setLast(null)
    setStateL('play')
    setMsg({ t: 'Voltamos. Pense no plano antes de mexer.', e: 'pensar' })
  }
  const reset = () => {
    userMoves.current = 0
    setHistory([eg.fen])
    setLast(null)
    setStateL('play')
    setMsg({ t: `${GOAL_TXT[eg.goal]}. ${eg.note}`, e: 'neutro' })
    if (safeChess(eg.fen).turn() !== eg.side) engineMove(eg.fen)
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href="#/finais">← Finais</a>
          <h1>{eg.title}</h1>
          <p>{GOAL_TXT[eg.goal]} · você joga de {eg.side === 'w' ? 'brancas' : 'pretas'}{eg.goal === 'mate' ? ` · limite de ${eg.maxMoves} lances` : eg.goal === 'draw' || eg.goal === 'stop' ? ` · resista ${eg.maxMoves} lances` : ''}</p>
        </div>
      </div>
      <div className="study">
        <div className="board-col">
          <Board fen={fen} orientation={eg.side} onMove={state === 'play' ? onMove : undefined} movable={eg.side} lastMove={last} />
          <div className="ctrl">
            <button className="btn" onClick={takeback} disabled={state === 'thinking'}><Icon n="undo" />Voltar lance</button>
            <button className="btn" onClick={reset}><Icon n="retry" />Recomeçar</button>
            <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(fen)}`}><Icon n="analise" />Analisar</a>
          </div>
        </div>
        <div className="panel">
          <Coach text={msg.t} tone={msg.e} />
          {state === 'thinking' && <div className="result-banner info">Stockfish pensando…</div>}
          {state === 'won' && <div className="result-banner ok"><Icon n="check" />Final dominado em {userMoves.current} lances</div>}
          {state === 'won' && (() => {
            const all = getState().endgames
            const i = LIST.findIndex((x) => x.id === eg.id)
            const next = [...LIST.slice(i + 1), ...LIST.slice(0, i)].find((x) => !all[x.id]?.done)
            return <NextSteps steps={[next && { href: '#/finais/' + next.id, label: 'Próximo final: ' + next.title, icon: 'finais' }, { href: '#/taticas/revisao', label: 'Revisões de hoje', icon: 'revisao' }, { href: '#/finais', label: 'Todos os finais' }]} />
          })()}
          {state === 'lost' && <div className="result-banner bad"><Icon n="x" />Ainda não. Use “Voltar lance” ou recomece</div>}
          <div className="card flat">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>Ideias-chave</h3>
              <button className="btn sm" onClick={() => { helpSeen.current = true; setShowIdeas((v) => !v) }}>{showIdeas ? 'Esconder' : 'Mostrar'}</button>
            </div>
            {showIdeas ? (
              <ol className="small" style={{ paddingLeft: 18 }}>{eg.ideas.map((i) => <li key={i} style={{ margin: '6px 0' }}>{i}</li>)}</ol>
            ) : (
              <p className="small muted" style={{ marginTop: 8 }}>Tente primeiro sem ajuda. Se travar, abra as ideias.</p>
            )}
            <p className="meta">{eg.book}</p>
          </div>
          <div className="small muted">Lances jogados: {userMoves.current}</div>
        </div>
      </div>
    </div>
  )
}

