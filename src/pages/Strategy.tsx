import { Icon } from '../components/Icon'
import { useMemo, useState } from 'react'
import Board from '../components/Board'
import ZugCoach, { type Expr } from '../components/Zug'
import data from '../data/lessons.json'
import { engine, winPct } from '../lib/engine'
import { safeChess, playUci, sanPt, turnOf } from '../lib/chessutil'
import { sfx, sfxForSan } from '../lib/sound'
import { useStore, setState, gainXp } from '../lib/store'
import type { Shape } from '../lib/pgn'

interface Step { fen: string; prompt: string; accept: string[]; explain: string; arrows: string[] }
interface Lesson { id: string; title: string; book: string; concept: string; steps: Step[] }
const LESSONS = data as Lesson[]
const toShapes = (a: string[]): Shape[] => a.map((s) => ({ brush: s[0] as Shape['brush'], orig: s.slice(1, 3), dest: s.slice(3, 5) }))

export default function Strategy({ args }: { args: string[] }) {
  const done = useStore((s) => s.lessons)
  const cur = LESSONS.find((l) => l.id === args[0])
  if (cur) return <LessonView lesson={cur} />
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Estratégia dos clássicos</h1>
          <p>Lições “encontre o plano” inspiradas em livros em domínio público (Capablanca, Nimzowitsch). Texto original do Zug; o Stockfish confere cada resposta.</p>
        </div>
      </div>
      <div className="grid g3">
        {LESSONS.map((l, i) => (
          <a key={l.id} className={'card click' + (done[l.id]?.done ? ' hl' : '')} href={'#/estrategia/' + l.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="tag roxo">Lição {i + 1}</span>
              {done[l.id]?.done && <span className="tag ok"><Icon n="check" size={14} />{done[l.id].score}/{l.steps.length}</span>}
            </div>
            <h3 style={{ marginTop: 10 }}>{l.title}</h3>
            <p className="small muted" style={{ margin: 0 }}>{l.concept.slice(0, 120)}…</p>
            <p className="meta" style={{ marginTop: 8 }}>{l.book}</p>
          </a>
        ))}
      </div>
    </div>
  )
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const [i, setI] = useState(0)
  const step = lesson.steps[i]
  const [fen, setFen] = useState(step.fen)
  const [phase, setPhase] = useState<'intro' | 'play' | 'checking' | 'right' | 'ok' | 'wrong'>('intro')
  const [msg, setMsg] = useState<{ t: string; e: Expr }>({ t: lesson.concept, e: 'confiante' })
  const [score, setScore] = useState(0)
  const [last, setLast] = useState<[string, string] | null>(null)
  const shapes = useMemo(() => (phase === 'right' || phase === 'ok' || phase === 'wrong' ? toShapes(step.arrows) : []), [phase, step])

  const start = () => {
    setPhase('play')
    setMsg({ t: step.prompt, e: 'pensativo' })
  }
  const onMove = async (from: string, to: string, promotion?: string) => {
    const ch = safeChess(step.fen)
    const m = playUci(ch, from + to + (promotion ?? ''))
    if (!m) return
    sfxForSan(m.san)
    setFen(ch.fen())
    setLast([m.from, m.to])
    if (step.accept.includes(m.san.replace(/[+#]/, ''))) {
      setPhase('right')
      setScore((s) => s + 1)
      sfx('ok')
      setMsg({ t: `${sanPt(m.san)} — exatamente! ${step.explain}`, e: 'entusiasmado' })
      return
    }
    setPhase('checking')
    setMsg({ t: 'Hmm, lance diferente do que eu esperava. Deixa eu consultar o motor…', e: 'pensativo' })
    const [best, mine] = await Promise.all([engine.analyse(step.fen, { depth: 14 }), engine.analyse(ch.fen(), { depth: 13 })])
    const pov = (x: number) => (turnOf(step.fen) === 'w' ? x : 100 - x)
    const loss = pov(winPct(best.lines[0])) - pov(winPct(mine.lines[0]))
    if (loss <= 4) {
      setPhase('ok')
      setScore((s) => s + 0.5)
      setMsg({ t: `${sanPt(m.san)} é um lance aceitável segundo o motor, mas não é o princípio desta lição. ${step.explain}`, e: 'bemHumorado' })
    } else {
      setPhase('wrong')
      sfx('fail')
      setMsg({ t: `${sanPt(m.san)} piora a posição. ${step.explain}`, e: 'impaciente' })
    }
  }
  const nextStep = () => {
    if (i + 1 < lesson.steps.length) {
      const n = lesson.steps[i + 1]
      setI(i + 1)
      setFen(n.fen)
      setLast(null)
      setPhase('play')
      setMsg({ t: n.prompt, e: 'pensativo' })
    } else {
      const final = Math.round(score)
      setState((s) => (s.lessons[lesson.id] = { done: true, score: Math.max(final, s.lessons[lesson.id]?.score ?? 0) }))
      gainXp(30 + final * 10, 'lesson')
      sfx('win')
      setPhase('intro')
      setMsg({ t: `Lição concluída: ${final}/${lesson.steps.length}. Volte amanhã e refaça sem olhar — é assim que o conceito gruda.`, e: 'entusiasmado' })
    }
  }
  const retry = () => {
    setFen(step.fen)
    setLast(null)
    setPhase('play')
    setMsg({ t: step.prompt, e: 'pensativo' })
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href="#/estrategia">← Estratégia</a>
          <h1>{lesson.title}</h1>
          <p>{lesson.book} · passo {i + 1} de {lesson.steps.length}</p>
        </div>
      </div>
      <div className="study">
        <div className="board-col">
          <Board fen={fen} orientation={turnOf(step.fen)} onMove={phase === 'play' ? onMove : undefined} lastMove={last} autoShapes={shapes} />
        </div>
        <div className="panel">
          <ZugCoach text={msg.t} expr={msg.e} arms={phase === 'intro' ? 'point' : 'chin'} />
          <div className="card flat lesson-step">
            <b>O conceito</b>
            <p className="small" style={{ margin: '6px 0 0' }}>{lesson.concept}</p>
          </div>
          <div className="row">
            {phase === 'intro' && <button className="btn gold" onClick={start}>Começar</button>}
            {(phase === 'right' || phase === 'ok') && <button className="btn gold" onClick={nextStep}>{i + 1 < lesson.steps.length ? 'Próximo passo →' : 'Concluir lição'}</button>}
            {phase === 'wrong' && <button className="btn pri" onClick={retry}><Icon n="retry" />Tentar de novo</button>}
            {phase === 'wrong' && <button className="btn" onClick={nextStep}>Pular →</button>}
          </div>
        </div>
      </div>
    </div>
  )
}
