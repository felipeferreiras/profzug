import { BRAND } from '../config/brand'
/**
 * Login com Lichess via OAuth2 PKCE direto do navegador (sem servidor, sem segredo).
 * O token libera o Explorador de Aberturas (que exige autenticação desde 2025)
 * e importação de estudos privados.
 */
import { setState, getState } from './store'
import { toast } from './router'

const CLIENT_ID = BRAND.slug
const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const redirectUri = () => window.location.origin + window.location.pathname

export async function loginLichess() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)).buffer)
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  const stateStr = b64url(crypto.getRandomValues(new Uint8Array(12)).buffer)
  sessionStorage.setItem('li-pkce', JSON.stringify({ verifier, state: stateStr, back: window.location.hash }))
  const p = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: 'study:read puzzle:read',
    state: stateStr,
  })
  window.location.href = 'https://lichess.org/oauth?' + p.toString()
}

export async function handleLichessCallback() {
  const q = new URLSearchParams(window.location.search)
  const code = q.get('code')
  const raw = sessionStorage.getItem('li-pkce')
  // só é a volta do Lichess se este navegador pediu o login: outro serviço também pode usar ?code=
  if (!raw || !q.get('state')) return
  const saved = JSON.parse(raw) as { verifier: string; state: string; back: string }
  sessionStorage.removeItem('li-pkce')
  window.history.replaceState(null, '', redirectUri() + (saved.back || '#/config'))
  // replaceState não avisa a rota
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  if (saved.state !== q.get('state')) return toast('O login do Lichess não conferiu. Tente de novo.')
  if (!code) return toast('Login do Lichess cancelado.')
  try {
    const r = await fetch('https://lichess.org/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: saved.verifier, redirect_uri: redirectUri(), client_id: CLIENT_ID }),
    })
    const j = await r.json()
    if (!j.access_token) throw new Error(j.error_description || 'sem token')
    setState((s) => (s.settings.lichessToken = j.access_token))
    const me = await fetch('https://lichess.org/api/account', { headers: { Authorization: 'Bearer ' + j.access_token } }).then((x) => x.json())
    if (me?.username) setState((s) => (s.profile.lichess ||= me.username))
    toast('Lichess conectado')
  } catch (e) {
    toast('Falha no login Lichess: ' + (e as Error).message)
  }
}

export async function logoutLichess() {
  const t = getState().settings.lichessToken
  if (t) fetch('https://lichess.org/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } }).catch(() => {})
  setState((s) => delete s.settings.lichessToken)
}

export interface ExplorerMove { uci: string; san: string; white: number; draws: number; black: number; averageRating?: number }
export interface ExplorerResult { white: number; draws: number; black: number; moves: ExplorerMove[]; opening?: { eco: string; name: string } | null }

export async function explorer(fen: string, db: 'lichess' | 'masters', speeds = 'blitz,rapid,classical', ratings = '1400,1600,1800,2000,2200'): Promise<ExplorerResult> {
  const t = getState().settings.lichessToken
  if (!t) throw new Error('auth')
  const url = db === 'masters'
    ? `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=12`
    : `https://explorer.lichess.ovh/lichess?variant=standard&fen=${encodeURIComponent(fen)}&speeds=${speeds}&ratings=${ratings}&moves=12`
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + t } })
  if (r.status === 401) throw new Error('auth')
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}

/** Puzzle diário do Lichess (público). */
export async function lichessDaily(): Promise<{ id: string; rating: number; themes: string[]; pgn: string; initialPly: number; solution: string[] } | null> {
  try {
    const j = await fetch('https://lichess.org/api/puzzle/daily').then((r) => r.json())
    return { id: j.puzzle.id, rating: j.puzzle.rating, themes: j.puzzle.themes, pgn: j.game.pgn, initialPly: j.puzzle.initialPly, solution: j.puzzle.solution }
  } catch {
    return null
  }
}

/** Importa um estudo do Lichess (público, ou privado com token). */
export async function fetchLichessStudy(urlOrId: string): Promise<string> {
  const m = urlOrId.match(/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?/) || urlOrId.match(/^([A-Za-z0-9]{8})$/)
  if (!m) throw new Error('Link de estudo inválido')
  const url = m[2] ? `https://lichess.org/api/study/${m[1]}/${m[2]}.pgn` : `https://lichess.org/api/study/${m[1]}.pgn`
  const t = getState().settings.lichessToken
  const r = await fetch(url, { headers: t ? { Authorization: 'Bearer ' + t } : {} })
  if (!r.ok) throw new Error('Lichess respondeu HTTP ' + r.status)
  return r.text()
}
