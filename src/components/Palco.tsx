/** Abertura da apresentação: a pessoa diz o usuário, a câmera sobe até o tabuleiro e ele mostra a última derrota dela, com o que mais custa pontos ao lado.
    Peças e filme: ver public/licencas/pecas-3d.txt. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatLine, playUci, safeChess, sanPt, uciLineToSan } from '../lib/chessutil'
import { calm, PAUSE } from '../lib/movimento'
import { sfxForSan } from '../lib/sound'
import Board from './Board'
import { Icon } from './Icon'
import { perdas, ultimaDerrota } from '../lib/perdas'
import type { Report } from '../lib/profile'
import { go } from '../lib/router'
import { useAcesso } from '../lib/acesso'
import { scanProfile } from '../lib/scan'
import { getState, setState } from '../lib/store'

const FEN = 'r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1'
const LINE = ['f6a6', 'f7f6', 'e5f6', 'g8g7', 'a6a8']
/** Tamanho dos filmes e onde o tabuleiro termina neles: lado sobre a altura (deitado) ou a largura (em pé), e centro. */
const WIDE = { w: 1600, h: 900, side: 720, dx: 160 }, TALL = { w: 720, h: 1280, side: 576, dx: 0 }
const HEAD = 72

type Phase = 'capa' | 'subindo' | 'jogo'
const SITES = [['chesscom', 'Chess.com'], ['lichess', 'Lichess']] as const
export default function Palco() {
  const prof = getState().profile
  const [site, setSite] = useState<'chesscom' | 'lichess'>(prof.lichess && !prof.chesscom ? 'lichess' : 'chesscom')
  const [nome, setNome] = useState(prof.chesscom || prof.lichess)
  const [lendo, setLendo] = useState('')
  const [err, setErr] = useState('')
  const [rep, setRep] = useState<Report | null>(null)
  const box = useRef<HTMLElement>(null)
  const film = useRef<HTMLVideoElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [tall, setTall] = useState(() => window.innerWidth < window.innerHeight)
  const [at, setAt] = useState({ side: 0, x: 0, y: 0 })
  const [phase, setPhase] = useState<Phase>('capa')
  const kind = tall ? 'retrato' : 'paisagem'

  // o tabuleiro de verdade cai em cima do tabuleiro do último quadro
  useLayoutEffect(() => {
    const el = box.current!
    const put = () => {
      const { width: W, height: H } = el.getBoundingClientRect()
      const t = W < H, m = t ? TALL : WIDE
      const k = Math.max(W / m.w, H / m.h)
      const side = Math.floor(Math.min(m.side * k, W - 14, t ? H - 330 : H - HEAD - 40) / 8) * 8
      setTall(t)
      setAt({ side, x: Math.min(W / 2 + m.dx * k, W - side / 2 - 7), y: t ? Math.min(H / 2, H - side / 2 - 200) : Math.max(H / 2, HEAD + side / 2 + 8) })
    }
    put()
    const r = new ResizeObserver(put)
    r.observe(el)
    return () => r.disconnect()
  }, [])

  const play = () => {
    const v = film.current
    if (calm() || !v) return setPhase('jogo')
    setPhase('subindo')
    v.currentTime = 0
    v.play().catch(() => setPhase('jogo'))
  }
  useEffect(() => {
    if (phase === 'jogo') title.current?.focus({ preventScroll: true })
    if (phase !== 'subindo') return
    // filme que não carrega não prende ninguém
    const t = window.setTimeout(() => setPhase('jogo'), 4000)
    return () => clearTimeout(t)
  }, [phase])
  const ler = async (e: React.FormEvent) => {
    e.preventDefault()
    const u = nome.trim().replace(/^@/, '')
    if (!u) return setErr('Digite o seu usuário.')
    setErr(''); setLendo('Abrindo as suas partidas…')
    // com partidas lidas, o endereço inicial passa a ser Hoje: aqui a pessoa ainda está vendo o resultado
    if (!window.location.hash.startsWith('#/conhecer')) go('/conhecer')
    const { chesscom, lichess } = getState().profile
    try {
      await scanProfile(site === 'chesscom' ? { chesscom: u, lichess } : { chesscom, lichess: u }, setLendo)
      setState((s) => { s.trilha = { ...s.trilha, primeiro: true } })
      setRep(getState().profile.report as Report)
      play()
    } catch {
      setErr(`Não achei partidas de “${u}” no ${site === 'chesscom' ? 'Chess.com' : 'Lichess'}. Confira o nome e o site, ou tente de novo daqui a pouco.`)
    } finally { setLendo('') }
  }
  const leave = () => { setPhase('capa'); if (film.current) { film.current.pause(); film.current.currentTime = 0 } }

  return (
    <section ref={box} className={`palco p-${phase}` + (phase === 'jogo' && tall ? ' em-pe' : '')} aria-label="Abertura">
      <div className="palco-cena" aria-hidden>
        <picture><source media="(max-aspect-ratio: 1/1)" srcSet="arte/abertura-retrato.webp" /><img src="arte/abertura-paisagem.webp" alt="" fetchPriority="high" /></picture>
        <video key={kind} ref={film} muted playsInline preload="auto" onEnded={() => setPhase('jogo')}><source src={`arte/abertura-${kind}.mp4`} type="video/mp4" /><source src={`arte/abertura-${kind}.webm`} type="video/webm" /></video>
      </div>
      <div className="palco-sombra" aria-hidden />
      <div className="palco-capa" inert={phase !== 'capa'}>
        <h1>Descubra onde você perde pontos. Treine exatamente isso.</h1>
        <form className="descobrir" onSubmit={ler} aria-busy={!!lendo}>
          <fieldset disabled={!!lendo}>
            <legend className="sr-only">Onde você joga</legend>
            {SITES.map(([id, n]) => <label key={id}><input type="radio" name="site" checked={site === id} onChange={() => setSite(id)} /><span>{n}</span></label>)}
          </fieldset>
          <div className="descobrir-l">
            <input className="input" aria-label={`Seu usuário no ${site === 'chesscom' ? 'Chess.com' : 'Lichess'}`} placeholder="Seu usuário" value={nome} onChange={(e) => setNome(e.target.value)} readOnly={!!lendo} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={40} />
            <button className="btn pri big" disabled={!!lendo}>{lendo ? 'Lendo…' : 'Descobrir'}</button>
          </div>
          {err ? <p className="descobrir-e" role="alert">{err}</p> : <p className="small" aria-live="polite">{lendo || 'Só lemos partidas públicas, sem pedir a sua senha.'}</p>}
        </form>
        <a className="sem-conta" href="#/hoje">Não jogo nesses sites</a>
      </div>
      {phase === 'jogo' && rep && <Resultado rep={rep} at={at} tall={tall} title={title} leave={leave} />}
    </section>
  )
}

/** O que o Raio-X achou, com a última derrota no tabuleiro. */
function Resultado({ rep, at, tall, title, leave }: { rep: Report; at: { side: number; x: number; y: number }; tall: boolean; title: React.RefObject<HTMLHeadingElement | null>; leave: () => void }) {
  const fora = useAcesso() === 'fora'
  const l = perdas(rep)
  const u = ultimaDerrota(rep)
  return (
    <>
      {u && <div className="palco-tab achou" style={tall ? undefined : { width: at.side, left: at.x - at.side / 2, top: at.y - at.side / 2 }}>
        <Board fen={u.fen} orientation={u.g.color} movable="none" lastMove={u.last} coords={false} />
        <p>Sua última derrota, contra {u.g.opp}</p>
      </div>}
      <div className="palco-jogo perdas">
        <h2 ref={title} tabIndex={-1}>{l.length ? 'Você perde pontos aqui' : 'Nenhum ponto fraco claro'}</h2>
        <p className="small">{rep.total} {rep.total === 1 ? 'partida lida' : 'partidas lidas'}{rep.total < 20 && '. Com mais partidas, o resultado fica mais firme'}</p>
        {l.length > 0 ? <ol>{l.map((x, i) => fora ? <li key={x.t} className={i ? 'fechado' : undefined}>{i ? <><span aria-hidden><i /><i /></span><Icon n="cadeado" size={18} /><span className="sr-only">Ponto {i + 1}: abre com a conta</span></> : <span><b>{x.t}</b><span>{x.d}</span></span>}</li> : <li key={x.t}><a href={x.href}><span><b>{x.t}</b><span>{x.d}</span></span><Icon n="prox" size={18} /></a></li>)}</ol>
          : <p>Siga a trilha do seu nível e volte quando tiver mais partidas.</p>}
        {fora ? <><p>Quer ver a análise completa? Crie sua conta grátis.</p><div className="palco-acoes"><a className="btn pri big" href="#/perfil">Ver análise completa</a></div></> : <div className="palco-acoes"><a className="btn pri big" href={l[0]?.href ?? '#/trilha'}>{l.length ? 'Treinar o primeiro' : 'Abrir a trilha'}</a><a className="btn vidro big" href="#/perfil">Ver tudo</a></div>}
        <button className="btn ghost sm" onClick={leave}>Ler outro usuário</button>
      </div>
    </>
  )
}

/** Sacrifício e mate: dá para sentir o treino sem sair da página. */
export function Desafio() {
  const [fen, setFen] = useState(FEN)
  const [last, setLast] = useState<[string, string] | null>(null)
  const [i, setI] = useState(0)
  const [bad, setBad] = useState(0)
  const [msg, setMsg] = useState('As brancas jogam.')
  const [wait, setWait] = useState(false)
  const t = useRef(0)
  useEffect(() => () => clearTimeout(t.current), [])
  const put = (f: string, l: [string, string] | null) => { setFen(f); setLast(l) }
  const onMove = (a: string, b: string, p?: string) => {
    const ch = safeChess(fen)
    const m = playUci(ch, a + b + (p ?? ''))
    if (!m) return
    sfxForSan(m.san)
    const before = fen
    put(ch.fen(), [m.from, m.to])
    setWait(true)
    if (m.from + m.to !== LINE[i]) {
      setBad((x) => x + 1)
      setMsg(`${sanPt(m.san)} ainda não. Há um lance mais forte com xeque.`)
      t.current = window.setTimeout(() => { put(before, null); setWait(false) }, PAUSE)
      return
    }
    if (i + 1 >= LINE.length) { setI(LINE.length); return setMsg('Mate. É assim que se treina aqui.') }
    setMsg('Certo. O adversário responde…')
    t.current = window.setTimeout(() => {
      const r = playUci(ch, LINE[i + 1])!
      sfxForSan(r.san)
      put(ch.fen(), [r.from, r.to])
      setI(i + 2)
      setMsg(`Ele jogou ${sanPt(r.san)}. Continue.`)
      setWait(false)
    }, PAUSE)
  }
  const over = i >= LINE.length
  const sans = uciLineToSan(FEN, LINE.slice(0, i))
  const again = () => { put(FEN, null); setI(0); setWait(false); setMsg('De novo, agora sem ajuda.') }
  return (
    <section className="jogue" aria-labelledby="jogue">
      <div className={'jogue-tab' + (over ? ' fx-ok' : bad ? ` fx-bad${bad % 2}` : '')}>
        <Board fen={fen} orientation="w" movable={over || wait ? 'none' : 'w'} onMove={over || wait ? undefined : onMove} lastMove={last} coords={false} />
      </div>
      <div className="jogue-txt">
        <h2 id="jogue">{over ? 'Xeque-mate' : 'Mate em três. Você acha?'}</h2>
        <p aria-live="polite">{msg}</p>
        {sans.length > 0 && <p className="meta">{formatLine(FEN, sans)}</p>}
        <div className="palco-acoes">
          {over ? <><a className="btn pri big" href="#/taticas">Mais posições</a><button className="btn big" onClick={again}>De novo</button></>
            : <button className="btn" onClick={() => setMsg(`A linha: ${formatLine(fen, uciLineToSan(fen, LINE.slice(i)))}.`)}>Ver a solução</button>}
        </div>
      </div>
    </section>
  )
}
