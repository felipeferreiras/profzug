import { useEffect, useState } from 'react'
import { useRoute, setToastHandler } from './lib/router'
import { useStore, levelOf, ensureMissions } from './lib/store'
import { ZugLogo } from './components/Zug'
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
  { r: 'inicio', ic: '🏰', t: 'Fortaleza' },
  { r: 'perfil', ic: '🩻', t: 'Raio-X do perfil' },
  { sec: 'Treinar' },
  { r: 'taticas', ic: '⚔️', t: 'Táticas' },
  { r: 'estrategia', ic: '🧭', t: 'Estratégia' },
  { r: 'finais', ic: '♔', t: 'Finais' },
  { r: 'aberturas', ic: '📖', t: 'Repertório' },
  { sec: 'Estudar' },
  { r: 'estudos', ic: '🎬', t: 'Estudos do Zug' },
  { r: 'analise', ic: '🔬', t: 'Análise' },
  { sec: 'Conta' },
  { r: 'planos', ic: '⭐', t: 'Planos' },
  { r: 'config', ic: '⚙️', t: 'Configurações' },
] as const

export default function App() {
  const route = useRoute()
  const xp = useStore((s) => s.xp)
  const streak = useStore((s) => s.streak)
  const lvl = levelOf(xp)
  const [toast, setToast] = useState<string | null>(null)
  useEffect(() => {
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
          <ZugLogo size={42} />
          <div>
            <b>Fortaleza do Zug</b>
            <small>XADREZ • ESTRATÉGIA • APRENDIZADO</small>
          </div>
        </a>
        <div className="lvl">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small"><b>{lvl.icon} {lvl.name}</b></span>
            <span className="tiny muted">{xp} XP</span>
          </div>
          <div className="bar mt" style={{ marginTop: 6 }}><i style={{ width: `${lvl.progress * 100}%` }} /></div>
          <div className="tiny muted" style={{ marginTop: 6 }}>🔥 {streak.days} dia(s) de ofensiva</div>
        </div>
        {NAV.map((n, i) =>
          'sec' in n ? (
            <div key={i} className="nav-sec">{n.sec}</div>
          ) : (
            <a key={n.r} href={'#/' + n.r} className={'nav' + (active === n.r ? ' on' : '')}>
              <span className="ic">{n.ic}</span>
              {n.t}
            </a>
          ),
        )}
        <div className="side-foot">
          Motor: Stockfish 18 (GPLv3) no seu navegador · Peças: cburnett (GPLv2+) · <a href="#/config">créditos</a>
        </div>
      </aside>
      <main className="main">{page}</main>
      <nav className="mobile-nav">
        {[
          ['inicio', '🏰', 'Início'],
          ['taticas', '⚔️', 'Táticas'],
          ['perfil', '🩻', 'Raio-X'],
          ['estudos', '🎬', 'Estudos'],
          ['analise', '🔬', 'Análise'],
        ].map(([r, ic, t]) => (
          <a key={r} href={'#/' + r} className={active === r ? 'on' : ''}>
            <span className="ic">{ic}</span>
            {t}
          </a>
        ))}
      </nav>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
