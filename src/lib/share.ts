import LZ from 'lz-string'
import QRCode from 'qrcode'

export interface SharedStudy { t: string; c: { t: string; p: string }[]; v?: string }
export const encodeStudy = (s: SharedStudy) => LZ.compressToEncodedURIComponent(JSON.stringify(s))
export function decodeStudy(z: string): SharedStudy | null {
  try {
    return JSON.parse(LZ.decompressFromEncodedURIComponent(z) || 'null')
  } catch {
    return null
  }
}
export const baseUrl = () => window.location.href.split('#')[0]
export async function qrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, { width: 480, margin: 1, color: { dark: '#19372F', light: '#FFFFFF' }, errorCorrectionLevel: 'M' })
}
