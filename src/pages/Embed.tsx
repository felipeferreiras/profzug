/** Visualizador mínimo para incorporar em sites/blogs (iframe). */
import StudyBoard from '../components/StudyBoard'
import { Logo } from '../components/Logo'
import { BRAND } from '../config/brand'
import { decodeStudy } from '../lib/share'
import { channelLink } from '../lib/channel'

export default function Embed({ args }: { args: string[] }) {
  const s = args[0] ? decodeStudy(args[0]) : null
  if (!s) return <div className="embed-body notice err">Estudo inválido.</div>
  // #/embed/<estudo>/<canal>/<id do estudo da biblioteca>
  const [, canal, seed] = args
  const open = channelLink(canal || undefined, seed ? '#/estudos/' + seed : '#/estudo/x/' + args[0])
  return (
    <div className="embed-body">
      <div className="row" style={{ marginBottom: 8 }}>
        <Logo size={28} />
        <b>{s.t}</b>
        <div className="spacer" />
        <a className="small" href={open} target="_blank" rel="noreferrer">Abrir na {BRAND.name} ↗</a>
      </div>
      <StudyBoard pgn={s.c[0]?.p ?? ''} compact />
    </div>
  )
}
