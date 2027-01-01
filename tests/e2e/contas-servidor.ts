/** Site com o servidor de contas de verdade, banco em memória e uma Stripe de mentira. */
import { createServer } from 'node:http'
import { responder } from '../../server/app.ts'
import type { Env } from '../../server/env.ts'
import { stripeFalsa } from '../stripe-falsa.ts'
import { bancoFalso } from '../servidor-contas.ts'
// @ts-expect-error arquivo .mjs sem tipos
import { arquivo } from './servidor.mjs'

const SEGREDO = 'whsec_' + 's'.repeat(32)
const env: Env = { DATABASE_URL: 'x', BETTER_AUTH_SECRET: 'k3J9x2Lq8Vb5Nw7Rt4Yp6Zs1Dc0Fg2Hm', CONVITE: 'convite-teste', STRIPE_CHAVE: 'sk_test_falsa', STRIPE_AVISO: SEGREDO, ADMIN_EMAIL: 'gestao@exemplo.com', STRIPE_API: 'http://127.0.0.1:4193' }
const pool = await bancoFalso()
await stripeFalsa(4193, { url: 'http://127.0.0.1:4188/api/stripe/aviso', segredo: SEGREDO })
let ip = 0
createServer((q, r) => {
  if (!q.url!.startsWith('/api/')) return arquivo(q, r)
  void (async () => {
    const p: Buffer[] = []
    for await (const x of q) p.push(x as Buffer)
    const h = new Headers(q.headers as Record<string, string>)
    // cada visita parece vir de um lugar: os limites têm teste próprio
    h.set('cf-connecting-ip', `10.9.${(++ip >> 8) & 255}.${ip & 255}`)
    const res = await responder(new Request(`http://127.0.0.1:4188${q.url}`, { method: q.method, headers: h, body: q.method === 'GET' ? undefined : Buffer.concat(p) }), env, () => ({ pool, depois: () => {} }))
    for (const [k, v] of res.headers) if (k !== 'set-cookie') r.setHeader(k, v)
    r.setHeader('set-cookie', res.headers.getSetCookie())
    r.writeHead(res.status).end(Buffer.from(await res.arrayBuffer()))
  })().catch((e) => { console.error(e); r.writeHead(500).end() })
}).listen(4188, '127.0.0.1')
