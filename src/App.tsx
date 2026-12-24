import { useEffect, useState } from 'react'
import { useRoute, setToastHandler } from './lib/router'
import { useStore, levelOf, ensureMissions } from './lib/store'
import { Logo } from './components/Logo'
import { BRAND } from './config/brand'
import { captureChannel } from './lib/channel'
import { Icon, PieceBadge, type IconName } from './components/Icon'
import { handleLichessCallback } from './lib/lichessAuth'
import Home from './pages/Home'
import Profile from './pages/Profile'
import Analysis from './pages/Analysis'
import Tactics from './pages/Tactics'
import Endgames from './pages/Endgames'
import Strategy from './pages/Strategy'
import Studies from './pages/Studies'
import Repertoire from './pages/Repertoire'
import Plans from './pages/Plans'
import Settings from './pages/Settings'
import Embed from './pages/Embed'

const NAV = [
  { sec: 'Comece aqui' },
  { r: 'inicio', ic: 'fortaleza', t: 'Fortaleza' },
  { r: 'perfil', ic: 'raiox', t: 'Raio-X do perfil' },
  { sec: 'Treinar' },
  { r: 'taticas', ic: 'taticas', t: 'Táticas' },
  { r: 'estrategia', ic: 'estrategia', t: 'Estratégia' },
  { r: 'finais', ic: 'finais', t: 'Finais' },
  { r: 'aberturas', ic: 'repertorio', t: 'Repertório' },
  { sec: 'Estudar' },
  { r: 'estudos', ic: 'estudos', t: 'Estudos' },
  { r: 'analise', ic: 'analise', t: 'Análise' },
  { sec: 'Conta' },
  { r: 'planos', ic: 'planos', t: 'Planos' },
  { r: 'config', ic: 'config', t: 'Configurações' },
] as const

export default function App() {
  const route = useRoute()
  const xp = useStore((s) => s.xp)
  const streak = useStore((s) => s.streak)
  const lvl = levelOf(xp)
  const [toast, setToast] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  useEffect(() => setMore(false), [route.join('/')])
  useEffect(() => {
    captureChannel()
    ensureMissions()
    handleLichessCallback()
    setToastHandler((m) => {
      setToast(m)
      window.setTimeout(() => setToast(null), 2600)
    })
  }, [])

  if (route[0] === 'embed') return <Embed args={route.slice(1)} />

  const page = (() => {
    switch (route[0]) {
      case 'perfil': return <Profile />
      case 'analise': return <Analysis args={route.slice(1)} />
      case 'taticas': return <Tactics args={route.slice(1)} />
      case 'finais': return <Endgames args={route.slice(1)} />
      case 'estrategia': return <Strategy args={route.slice(1)} />
      case 'estudos': case 'estudo': return <Studies args={route.slice(1)} />
      case 'aberturas': return <Repertoire args={route.slice(1)} />
      case 'planos': return <Plans />
      case 'config': return <Settings />
      default: return <Home />
    }
  })()
  const active = route[0] === 'estudo' ? 'estudos' : route[0]

  return (
    <div className="app">
      <aside className="side">
        <a className="brand" href="#/inicio">
          <Logo size={40} />
          <div>
            <b>{BRAND.name}</b>
            <small>{BRAND.tagline}</small>
          </div>
        </a>
        <div className="lvl">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="lvl-name"><PieceBadge code={lvl.icon} />{lvl.name}</span>
            <span className="meta">{xp} XP</span>
          </div>
          <div className="bar"><i style={{ width: `${lvl.progress * 100}%` }} /></div>
          <div className="lvl-streak"><Icon n="ofensiva" size={14} />{streak.days} {streak.days === 1 ? 'dia' : 'dias'} de ofensiva</div>
        </div>
        {NAV.map((n, i) =>
          'sec' in n ? (
            <div key={i} className="nav-sec">{n.sec}</div>
          ) : (
            <a key={n.r} href={'#/' + n.r} className={'nav' + (active === n.r ? ' on' : '')}>
              <Icon n={n.ic} />
              {n.t}
            </a>
          ),
        )}
        <div className="side-foot">
          Motor: Stockfish 18 (GPLv3) no seu navegador · Peças: cburnett (GPLv2+) · <a href="#/config">créditos</a>
        </div>
      </aside>
      <main className="main">{page}</main>
      {more && (
        <div className="sheet-back" onClick={() => setMore(false)}>
          <nav className="sheet" aria-label="Todas as seções" onClick={(e) => e.stopPropagation()}>
            {NAV.map((n, i) =>
              'sec' in n ? (
                <div key={i} className="nav-sec">{n.sec}</div>
              ) : (
                <a key={n.r} href={'#/' + n.r} className={'nav' + (active === n.r ? ' on' : '')}>
                  <Icon n={n.ic} />
                  {n.t}
                </a>
              ),
            )}
          </nav>
        </div>
      )}
      <nav className="mobile-nav">
        {[
          ['inicio', 'fortaleza', 'Início'],
          ['taticas', 'taticas', 'Táticas'],
          ['perfil', 'raiox', 'Raio-X'],
          ['estudos', 'estudos', 'Estudos'],
        ].map(([r, ic, t]) => (
          <a key={r} href={'#/' + r} className={active === r && !more ? 'on' : ''}>
            <Icon n={ic as IconName} size={18} />
            {t}
          </a>
        ))}
        <button type="button" className={more || !['inicio', 'taticas', 'perfil', 'estudos'].includes(active) ? 'on' : ''} aria-expanded={more} onClick={() => setMore((m) => !m)}>
          <Icon n="mais" size={18} />
          Mais
        </button>
      </nav>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
