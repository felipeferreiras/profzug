import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { go, useRoute } from './lib/router'
import { enter, glide } from './lib/gestos'
import Buscar, { openSearch } from './components/Buscar'
import Num from './components/Num'
import Toasts from './components/Toasts'
import { useStore, useDemo, setDemo, liveStreak } from './lib/store'
import { refreshReport, stopAnalysis } from './lib/scan'
import { Logo } from './components/Logo'
import { BRAND } from './config/brand'
import { iniciar, useConta } from './lib/conta'
import { livre, useAcesso } from './lib/acesso'
import Porta from './pages/Porta'
import { captureChannel } from './lib/channel'
import { embedUrl } from './lib/share'
import { Icon, PieceBadge } from './components/Icon'
import { handleLichessCallback } from './lib/lichessAuth'
import Hoje from './pages/Hoje'
import Prova from './pages/Prova'
import { patenteDe } from './lib/patentes'
import Vitrine, { PublicShell } from './pages/Vitrine'
import Explorar from './pages/Explorar'
import Partidas from './pages/Partidas'
import Trilha from './pages/Trilha'
import Progresso from './pages/Progresso'
import Conta from './pages/Conta'
import { SECTIONS, whereAmI } from './lib/nav'
import { started } from './lib/aprendizado'
import { watchTime } from './lib/ritmo'
import Profile from './pages/Profile'
import Analysis from './pages/Analysis'
import Tactics from './pages/Tactics'
import Endgames from './pages/Endgames'
import Strategy from './pages/Strategy'
import Studies from './pages/Studies'
import Repertoire from './pages/Repertoire'
import Plans from './pages/Plans'
import Settings from './pages/Settings'
import Trainer from './pages/Trainer'
import Lab from './pages/Lab'
import OpeningFocus from './pages/OpeningFocus'

function Lost() {
  return (
    <div className="col" style={{ maxWidth: 560 }}>
      <h1>Página não encontrada</h1>
      <p className="muted" style={{ margin: 0 }}>O endereço pode ter mudado ou vindo cortado no link.</p>
      <div><a className="btn pri" href="#/hoje">Ir para Hoje</a></div>
    </div>
  )
}

const MAC = /Mac|iPhone|iPad/.test(navigator.userAgent)
const liveStreak0 = (s: Parameters<typeof liveStreak>[0]) => liveStreak(s)
export default function App() {
  const route = useRoute()
  const streak = useStore(liveStreak0)
  const demo = useDemo()
  const acesso = useAcesso()
  const user = useConta().d?.user
  const name = useStore((x) => x.name)
  const bandeiras = useStore((s) => s.bandeiras), selos = useStore((s) => s.selos), patente = useStore((s) => s.patente)
  const lvl = patenteDe({ bandeiras, selos, patente })
  const pageEl = useRef<HTMLDivElement>(null)
  const path = route.join('/')
  useLayoutEffect(() => enter(pageEl.current), [path])
  const known = useStore(started)
  const anim = useStore((x) => x.settings.pieceAnim)
  // movimento reduzido vale para a tela toda, não só para o tabuleiro
  useEffect(() => { document.documentElement.classList.toggle('calm', !anim) }, [anim])
  useEffect(() => {
    captureChannel()
    iniciar()
    void refreshReport()
    void handleLichessCallback()
    const stop = watchTime()
    return stop
  }, [])
  // modo foco: só o conteúdo. Vale até sair, e não fica gravado
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) setFocus(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [focus])
  // outra posição no endereço abre outro tabuleiro; o endereço sem posição mantém o que já está aberto
  const posicao = useRef('')
  if (route[0] === 'analise' && route[1]) posicao.current = route.slice(1).join('/')
  const leaveDemo = () => { stopAnalysis(); setDemo(false); void refreshReport(); go('/perfil') }

  // endereço antigo dos estudos incorporados
  if (route[0] === 'embed') {
    window.location.replace(embedUrl(window.location.hash))
    return null
  }

  const page = (() => {
    switch (route[0]) {
      case 'perfil': return route[1] === 'abertura' && route[3] ? <OpeningFocus key={route.join('/')} color={route[2] === 'b' ? 'b' : 'w'} family={decodeURIComponent(route[3])} /> : <Profile section={route[1]} />
      case 'treinador': return <Trainer args={route.slice(1)} />
      case 'analise': return <Analysis key={posicao.current} args={route.slice(1)} />
      case 'laboratorio': return <Lab args={route.slice(1)} />
      case 'taticas': return <Tactics args={route.slice(1)} />
      case 'finais': return <Endgames args={route.slice(1)} />
      case 'estrategia': return <Strategy args={route.slice(1)} />
      case 'estudos': case 'estudo': return <Studies args={route.slice(1)} />
      case 'aberturas': return <Repertoire args={route.slice(1)} />
      case 'planos': return <Plans oferta={route[1]} />
      case 'config': return <Settings />
      case 'conta': return <Conta args={route.slice(1)} />
      case 'trilha': return <Trilha key={route.join('/')} args={route.slice(1)} />
      case 'partidas': return <Partidas />
      case 'treinos': case 'explorar': return <Explorar />
      case 'progresso': return <Progresso />
      case 'inicio': case 'hoje': case 'entrar': return route[1] === 'prova' ? <Prova /> : <Hoje />
      default: return <Lost />
    }
  })()
  const extras = <><Buscar /><Toasts /></>
  // quem está conhecendo vê a apresentação; quem já treina cai direto em Hoje
  const fora = acesso === 'fora'
  const visitor = fora || (!known && !demo && !user)
  if (route[0] === 'conhecer' || (visitor && route[0] === 'inicio')) return <><Vitrine key="v" back={!visitor} />{extras}</>
  if (visitor && route[0] === 'planos') return <><PublicShell><Plans oferta={route[1]} /></PublicShell>{extras}</>
  if (acesso !== 'dentro' && !livre(route[0])) return <><PublicShell entrada>{acesso === 'vendo' ? <div className="porta" aria-busy="true" /> : <Porta key={path} route={route} falhou={acesso === 'falhou'} />}</PublicShell><Toasts /></>
  if (fora) return <><PublicShell>{page}</PublicShell><Toasts /></>
  const { section } = whereAmI(route)
  const here = SECTIONS.find((x) => x.id === section)

  return (
    <div className={'app' + (focus ? ' foco' : '')}>
      {focus && <button className="btn sm foco-sai" autoFocus onClick={() => setFocus(false)}><Icon n="x" size={14} />Sair do foco</button>}
      <aside className="side">
        <a className="brand" href="#/hoje">
          <Logo size={36} />
          <b>{BRAND.name}</b>
        </a>
        <button className="buscar-btn" onClick={openSearch}><Icon n="buscar" />Buscar<kbd>{MAC ? '⌘' : 'Ctrl'} K</kbd></button>
        <button className="foco-btn" onClick={() => setFocus(true)}><Icon n="foco" />Modo foco</button>
        <nav aria-label="Menu" className="side-nav" ref={glide}>
          {SECTIONS.map((n) => (
            <div key={n.id}>
              <a href={n.href} className={'nav' + (section === n.id ? ' on' : '')} aria-current={section === n.id ? 'page' : undefined}><Icon n={n.ic} size={18} />{n.t}</a>
            </div>
          ))}
        </nav>
        <div className="lvl">
          <a className={'lvl-name' + (section === 'conta' ? ' on' : '')} href="#/conta"><PieceBadge code={lvl.icon} size={28} /><span><b>{name || lvl.nome}</b><small>Progresso e conta</small></span><Icon n="prox" size={16} /></a>
          <div className="bar"><i style={{ width: `${lvl.progress * 100}%` }} /></div>
          <div className="lvl-streak"><span><Icon n="bandeira" size={14} /><Num v={lvl.bandeiras} /> {lvl.bandeiras === 1 ? 'bandeira' : 'bandeiras'}</span><span className={streak ? 'fogo' : ''}><Icon n="ofensiva" size={14} /><Num v={streak} /> {streak === 1 ? 'dia' : 'dias'}</span></div>
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          {here && here.id !== 'hoje' && route[0] !== here.id ? <a className="topbar-back" href={here.href}><Icon n="ant" size={18} />{here.c ?? here.t}</a> : <a className="brand" href="#/hoje"><Logo size={30} /><b>{BRAND.short}</b></a>}
          <button className="topbar-me topbar-q" onClick={openSearch} aria-label="Buscar"><Icon n="buscar" size={20} /></button>
          <button className="topbar-me topbar-f" onClick={() => setFocus(true)} aria-label="Modo foco"><Icon n="foco" size={20} /></button>
          <a className={'topbar-me' + (section === 'conta' ? ' on' : '')} href="#/conta"><PieceBadge code={lvl.icon} size={22} />Conta</a>
        </div>
        {demo && <div className="demo-bar" role="status"><span><b>Demonstração · dados fictícios.</b> O que você fizer aqui não entra no seu progresso.</span><button className="btn sm" onClick={leaveDemo}>Sair da demonstração</button></div>}
        <div ref={pageEl} className="pagina">{page}</div>
      </main>
      <nav className="mobile-nav" aria-label="Menu">
        {SECTIONS.map((n) => <a key={n.id} href={n.href} className={section === n.id ? 'on' : ''} aria-current={section === n.id ? 'page' : undefined}><Icon n={n.ic} size={20} />{n.c ?? n.t}</a>)}
      </nav>
      {extras}
    </div>
  )
}
