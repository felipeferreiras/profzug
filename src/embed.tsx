/**
 * Página só dos estudos incorporados (embed.html#/embed/...). É a única que outros sites
 * podem abrir numa moldura: não tem login, configurações nem o resto do app (ver cabecalhos.json).
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts/fonts.css'
import './styles.css'
import Embed from './pages/Embed'
import { useRoute } from './lib/router'

function EmbedApp() {
  const route = useRoute()
  return <Embed args={route[0] === 'embed' ? route.slice(1) : []} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><EmbedApp /></StrictMode>)
