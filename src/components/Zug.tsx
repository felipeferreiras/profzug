/** Prof. Zug como treinador: busto do kit de marca + balão de fala. */
import { useMemo } from 'react'

export type Expr = 'confiante' | 'bemHumorado' | 'pensativo' | 'surpreso' | 'impaciente' | 'entusiasmado' | 'neutro' | 'piscando'
export type Arms = 'crossed' | 'point' | 'chin' | 'none'

declare global {
  interface Window {
    Zug?: { render: (kind: string, opts: Record<string, unknown>, attrs?: string) => string }
  }
}
const cache = new Map<string, string>()
function zugSvg(kind: string, opts: Record<string, unknown>) {
  const k = kind + JSON.stringify(opts)
  if (!cache.has(k)) {
    try {
      cache.set(k, window.Zug ? window.Zug.render(kind, opts, 'width="100%" height="100%"') : '')
    } catch {
      cache.set(k, '')
    }
  }
  return cache.get(k)!
}

export function ZugAvatar({ expr = 'confiante', arms = 'crossed', size = 120, kind = 'bust' }: { expr?: Expr; arms?: Arms; size?: number; kind?: 'bust' | 'head' }) {
  const html = useMemo(() => zugSvg(kind, kind === 'bust' ? { expr, arms } : { expr }), [expr, arms, kind])
  return <div className="zug-avatar" style={{ width: size, height: size * (kind === 'bust' ? 1.1 : 1) }} dangerouslySetInnerHTML={{ __html: html }} />
}

export function ZugLogo({ size = 40 }: { size?: number }) {
  const html = useMemo(() => zugSvg('badge', {}), [])
  return <div className="zug-logo" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />
}

export default function ZugCoach({ text, expr = 'confiante', arms = 'crossed', compact }: { text: React.ReactNode; expr?: Expr; arms?: Arms; compact?: boolean }) {
  return (
    <div className={'zug-coach' + (compact ? ' compact' : '')}>
      <ZugAvatar expr={expr} arms={arms} size={compact ? 70 : 104} kind={compact ? 'head' : 'bust'} />
      <div className="zug-bubble">{text}</div>
    </div>
  )
}
