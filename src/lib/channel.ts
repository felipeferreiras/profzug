/**
 * Origem do aluno por canal de divulgação. Lê ?canal= na chegada, guarda o
 * primeiro e o último canal e limpa o parâmetro do endereço, para que um link
 * repassado pelo aluno não conte como vindo do mesmo canal.
 */
import { CHANNELS, type Channel } from '../config/channels'
import { setState, getState } from './store'

const VALID = /^[a-z0-9-]{1,40}$/

export function captureChannel() {
  const url = new URL(window.location.href)
  const raw = url.searchParams.get('canal')?.toLowerCase()
  if (!raw) return
  url.searchParams.delete('canal')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  if (!VALID.test(raw)) return
  // Fica gravado mesmo assim (dá para cadastrar depois), mas avisa quem está montando os links.
  if (!channelById(raw)) console.warn(`[canal] "${raw}" não está em src/config/channels.ts`)
  const at = new Date().toISOString()
  setState((s) => {
    s.origin.first ??= { id: raw, at }
    s.origin.last = { id: raw, at }
    s.origin.visits[raw] = (s.origin.visits[raw] ?? 0) + 1
  })
}

export const channelById = (id?: string): Channel | undefined => CHANNELS.find((c) => c.id === id)
export const lastChannel = () => channelById(getState().origin.last?.id)

/** Link do app (ou de uma rota dele) já marcado com o canal. */
export function channelLink(channelId: string | undefined, hashPath = '#/inicio') {
  const base = window.location.href.split('#')[0].split('?')[0].replace(/embed\.html$/, '')
  return base + (channelId ? `?canal=${encodeURIComponent(channelId)}` : '') + hashPath
}
