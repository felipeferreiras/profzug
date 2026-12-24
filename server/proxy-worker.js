/**
 * Proxy com cache para as APIs públicas do Chess.com e do Lichess.
 * Cloudflare Worker (plano gratuito: 100 mil requisições/dia).
 *
 * Uso pelo app:  https://SEU-WORKER.workers.dev/?url=<URL codificada>
 * (Configurações → "Proxy do Chess.com").
 *
 * Por que existe:
 *  - O Chess.com às vezes responde sem cabeçalho CORS ou com 429 (limite de taxa)
 *    quando muitos alunos consultam ao mesmo tempo.
 *  - Arquivos mensais FECHADOS (meses passados) nunca mudam: guardamos por 30 dias.
 *  - Mês corrente, perfil e estatísticas: cache curto (10 min).
 *
 * Segurança: só repassa GET para uma lista fechada de hosts (não é proxy aberto),
 * nunca envia cookies, e identifica o cliente com um User-Agent genérico.
 *
 * Deploy:
 *   npm i -g wrangler
 *   wrangler deploy server/proxy-worker.js --name fortaleza-proxy --compatibility-date 2026-01-01
 */

const ALLOWED_HOSTS = new Set(['api.chess.com', 'lichess.org'])
// Restrinja aos domínios onde o app estiver publicado (ou deixe '*' no MVP).
const ALLOWED_ORIGINS = ['*']

function cors(origin) {
  const allow = ALLOWED_ORIGINS.includes('*') ? '*' : ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept',
    'Access-Control-Max-Age': '86400',
  }
}

function ttlFor(target) {
  // .../games/2025/03 → mês fechado? cache longo.
  const m = target.pathname.match(/\/games\/(\d{4})\/(\d{2})$/)
  if (m) {
    const now = new Date()
    const isCurrent = Number(m[1]) === now.getUTCFullYear() && Number(m[2]) === now.getUTCMonth() + 1
    return isCurrent ? 600 : 60 * 60 * 24 * 30
  }
  return 600
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || ''
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(origin) })
    if (request.method !== 'GET') return new Response('Método não permitido', { status: 405, headers: cors(origin) })

    const raw = new URL(request.url).searchParams.get('url')
    let target
    try {
      target = new URL(raw || '')
    } catch {
      return new Response('Parâmetro ?url= inválido', { status: 400, headers: cors(origin) })
    }
    if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
      return new Response('Host não permitido', { status: 403, headers: cors(origin) })
    }

    const cache = caches.default
    const key = new Request(target.toString(), { method: 'GET' })
    const hit = await cache.match(key)
    if (hit) {
      const r = new Response(hit.body, hit)
      Object.entries(cors(origin)).forEach(([k, v]) => r.headers.set(k, v))
      r.headers.set('X-Proxy-Cache', 'HIT')
      return r
    }

    let upstream
    for (let i = 0; i < 3; i++) {
      upstream = await fetch(target.toString(), {
        headers: { 'User-Agent': 'fortaleza-xadrez-proxy/1.0', Accept: request.headers.get('Accept') || 'application/json' },
      })
      if (upstream.status !== 429) break
      await new Promise((res) => setTimeout(res, 1000 * (i + 1)))
    }

    const headers = new Headers(upstream.headers)
    headers.delete('set-cookie')
    Object.entries(cors(origin)).forEach(([k, v]) => headers.set(k, v))
    headers.set('X-Proxy-Cache', 'MISS')
    const resp = new Response(upstream.body, { status: upstream.status, headers })

    if (upstream.ok) {
      const toCache = resp.clone()
      const ch = new Headers(toCache.headers)
      ch.set('Cache-Control', `public, max-age=${ttlFor(target)}`)
      ctx.waitUntil(cache.put(key, new Response(toCache.body, { status: toCache.status, headers: ch })))
    }
    return resp
  },
}
