/** O cartão da patente em imagem, montado no próprio aparelho. */
import { BRAND } from '../config/brand'
import { patenteDe, TABULEIROS } from './patentes'
import { temaDe } from './semana'
import { getState } from './store'

const L = 1080, A = 1350
const figura = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error(src)); im.src = new URL(src, document.baseURI).href })

export async function cartao(): Promise<File> {
  const s = getState()
  const p = patenteDe(s)
  const [peca, logo] = await Promise.all([figura(`pieces/${p.icon}.svg`), figura('favicon.svg'), document.fonts.load('600 120px "Playfair Display"'), document.fonts.load('500 40px Montserrat'), document.fonts.load('600 40px Montserrat')])
  const c = document.createElement('canvas')
  c.width = L; c.height = A
  const g = c.getContext('2d')!
  g.fillStyle = '#121514'; g.fillRect(0, 0, L, A)
  // a peça sobre um pedaço do tabuleiro que o aluno usa
  const [l, d] = (TABULEIROS[s.settings.boardTheme] ?? TABULEIROS.verde).cores
  const q = 180
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? d : l; g.fillRect(x * q, y * q, q, q) }
  g.drawImage(peca, L / 2 - 270, 90, 540, 540)
  const texto = (t: string, y: number, fonte: string, cor: string, x = 72) => { g.font = fonte; g.fillStyle = cor; g.fillText(t, x, y, L - x - 72) }
  if (s.name) texto(s.name, 806, '500 40px Montserrat', '#aab0ab')
  texto(p.nome, 930, '600 128px "Playfair Display"', '#e9dfc8')
  const n = (v: number, um: string, varios: string) => `${v} ${v === 1 ? um : varios}`
  texto(`${n(p.bandeiras, 'missão cumprida', 'missões cumpridas')} · ${n(p.provas, 'prova vencida', 'provas vencidas')}`, 1002, '600 40px Montserrat', '#ece8df')
  const selos = [...new Set(Object.entries(s.selos).sort(([a], [b]) => b.localeCompare(a)).map(([, t]) => temaDe(t)?.nome ?? t))].slice(0, 3)
  if (selos.length) texto(selos.join(', '), 1066, '500 36px Montserrat', '#aab0ab')
  g.drawImage(logo, 72, 1196, 82, 82)
  texto(BRAND.name, 1250, '600 40px Montserrat', '#ece8df', 178)
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'))
  if (!b) throw new Error('sem imagem')
  return new File([b], `patente-${p.nome.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}.png`, { type: 'image/png' })
}
/** No celular abre o compartilhar do aparelho; no computador salva o arquivo. */
export async function entregar(f: File): Promise<'enviou' | 'baixou'> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return 'enviou' } catch (e) { if ((e as Error).name === 'AbortError') return 'enviou' }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(f)
  a.download = f.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  return 'baixou'
}
