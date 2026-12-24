import { useEffect, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import puzzles from '../../data/puzzles.json'
import { buildItem, verdict, bandOf, bandsOk, BANDS, STEPS, type CalcItem, type Seed, type Step } from '../../lib/calc'
import { engine, winPct } from '../../lib/engine'
import { safeChess, playUci, sanPt, formatLine } from '../../lib/chessutil'
import { useStore, setState, gainXp } from '../../lib/store'
import type { GameRecord } from '../../lib/record'

const N = 5
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])
function seeds(recs: GameRecord[]): Seed[] {
  const mine = recs.flatMap((g) => g.my.filter((m) => m.err && m.loss >= 12 && m.err.line.length >= 3).map((m) => ({ id: g.key + m.ply, fen: m.err!.fen, line: m.err!.line, from: `Da sua partida · ${g.family}` })))
  const bank = (puzzles as { id: string; fen: string; moves: string[] }[]).filter((p) => p.moves.length >= 3).map((p) => ({ id: p.id, fen: p.fen, line: p.moves, from: 'Posição da trilha' }))
  return [...shuffle(mine), ...shuffle(bank)]
}

export default function Calc({ recs }: { recs: GameRecord[] }) {
  const logs = useStore((s) => s.calc)
  const [on, setOn] = useState(false)
  const v = verdict(logs)
  if (on) return <Quiz recs={recs} onEnd={() => setOn(false)} />
  return (
    <div className="col" style={{ gap: 18, maxWidth: 760 }}>
      <p style={{ margin: 0 }}>Quando você erra uma tática, a falha pode estar em três lugares: não ver o lance, perder-se na sequência ou julgar mal a posição final. O teste mede cada etapa separadamente em {N} posições, de preferência das suas partidas.</p>
      {v.n > 0 && (
        <div className="card">
          <h3>Seu resultado ({v.n} posições)</h3>
          <div className="bars">
            {(Object.keys(STEPS) as Step[]).map((k) => (
              <div className="b" key={k}><span>{STEPS[k].label}</span><div className="track"><i style={{ width: `${v.pct[k]}%`, background: v.weak === k ? 'var(--bad)' : 'var(--ok)' }} /></div><span className="small">{v.pct[k]}%</span></div>
            ))}
          </div>
          {v.weak ? <Coach tone="pensar" text={<>{STEPS[v.weak].weak} {STEPS[v.weak].tip} <a href={STEPS[v.weak].route}>Começar</a></>} />
            : <Coach text={v.n < 10 ? 'Faça pelo menos dois testes para eu apontar uma etapa com alguma segurança.' : 'As três etapas estão parecidas. Nenhuma se destaca como a causa dos seus erros.'} />}
        </div>
      )}
      <button className="btn pri" style={{ alignSelf: 'flex-start' }} onClick={() => setOn(true)}>{v.n ? 'Fazer outro teste' : 'Começar o teste'}</button>
    </div>
  )
}

function Quiz({ recs, onEnd }: { recs: GameRecord[]; onEnd: () => void }) {
  const pool = useRef<Seed[] | null>(null)
  pool.current ??= seeds(recs)
  const [item, setItem] = useState<CalcItem | null>(null)
  const [i, setI] = useState(0)
  const [step, setStep] = useState<Step>('ver')
  const [answered, setAnswered] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fen, setFen] = useState('')
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: '', e: 'pensar' })
  const [err, setErr] = useState('')
  const score = useRef({ ver: 0, calcular: 0, avaliar: 0 })

  useEffect(() => {
    let live = true
    setItem(null)
    void (async () => {
      try {
        while (live && pool.current!.length) {
          const it = await buildItem(pool.current!.shift()!)
          if (!it) continue
          if (!live) return
          setItem(it)
          setFen(it.fen)
          setStep('ver')
          setAnswered(false)
          setMsg({ t: `${it.me === 'w' ? 'Brancas' : 'Pretas'} jogam. Faça o lance que você escolheria.`, e: 'pensar' })
          return
        }
        if (live) setErr('Não há mais posições para testar agora.')
      } catch {
        if (live) setErr('O motor não abriu neste navegador.')
      }
    })()
    return () => {
      live = false
    }
  }, [i])

  if (err) return <div className="col"><div className="notice err">{err}</div><button className="btn" onClick={onEnd}>Voltar</button></div>
  if (!item) return <p className="muted" role="status">Preparando a posição {i + 1} de {N}…</p>
  const mark = (good: boolean, t: string) => {
    if (good) score.current[step]++
    setAnswered(true)
    setMsg({ t, e: good ? 'certo' : 'atencao' })
  }
  const onMove = async (from: string, to: string, promo?: string) => {
    if (busy || answered) return
    const ch = safeChess(item.fen)
    const m = playUci(ch, from + to + (promo ?? ''))
    if (!m) return
    const first = formatLine(item.fen, item.sans.slice(0, 1))
    if (m.from + m.to === item.line[0].slice(0, 4)) return mark(true, `Certo: ${first}.`)
    setBusy(true)
    const [a, b] = await Promise.all([engine.analyse(item.fen, { depth: 13 }), engine.analyse(ch.fen(), { depth: 12 })])
    setBusy(false)
    const pov = (x: number) => (item.me === 'w' ? x : 100 - x)
    const good = pov(winPct(a.lines[0])) - pov(winPct(b.lines[0])) <= 4
    mark(good, good ? `${sanPt(m.san)} também é bom. Seguimos com ${first}.` : `${sanPt(m.san)} não resolve. O lance era ${first}.`)
  }
  const go = () => {
    setAnswered(false)
    if (step === 'ver') {
      setStep('calcular')
      setMsg({ t: `Sem mexer as peças, imagine: ${formatLine(item.fen, item.sans.slice(0, 2))}. Qual é o seu próximo lance?`, e: 'pensar' })
    } else if (step === 'calcular') {
      setStep('avaliar')
      setFen(item.endFen)
      setMsg({ t: `Esta é a posição depois de ${formatLine(item.fen, item.sans)}. Como ela está para você (${item.me === 'w' ? 'brancas' : 'pretas'})?`, e: 'pensar' })
    } else if (i + 1 < N) setI(i + 1)
    else {
      setState((s) => {
        s.calc = [...s.calc, { at: Date.now(), n: N, ...score.current }].slice(-100)
      })
      gainXp(40, 'puzzles')
      onEnd()
    }
  }
  return (
    <div className="col">
      <div className="small muted">Posição {i + 1} de {N} · {item.from} · etapa: {STEPS[step].label.toLowerCase()}</div>
      <div className="study">
        <div className="board-col">
          <Board fen={fen} orientation={item.me} movable={step === 'ver' && !answered && !busy ? item.me : 'none'} onMove={step === 'ver' ? onMove : undefined} />
        </div>
        <div className="panel">
          <Coach text={busy ? 'Conferindo esse lance com o motor…' : msg.t} tone={msg.e} />
          {step === 'calcular' && !answered && <div className="row">{item.options.map((o) => <button key={o} className="btn" onClick={() => mark(o === item.answer, o === item.answer ? `Certo: ${sanPt(o)}.` : `Era ${sanPt(item.answer)}. A linha: ${formatLine(item.fen, item.sans)}.`)}>{sanPt(o)}</button>)}</div>}
          {step === 'avaliar' && !answered && (
            <div className="col" style={{ gap: 8 }}>
              {BANDS.map((b, k) => <button key={b} className="btn" onClick={() => mark(bandsOk(item.wp).has(k), `${bandsOk(item.wp).has(k) ? 'Certo.' : `Era “${BANDS[bandOf(item.wp)].toLowerCase()}”.`} O motor dá ${Math.round(item.wp)}% de chance de vitória para você.`)}>{b}</button>)}
            </div>
          )}
          {answered && <button className="btn gold" style={{ alignSelf: 'flex-start' }} onClick={go}>{step === 'avaliar' ? (i + 1 < N ? 'Próxima posição →' : 'Ver resultado') : 'Continuar →'}</button>}
        </div>
      </div>
    </div>
  )
}
