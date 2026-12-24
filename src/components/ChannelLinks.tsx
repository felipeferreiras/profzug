/** Links de divulgação por canal (Configurações). */
import { useState } from 'react'
import { CHANNELS, PLATFORM_PT } from '../config/channels'
import { channelLink, channelById } from '../lib/channel'
import { qrDataUrl } from '../lib/share'
import { useStore } from '../lib/store'
import { toast } from '../lib/router'
import { Icon } from './Icon'

export default function ChannelLinks() {
  const origin = useStore((s) => s.origin)
  const [qr, setQr] = useState<{ id: string; src: string } | null>(null)
  const showQr = async (id: string) => {
    if (qr?.id === id) return setQr(null)
    setQr({ id, src: await qrDataUrl(channelLink(id)) })
  }
  const first = channelById(origin.first?.id)
  return (
    <div className="card col">
      <h3>Canais de divulgação</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Cada perfil (Instagram, YouTube, TikTok…) divulga o próprio link. Quem chega por ele fica marcado com o canal, e o estudo em destaque do canal aparece na tela inicial. Os canais ficam em <code>src/config/channels.ts</code>.
      </p>
      <div>
        {CHANNELS.map((c) => (
          <div className="chan-row" key={c.id}>
            <div className="col" style={{ gap: 4 }}>
              <span><b style={{ fontWeight: 500 }}>{c.name}</b> <span className="meta">{PLATFORM_PT[c.platform]}{c.featuredStudy ? ` · destaque: ${c.featuredStudy}` : ''}</span></span>
              <code>{channelLink(c.id)}</code>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(channelLink(c.id)).then(() => toast('Link copiado'), () => toast('Não foi possível copiar')) }}><Icon n="link" />Copiar</button>
              <button className="btn sm ghost" onClick={() => showQr(c.id)}>{qr?.id === c.id ? 'Fechar QR' : 'QR'}</button>
            </div>
            {qr?.id === c.id && <div className="qr" style={{ gridColumn: '1 / -1', justifySelf: 'start' }}><img src={qr.src} alt={`QR code do canal ${c.name}`} /></div>}
          </div>
        ))}
      </div>
      <p className="meta" style={{ margin: 0 }}>
        Neste navegador: {first ? `primeiro acesso por ${first.name}` : origin.first ? `primeiro acesso por “${origin.first.id}” (canal não cadastrado)` : 'nenhum acesso por canal ainda'}
      </p>
    </div>
  )
}
