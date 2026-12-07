import { useEffect, useMemo, useRef, useState } from 'react'
import PuzzlePlayer, { type PuzzleSpec } from '../components/PuzzlePlayer'
import ZugCoach from '../components/Zug'
import puzzles from '../data/puzzles.json'
import { THEMES } from '../data/openings'
import { useStore, setState, getState, gainXp, srsReview, dueItems, updatePuzzleRating } from '../lib/store'
import { lichessDaily } from '../lib/lichessAuth'
import { parsePgn, mainline } from '../lib/pgn'
import { sfx } from '../lib/sound'
import { toast } from '../lib/router'

interface P { id: string; fen: string; moves: string[]; san: string[]; themes: string[]; rating: number; title: string; hint: string; zug: string }
const ALL = puzzles as P[]
const toSpec = (p: P): PuzzleSpec => ({ id: p.id, fen: p.fen, solution: p.moves, title: p.title, hint: p.hint, zug: p.zug })

function record(p: P, ok: boolean, hint: boolean) {
  const s = getState()
  const newRating = updatePuzzleRating(s.puzzle.rating, p.rating, ok && !hint, s.puzzle.attempts)
  setState((st) => {
    st.puzzle.attempts++
    if (ok) st.puzzle.solved++
    st.puzzle.rating = newRating
    st.puzzle.seen[p.id] = Date.now()
    for (const t of p.themes) {
      const v = (st.puzzle.byTheme[t] ??= { ok: 0, total: 0 })
      v.total++
      if (ok) v.ok++
    }
    st.srs[p.id] = srsReview(st.srs[p.id], ok ? (hint ? 1 : 2) : 0)
  })
  if (ok) gainXp(hint ? 5 : 10, 'puzzles')
}

function pickNext(theme: string | null, exclude?: string): P {
  const s = getState()
  let pool = ALL.filter((p) => (!theme || p.themes.includes(theme)) && p.id !== exclude)
  if (!pool.length) pool = ALL
  const unseen = pool.filter((p) => !s.puzzle.seen[p.id])
  const base = unseen.length ? unseen : pool
  return base.slice().sort((a, b) => Math.abs(a.rating - s.puzzle.rating) - Math.abs(b.rating - s.puzzle.rating))[Math.floor(Math.random() * Math.min(3, base.length))]
}

export default function Tactics({ args }: { args: string[] }) {
  const mode = args[0] ?? 'trilha'
  const tabs: [string, string][] = [
    ['trilha', 'Trilha'],
    ['corrida', 'Corrida'],
    ['revisao', 'Revisão'],
    ['erros', 'Seus erros'],
    ['diario', 'Diário Lichess'],
    ['temas', 'Meus temas'],
  ]
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Táticas</h1>
          <p>Puzzles conferidos pelo Stockfish, organizados por tema, com repetição espaçada.</p>
        </div>
        <div className="spacer" />
        <div className="tabs">
          {tabs.map(([k, t]) => (
            <button key={k} className={mode === k || (mode === 'p' && k === 'trilha') ? 'on' : ''} onClick={() => (window.location.hash = '#/taticas/' + k)}>{t}</button>
          ))}
        </div>
      </div>
      {mode === 'corrida' ? <Rush /> : mode === 'revisao' ? <Review /> : mode === 'erros' ? <Own /> : mode === 'diario' ? <Daily /> : mode === 'temas' ? <ThemeStats /> : <Trail key={args[1] ?? 'trail'} initialId={mode === 'p' ? args[1] : undefined} />}
    </div>
  )
}

function Trail({ initialId }: { initialId?: string }) {
  const [theme, setTheme] = useState<string | null>(null)
  const [cur, setCur] = useState<P>(() => ALL.find((p) => p.id === initialId) ?? pickNext(null))
  const rating = useStore((s) => s.puzzle.rating)
  const themes = useMemo(() => [...new Set(ALL.flatMap((p) => p.themes))], [])
  const spec = useMemo(() => toSpec(cur), [cur])
  return (
    <div className="col">
      <div className="row">
        <button className={'theme-chip' + (!theme ? ' on' : '')} onClick={() => { setTheme(null); setCur(pickNext(null, cur.id)) }}>Todos</button>
        {themes.map((t) => (
          <button key={t} className={'theme-chip' + (theme === t ? ' on' : '')} onClick={() => { setTheme(t); setCur(pickNext(t, cur.id)) }}>{THEMES[t] ?? t}</button>
        ))}
      </div>
      <div className="row small muted">
        <span>Seu rating de puzzles: <b className="gold">{rating}</b></span>
        <span>· Puzzle <b>{cur.id}</b> · rating {cur.rating}</span>
        <span>· {cur.themes.map((t) => THEMES[t] ?? t).join(', ')}</span>
      </div>
      <PuzzlePlayer spec={spec} onResult={(ok, i) => record(cur, ok, i.hint)} onNext={() => setCur(pickNext(theme, cur.id))} />
    </div>
  )
}

function Rush() {
  const [phase, setPhase] = useState<'idle' | 'run' | 'end'>('idle')
  const [left, setLeft] = useState(180)
  const [score, setScore] = useState(0)
  const [strikes, setStrikes] = useState(0)
  const [i, setI] = useState(0)
  const order = useRef<P[]>([])
  const best = useStore((s) => s.puzzle.best.rush)
  useEffect(() => {
    if (phase !== 'run') return
    const t = setInterval(() => setLeft((l) => (l <= 1 ? (setPhase('end'), 0) : l - 1)), 1000)
    return () => clearInterval(t)
  }, [phase])
  useEffect(() => {
    if (phase === 'end') {
      sfx('win')
      if (score > best) setState((s) => (s.puzzle.best.rush = score))
      gainXp(score * 4, 'puzzles')
    }
  }, [phase]) // eslint-disable-line
  const start = () => {
    order.current = ALL.slice().sort((a, b) => a.rating - b.rating + (Math.random() - 0.5) * 300)
    setScore(0)
    setStrikes(0)
    setI(0)
    setLeft(180)
    setPhase('run')
  }
  const cur = order.current[i % Math.max(1, order.current.length)]
  const spec = useMemo(() => (cur ? { ...toSpec(cur), id: cur.id + ':' + i } : null), [cur, i])
  if (phase === 'idle' || phase === 'end')
    return (
      <div className="card" style={{ maxWidth: 640 }}>
        <ZugCoach
          expr={phase === 'end' ? 'entusiasmado' : 'confiante'}
          arms="point"
          text={phase === 'end' ? `Fim! Você fez ${score} ponto(s). ${score >= best && score > 0 ? 'Novo recorde!' : `Recorde: ${best}.`}` : '3 minutos, 3 vidas. Puzzles cada vez mais difíceis. Velocidade de cálculo é o antídoto para perder no relógio.'}
        />
        <button className="btn gold mt" onClick={start}>{phase === 'end' ? 'Jogar de novo' : 'Começar corrida'}</button>
      </div>
    )
  return (
    <div className="col">
      <div className="row">
        <span className="big-timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
        <span className="rush-score">{score} <small>acertos</small></span>
        <span className="lives" aria-label={`${3 - strikes} vidas`}>{[0, 1, 2].map((k) => <i key={k} className={k < 3 - strikes ? 'on' : ''} />)}</span>
      </div>
      {spec && (
        <PuzzlePlayer
          compact
          spec={spec}
          onResult={(ok) => {
            if (ok) {
              setScore((s) => s + 1)
              setTimeout(() => setI((x) => x + 1), 500)
            } else {
              const ns = strikes + 1
              setStrikes(ns)
              if (ns >= 3) setPhase('end')
              else setTimeout(() => setI((x) => x + 1), 700)
            }
          }}
        />
      )}
    </div>
  )
}

function Review() {
  const srs = useStore((s) => s.srs)
  const due = dueItems(srs).filter((id) => ALL.some((p) => p.id === id))
  const [cur, setCur] = useState<P | null>(null)
  const p = cur ?? ALL.find((x) => x.id === due[0]) ?? null
  const spec = useMemo(() => (p ? toSpec(p) : null), [p])
  if (!p || !spec)
    return <ZugCoach expr="bemHumorado" text={`Nada para revisar agora. Os puzzles que você erra voltam aqui em intervalos crescentes (1, 3, 8 dias…). Total na memória: ${Object.keys(srs).length}.`} />
  return (
    <div className="col">
      <div className="small muted">{due.length} revisão(ões) pendente(s)</div>
      <PuzzlePlayer spec={spec} onResult={(ok, i) => record(p, ok, i.hint)} onNext={() => setCur(ALL.find((x) => x.id === dueItems(getState().srs).find((d) => d !== p.id)) ?? null)} />
    </div>
  )
}

function Own() {
  const own = useStore((s) => s.own)
  const [i, setI] = useState(0)
  const p = own[i % Math.max(1, own.length)]
  const spec = useMemo<PuzzleSpec | null>(() => (p ? { id: p.id, fen: p.fen, solution: [p.best], title: `Da sua partida (${p.phase})`, hint: `Na partida você jogou ${p.played}. Havia algo bem melhor.`, zug: `Na partida foi ${p.played}; o certo era ${p.bestSan}.`, acceptByEngine: true } : null), [p])
  if (!spec)
    return (
      <div className="card" style={{ maxWidth: 680 }}>
        <ZugCoach expr="pensativo" arms="chin" text="Aqui aparecem as posições das SUAS partidas em que você errou feio. Faça o Raio-X profundo no seu perfil e eu transformo cada erro em um puzzle." />
        <a className="btn gold mt" href="#/perfil">Ir para o Raio-X</a>
      </div>
    )
  return (
    <div className="col">
      <div className="row small muted">
        <span>{own.length} posições das suas partidas</span>
        {p.opening && <span>· {p.opening}</span>}
        {p.gameUrl && <a href={p.gameUrl} target="_blank" rel="noreferrer">· ver partida original ↗</a>}
      </div>
      <PuzzlePlayer
        spec={spec}
        onResult={(ok) => {
          setState((s) => (s.srs['own:' + p.id] = srsReview(s.srs['own:' + p.id], ok ? 2 : 0)))
          if (ok) gainXp(15, 'puzzles')
        }}
        onNext={() => setI((x) => x + 1)}
      />
    </div>
  )
}

function Daily() {
  const [spec, setSpec] = useState<PuzzleSpec | null>(null)
  const [err, setErr] = useState(false)
  const [info, setInfo] = useState<{ rating: number; themes: string[]; id: string } | null>(null)
  useEffect(() => {
    lichessDaily().then((d) => {
      if (!d) return setErr(true)
      const t = parsePgn(d.pgn)
      const ml = mainline(t.root)
      const lastNode = ml[ml.length - 1]
      const before = ml[ml.length - 2] ?? t.root
      setInfo({ rating: d.rating, themes: d.themes, id: d.id })
      setSpec({ id: 'li-' + d.id, fen: before.fen, setup: lastNode.uci ?? undefined, solution: d.solution, title: 'Puzzle diário do Lichess' })
    })
  }, [])
  if (err) return <div className="notice err">Não consegui falar com o Lichess agora. Tente mais tarde.</div>
  if (!spec) return <div className="muted">Carregando puzzle do Lichess…</div>
  return (
    <div className="col">
      {info && (
        <div className="row small muted">
          <span>Rating {info.rating}</span>· <span>{info.themes.join(', ')}</span>·
          <a href={`https://lichess.org/training/${info.id}`} target="_blank" rel="noreferrer">abrir no Lichess ↗</a>
        </div>
      )}
      <PuzzlePlayer spec={spec} onResult={(ok) => { if (ok) { gainXp(15, 'puzzles'); toast('+15 XP') } }} />
    </div>
  )
}

function ThemeStats() {
  const p = useStore((s) => s.puzzle)
  const rows = Object.entries(p.byTheme).map(([t, v]) => ({ t, ...v, pct: Math.round((v.ok / v.total) * 100) })).sort((a, b) => a.pct - b.pct)
  if (!rows.length) return <ZugCoach text="Resolva alguns puzzles e eu mostro seus temas fortes e fracos aqui." />
  return (
    <div className="grid g2">
      <div className="card">
        <h3>Desempenho por tema</h3>
        <div className="bars">
          {rows.map((r) => (
            <div className="b" key={r.t}>
              <span>{THEMES[r.t] ?? r.t}</span>
              <div className="track"><i style={{ width: `${r.pct}%`, background: r.pct >= 70 ? 'var(--ok)' : r.pct >= 45 ? 'var(--warn)' : 'var(--bad)' }} /></div>
              <span className="small">{r.pct}% ({r.total})</span>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <ZugCoach
          expr="pensativo"
          arms="chin"
          text={rows[0].pct < 60 ? `Seu ponto fraco é "${THEMES[rows[0].t] ?? rows[0].t}" (${rows[0].pct}%). Filtre a trilha por esse tema por alguns dias.` : 'Você está equilibrado nos temas. Suba a dificuldade com a Corrida.'}
        />
        <div className="grid g3 mt">
          <div className="kpi"><b>{p.rating}</b><span>rating</span></div>
          <div className="kpi"><b>{p.attempts}</b><span>tentativas</span></div>
          <div className="kpi"><b>{p.best.rush}</b><span>recorde corrida</span></div>
        </div>
      </div>
    </div>
  )
}
