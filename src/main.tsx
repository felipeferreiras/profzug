import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts/fonts.css'
import './styles.css'
import './telas.css'
import App from './App.tsx'

// um endereço só: o progresso salvo no navegador não passa de www para sem www
if (location.hostname === 'www.chessmission.com') location.replace(location.href.replace('//www.', '//'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
