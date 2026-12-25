import { glide } from '../../lib/gestos'
import { useMemo, useState } from 'react'
import Board from '../../components/Board'
import Coach from '../../components/Coach'
import { fetchChessCom, fetchLichess, TERM_PT, type NGame, type Report } from '../../lib/profile'
import { repertoire, lineText, pctOf, type RepGame, type RepNode } from '../../lib/coach'
import { wilson } from '../../lib/stats'
import { sanPt, type Color } from '../../lib/chessutil'
import { HumanGate } from '../../components/Human'
import { Play } from './Mirror'
import LimitNote from '../../components/LimitNote'
import { left, spend } from '../../lib/usage'

const toRep = (g: NGame): RepGame => ({ color: g.color, result: g.result, moves: g.moves, url: g.url, family: g.family })
/** Preparação contra um adversário, com as partidas públicas dele. Nada é guardado. */
const paid = new Set<string>()
export default function Opponent({ report }: { report: Report }) {
  const [user, setUser] = useState('')
  const [site, setSite] = useState<'lichess' | 'chesscom'>('lichess')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [full, setFull] = useState(false)
  const [data, setData] = useState<{ name: string; games: NGame[] } | null>(null)
  const run = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = user.trim()
    if (!name) return
    if (!left('opponents') && !paid.has(`${site}:${name.toLowerCase()}`)) return setFull(true)
    setErr('')
    setData(null)
    setBusy('Baixando partidas públicas…')
    try {
      const r = await (site === 'lichess' ? fetchLichess : fetchChessCom)(name, 100, setBusy)
      if (!r.games.length) throw new Error('Nenhuma partida pública encontrada.')
      setData({ name, games: r.games })
      // o mesmo adversário, de novo na mesma visita, não gasta outra preparação
      const key = `${site}:${name.toLowerCase()}`
      if (!paid.has(key)) { paid.add(key); spend('opponents') }
    } catch (x) {
      setErr((x as Error).message)
    }
    setBusy('')
  }
  return (
    <div className="col" style={{ gap: 18 }}>
      <form className="card row" onSubmit={run}>
        <label className="small">Site <select className="input" value={site} onChange={(e) => setSite(e.target.value as 'lichess')}><option value="lichess">Lichess</option><option value="chesscom">Chess.com</option></select></label>
        <label className="small grow">Usuário do adversário <input className="input" value={user} maxLength={40} autoComplete="off" onChange={(e) => setUser(e.target.value)} /></label>
        <button className="btn pri" disabled={!!busy || !user.trim()}>Preparar</button>
      </form>
      {busy && <p className="muted" role="status">{busy}</p>}
      {err && <div className="notice err">{err}</div>}
      {full && <LimitNote m="opponents" />}
      {data ? <Prep key={data.name} {...data} mine={report.games} /> : !busy && <p className="small muted">Uso as últimas 100 partidas públicas para mostrar o que ele costuma jogar e onde o seu repertório encontra o dele. As partidas somem ao sair desta tela.</p>}
    </div>
  )
}

function Prep({ name, games, mine }: { name: string; games: NGame[]; mine: NGame[] }) {
  const [me, setMe] = useState<Color>('w')
  const his: Color = me === 'w' ? 'b' : 'w'
  const theirs = useMemo(() => games.filter((g) => g.color === his), [games, his])
  const rep = useMemo(() => repertoire(theirs.map(toRep), his), [theirs, his])
  const own = useMemo(() => repertoire(mine.filter((g) => g.color === me).map(toRep), me), [mine, me])
  const [path, setPath] = useState<string[]>([])
  const [play, setPlay] = useState(false)
  const style = useMemo(() => ({ book: rep, loss: {} }), [rep])
  const rating = useMemo(() => [...games].sort((a, b) => b.date - a.date)[0]?.myRating || 1500, [games])
  // caminha pela árvore dele; a chave de cada nó é a posição
  let node: RepNode | undefined = rep.nodes.get(rep.root)
  let my: RepNode | undefined = own.nodes.get(own.root)
  for (const s of path) {
    node = rep.nodes.get(node?.edges.get(s)?.to ?? '')
    my = own.nodes.get(my?.edges.get(s)?.to ?? '')
  }
  const loss = theirs.filter((g) => g.result === 'loss')
  const terms = new Map<string, number>()
  for (const g of loss) terms.set(g.term, (terms.get(g.term) ?? 0) + 1)
  const score = (n: number, pts: number) => `${pctOf(pts, n)}%`
  const ci = wilson(loss.length, theirs.length)
  const edges = [...(node?.edges.values() ?? [])].sort((a, b) => b.n - a.n).slice(0, 8)
  if (play) return <Play style={style} me={me} who={name} rating={rating} onExit={() => setPlay(false)} />
  return (
    <>
      <div className="tabs" ref={glide} style={{ alignSelf: 'flex-start' }}>
        <button className={me === 'w' ? 'on' : ''} aria-pressed={me === 'w'} onClick={() => { setMe('w'); setPath([]) }}>Você de brancas</button>
        <button className={me === 'b' ? 'on' : ''} aria-pressed={me === 'b'} onClick={() => { setMe('b'); setPath([]) }}>Você de pretas</button>
      </div>
      {!theirs.length ? <p className="muted">Sem partidas dele com essa cor.</p> : (
        <>
          <Coach tone="pensar" text={`${name} jogou ${theirs.length} partidas de ${his === 'w' ? 'brancas' : 'pretas'} e perdeu ${loss.length} (taxa provável de ${ci[0]}% a ${ci[1]}%).${loss.length ? ` Derrotas: ${[...terms].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `${n} por ${(TERM_PT[t] ?? t).toLowerCase()}`).join(', ')}.` : ''}${theirs.length < 15 ? ' São poucas partidas: use como pista.' : ''}`} />
          <div className="card spots">
            <Board fen={node?.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'} orientation={me} movable="none" />
            <div className="col spots-side">
              <div className="row small"><b>{path.length ? lineText(path) : 'Posição inicial'}</b>{path.length > 0 && <button className="btn sm" onClick={() => setPath(path.slice(0, -1))}>Voltar</button>}</div>
              {!edges.length ? <p className="small muted">As partidas dele se separam aqui.</p> : (
                <table className="tbl"><thead><tr><th>Lance</th><th>Partidas</th><th>Pontos dele</th><th>Você já jogou</th></tr></thead><tbody>
                  {edges.map((e) => <tr key={e.san}><td><button className="btn sm" onClick={() => setPath([...path, e.san])}>{sanPt(e.san)}</button></td><td>{e.n}</td><td>{score(e.n, e.pts)}</td><td>{my?.edges.get(e.san)?.n ?? 0}</td></tr>)}
                </tbody></table>
              )}
              <p className="tiny muted">{node && (node.fen.split(' ')[1] === me ? 'Lances que os adversários escolheram contra ele. “Pontos dele” baixos indicam o que o incomodou.' : 'Lances que ele escolheu.')} Menos de 5 partidas num lance não mostra tendência.</p>
              <a className="small" href={`#/analise/fen/${encodeURIComponent(node?.fen ?? '')}`}>Analisar esta posição</a>
            </div>
          </div>
          <HumanGate why={`Com o modelo de jogadores, você pode treinar contra uma imitação de ${name}: as aberturas dele e, depois, lances comuns no nível dele.`}>
            <div className="card row">
              <span className="grow small">Uma imitação de {name}: as aberturas dele e, depois, lances comuns no nível dele ({rating}). Não reproduz o estilo pessoal fora da abertura.</span>
              <button className="btn pri" onClick={() => setPlay(true)}>Jogar contra a imitação</button>
            </div>
          </HumanGate>
        </>
      )}
    </>
  )
}
