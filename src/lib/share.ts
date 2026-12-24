import LZ from 'lz-string'
import QRCode from 'qrcode'
import { webUrl } from './sanitize'

export interface SharedStudy { t: string; c: { t: string; p: string }[]; v?: string }

/** Limites do que chega por link: um texto comprimido pequeno pode virar um enorme. */
export const MAX_CODE = 16_000
const MAX_TEXT = 200_000

/** Descomprime um pedaço de link; null se passar do limite ou estiver corrompido. */
export function unpack(z: string): string | null {
  if (z.length > MAX_CODE) return null
  try {
    const raw = LZ.decompressFromEncodedURIComponent(z)
    return raw && raw.length <= MAX_TEXT ? raw : null
  } catch {
    return null
  }
}
export const pack = (text: string) => LZ.compressToEncodedURIComponent(text)
/** O conteúdo cabe num link que os outros vão conseguir abrir? */
export const fitsLink = (z: string) => unpack(z) !== null

export const encodeStudy = (s: SharedStudy) => pack(JSON.stringify(s))
export function decodeStudy(z: string): SharedStudy | null {
  try {
    const s = JSON.parse(unpack(z) || 'null')
    if (typeof s?.t !== 'string' || !Array.isArray(s.c) || !s.c.length || s.c.length > 64) return null
    if (!s.c.every((c: unknown) => { const x = c as SharedStudy['c'][0] | null; return typeof x?.t === 'string' && typeof x.p === 'string' })) return null
    return { t: s.t.slice(0, 200), c: s.c.map((c: SharedStudy['c'][0]) => ({ t: c.t.slice(0, 200), p: c.p })), v: webUrl(s.v) }
  } catch {
    return null
  }
}
/** Página dos estudos incorporados, separada do app (ver src/embed.tsx). */
export const embedUrl = (hash: string) => new URL('embed.html', window.location.href.split('#')[0]).href + hash
export async function qrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, { width: 480, margin: 1, color: { dark: '#14241F', light: '#FFFFFF' }, errorCorrectionLevel: 'M' })
}
