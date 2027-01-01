import { glide } from '../lib/gestos'
import { useEffect, useMemo, useRef, useState } from 'react'
import PuzzlePlayer, { type PuzzleSpec } from '../components/PuzzlePlayer'
import Coach from '../components/Coach'
import Session, { type Ex } from '../components/Session'
import Hanging from './Hanging'
import Cycles from './cycles/Cycles'
import { useBank, bankSpec, pick, logPuzzle, both, loadOrigins, openingCounts, type BankPuzzle } from '../lib/bank'
import { THEMES } from '../data/openings'
import { useStore, setState, getState, gainXp, srsReview, dueItems, type OwnPuzzle } from '../lib/store'
import { lichessDaily } from '../lib/lichessAuth'
import { parsePgn, mainline } from '../lib/pgn'
import { sfx } from '../lib/sound'
import { toast } from '../lib/router'

const toSpec = (p: BankPuzzle): PuzzleSpec => bankSpec(p)
const Loading = () => <p className="muted">Carregando puzzles…</p>

export default function Tactics({ args }: { args: string[] }) {
  const mode = args[0] ?? 'trilha'
  const tabs: [string, string][] = [
    ['trilha', 'Trilha'],
    ['ciclos', 'Ciclos'],
    ['penduradas', 'Penduradas'],
    ['corrida', 'Corrida'],
    ['revisao', 'Revisão'],
    ['erros', 'Seus erros'],
    ['diario', 'Diário Lichess'],
    ['temas', 'Meus temas'],
  ]
  const nome = tabs.find(([k]) => k === mode)?.[1] ?? (mode === 'tema' && args[1] && THEMES[args[1]]) ?? 'Trilha'
  const [aberto, setAberto] = useState(false)
  return (
    <div>
      <div className="page-head tat-topo"><div className="grow"><h1>{nome === 'Trilha' ? 'Táticas' : nome}</h1></div>
        <button className="btn sm" aria-expanded={aberto} aria-controls="mudar-treino" onClick={() => setAberto(!aberto)}>Mudar treino</button></div>
      {aberto && <div id="mudar-treino" className="tabs mb" ref={glide}>
        {tabs.map(([k, t]) => (
          <button key={k} className={mode === k || ((mode === 'p' || mode === 'tema' || mode === 'abertura') && k === 'trilha') ? 'on' : ''} onClick={() => { window.location.hash = '#/taticas/' + k; if (k !== 'trilha') setAberto(false) }}>{t}</button>
        ))}
      </div>}
      {mode === 'ciclos' ? <Cycles args={args.slice(1)} /> : mode === 'penduradas' ? <Hanging /> : mode === 'corrida' ? <Rush /> : mode === 'revisao' ? <Review /> : mode === 'erros' ? <Own id={args[1] && decodeURIComponent(args[1])} /> : mode === 'diario' ? <Daily /> : mode === 'temas' ? <ThemeStats /> : <Trail key={args[1] ?? 'trail'} filtros={aberto || mode === 'abertura'} initialId={mode === 'p' ? args[1] : undefined} initialTheme={mode === 'tema' ? args[1] : undefined} initialOpening={mode === 'abertura' && args[1] ? decodeURIComponent(args[1]) : undefined} />}
    </div>
  )
}

/** Temas mais úteis primeiro; o resto fica em "mais temas". */
const MAIN = ['garfo', 'cravada', 'espeto', 'pecaSolta', 'ataqueDescoberto', 'mateEm1', 'mateEm2', 'mateEm3', 'sacrificio', 'desvio', 'eliminacaoDefensor', 'defesa', 'promocao']
function Trail({ filtros, initialId, initialTheme, initialOpening }: { filtros: boolean; initialId?: string; initialTheme?: string; initialOpening?: string }) {
  const bank = useBank()
  return bank ? <TrailIn filtros={filtros} bank={bank} initialId={initialId} initialTheme={initialTheme && THEMES[initialTheme] ? initialTheme : undefined} initialOpening={initialOpening} /> : <Loading />
}
function TrailIn({ filtros, bank, initialId, initialTheme, initialOpening }: { filtros: boolean; bank: BankPuzzle[]; initialId?: string; initialTheme?: string; initialOpening?: string }) {
  const [opening, setOpening] = useState<string | null>(initialOpening ?? null)
  const [from, setFrom] = useState<Map<string, string> | null>(null)
  useEffect(() => { let live = true; void loadOrigins().then((m) => live && setFrom(m), () => {}); return () => { live = false } }, [])
  const [theme, setTheme] = useState<string | null>(initialTheme ?? null)
  const [more, setMore] = useState(!!initialTheme && !MAIN.includes(initialTheme))
  const [first] = useState(() => bank.find((p) => p.id === initialId))
  const rating = useStore((s) => s.puzzle.rating)
  const themes = useMemo(() => {
    const all = [...new Set(bank.flatMap((p) => p.themes))].filter((t) => THEMES[t])
    return [...MAIN, ...all.filter((t) => !MAIN.includes(t))]
  }, [bank])
  const counts = useMemo(() => (from ? openingCounts(bank, from, theme) : []), [bank, from, theme])
  const pool = useMemo(() => (from && opening ? both(bank, from, theme, opening) : bank), [bank, from, theme, opening])
  const none = !!from && !!opening && !pool.length
  const next = (done: string[]): Ex | null => {
    const p = (!done.length && !theme && !opening && first) || pick(pool, 1, { themes: theme ? [theme] : undefined, exclude: new Set(done) })[0]
    return p ? {
      spec: toSpec(p), onResult: (ok, i) => logPuzzle(p, ok, i.hint),
      place: { title: p.title ? `Tática: ${p.title}` : 'Tática da trilha', href: '#/taticas/p/' + p.id },
      foot: <div className="small muted">Puzzle com rating {p.rating}{p.id.startsWith('lb:') && <> · <a href={`https://lichess.org/training/${p.id.slice(3)}`} target="_blank" rel="noreferrer">ver no Lichess ↗</a></>}</div>,
    } : null
  }
  return (
    <div className="col">
      {filtros && <div className="row chips" role="group" aria-label="Filtrar por tema">
        <button className={'theme-chip' + (!theme ? ' on' : '')} aria-pressed={!theme} onClick={() => setTheme(null)}>Todos</button>
        {(more ? themes : themes.slice(0, MAIN.length)).map((t) => <button key={t} className={'theme-chip' + (theme === t ? ' on' : '')} aria-pressed={theme === t} onClick={() => setTheme(t)}>{THEMES[t]}</button>)}
        <button className="theme-chip" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Menos temas' : 'Mais temas'}</button>
      </div>}
      {filtros && counts.length > 0 && <label className="row small" style={{ gap: 10 }}>Abertura da partida
        <select className="input" style={{ width: 'auto', maxWidth: '100%' }} value={opening ?? ''} onChange={(e) => setOpening(e.target.value || null)}>
          <option value="">Qualquer uma</option>
          {opening && !counts.some(([o]) => o === opening) && <option value={opening}>{opening} (0)</option>}
          {counts.map(([o, n]) => <option key={o} value={o}>{o} ({n})</option>)}
        </select>
        {opening && !none && <span className="muted">{pool.length} {pool.length === 1 ? 'puzzle' : 'puzzles'}{theme && <> de {THEMES[theme].toLowerCase()}</>}{pool.length < 10 && '. A sessão fica mais curta'}</span>}
      </label>}
      {opening && !from ? <Loading /> : none ? <div className="notice">Nenhum puzzle do banco junta {theme ? `${THEMES[theme].toLowerCase()} e ` : ''}{opening}. <button className="btn sm" onClick={() => (theme ? setTheme(null) : setOpening(null))}>{theme ? 'Tirar o tema' : 'Ver todas as aberturas'}</button></div> : <Session key={(theme ?? 'todos') + (opening ?? '')} next={next} size={Math.min(10, pool.length)} gate="puzzles" steps={[{ href: '#/hoje', label: 'Voltar para Hoje' }]} note="Eles também entram na revisão e voltam no dia certo." />}
      <div className="small muted">Seu rating de puzzles: <b>{rating}</b></div>
    </div>
  )
}

function Rush() {
  const bank = useBank()
  const [phase, setPhase] = useState<'idle' | 'run' | 'end'>('idle')
  const [left, setLeft] = useState(180)
  const [score, setScore] = useState(0)
  const [strikes, setStrikes] = useState(0)
  const [i, setI] = useState(0)
  const order = useRef<BankPuzzle[]>([])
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
      gainXp(score * 4)
    }
  }, [phase]) // eslint-disable-line
  const start = () => {
    if (!bank) return
    // amostra nova a cada corrida, do mais fácil ao mais difícil
    order.current = bank.map((p) => [Math.random(), p] as const).sort((a, b) => a[0] - b[0]).slice(0, 80).map((x) => x[1]).sort((a, b) => a.rating - b.rating)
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
        <Coach
          tone={phase === 'end' ? 'certo' : 'neutro'}
          text={phase === 'end' ? `Fim. Você fez ${score} ponto(s). ${score >= best && score > 0 ? 'Novo recorde.' : `Recorde: ${best}.`}` : '3 minutos, 3 vidas. Puzzles cada vez mais difíceis. Velocidade de cálculo é o antídoto para perder no relógio.'}
        />
        <button className="btn gold mt" disabled={!bank} onClick={start}>{phase === 'end' ? 'Jogar de novo' : 'Começar corrida'}</button>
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

function ownSpec(p: OwnPuzzle): PuzzleSpec {
  return { id: p.id, fen: p.fen, solution: [p.best], title: `Da sua partida (${p.phase})`, hint: `Na partida você jogou ${p.played}. Havia algo bem melhor.`, note: `Na partida foi ${p.played}; o certo era ${p.bestSan}.`, acceptByEngine: true }
}

/** Uma fila só: puzzles da trilha e posições das suas partidas que venceram hoje. */
function Review() {
  const srs = useStore((s) => s.srs)
  const bank = useBank()
  const own = useStore((s) => s.own)
  const repDue = dueItems(useStore((s) => s.repertoire)).length
  const resolve = (id: string) => (id.startsWith('own:') ? own.find((o) => 'own:' + o.id === id) : bank?.find((p) => p.id === id))
  const due = dueItems(srs).filter((id) => resolve(id))
  const [start] = useState(due.length)
  if (!bank) return <Loading />
  // a fila já respondida some da lista: o resumo da sessão continua na tela
  if (!start && !due.length)
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone="neutro" text={`Nada para revisar agora. Puzzles que você erra e posições das suas partidas voltam aqui no intervalo calculado para você lembrar com 90% de chance (algoritmo FSRS). Na memória: ${Object.keys(srs).length}.`} />
        {repDue > 0 && <a className="btn pri" href="#/aberturas">Revisar {repDue} {repDue === 1 ? 'linha' : 'linhas'} de repertório</a>}
      </div>
    )
  return <ReviewRun bank={bank} due={due.length} repDue={repDue} />
}
function ReviewRun({ bank, due, repDue }: { bank: BankPuzzle[]; due: number; repDue: number }) {
  const place = { title: 'Revisão de táticas', href: '#/taticas/revisao' }
  const next = (done: string[]): Ex | null => {
    const s = getState()
    for (const id of dueItems(s.srs)) {
      if (done.includes(id)) continue
      const own = id.startsWith('own:') ? s.own.find((o) => 'own:' + o.id === id) : undefined
      if (own) return { spec: { ...ownSpec(own), id }, place, onResult: (ok, i) => logOwn(own.id, ok, i.hint) }
      const p = bank.find((x) => x.id === id)
      if (p) return { spec: toSpec(p), place, onResult: (ok, i) => logPuzzle(p, ok, i.hint) }
    }
    return null
  }
  return (
    <div className="col">
      <div className="small muted">{due === 0 ? 'Fila de hoje em dia' : due === 1 ? '1 revisão pendente' : `${due} revisões pendentes`}{repDue > 0 && <> · <a href="#/aberturas">{repDue} de repertório</a></>}</div>
      <Session next={next} size={Math.min(10, Math.max(1, due))} again="Continuar a revisão" steps={[{ href: '#/hoje', label: 'Voltar para Hoje' }]} />
    </div>
  )
}
const logOwn = (id: string, ok: boolean, hint: boolean) => {
  setState((s) => (s.srs['own:' + id] = srsReview(s.srs['own:' + id], ok ? (hint ? 1 : 2) : 0)))
  if (ok) gainXp(15)
}

function Own({ id }: { id?: string }) {
  const own = useStore((s) => s.own)
  if (!own.length)
    return (
      <div className="card" style={{ maxWidth: 680 }}>
        <Coach tone="pensar" text="Aqui aparecem as posições das SUAS partidas em que você errou feio. Faça o Raio-X profundo no seu perfil e cada erro vira um puzzle." />
        <a className="btn pri mt" href="#/perfil">Ir para o Raio-X</a>
      </div>
    )
  const from = Math.max(0, own.findIndex((o) => o.id === id))
  const next = (done: string[]): Ex | null => {
    const p = [...own.slice(from), ...own.slice(0, from)].find((o) => !done.includes(o.id))
    return p ? {
      spec: ownSpec(p), onResult: (ok, i) => logOwn(p.id, ok, i.hint), place: { title: `Da sua partida${p.opening ? `: ${p.opening}` : ''}`, href: '#/taticas/erros/' + encodeURIComponent(p.id) },
      foot: <div className="row small muted">{p.opening && <span>{p.opening}</span>}{p.gameUrl && <a href={p.gameUrl} target="_blank" rel="noreferrer">ver partida original ↗</a>}</div>,
    } : null
  }
  return (
    <div className="col">
      <div className="small muted">{own.length} posições das suas partidas</div>
      <Session next={next} size={Math.min(10, own.length)} steps={[{ href: '#/hoje', label: 'Voltar para Hoje' }]} />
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
      <PuzzlePlayer spec={spec} place={{ title: 'Puzzle diário do Lichess', href: '#/taticas/diario' }} onResult={(ok) => { if (ok) { gainXp(15); toast('+15 XP') } }} />
    </div>
  )
}

function ThemeStats() {
  const p = useStore((s) => s.puzzle)
  const rows = Object.entries(p.byTheme).map(([t, v]) => ({ t, ...v, pct: Math.round((v.ok / v.total) * 100) })).sort((a, b) => a.pct - b.pct)
  if (!rows.length) return <Coach text="Resolva alguns puzzles para ver aqui seus temas fortes e fracos." />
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
        <Coach
          tone="pensar"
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
