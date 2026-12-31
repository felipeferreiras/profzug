/** Imita o Abacate Pay em Modo Teste, com o mesmo contrato da documentação: página de pagamento, API v2 e avisos assinados. */
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'

const PUBLICA = /const PUBLICA = '([^']+)'/.exec(readFileSync(new URL('../server/abacate.ts', import.meta.url), 'utf8'))![1]
interface Checkout { id: string; externalId: string; customerId: string; produto: string; completionUrl: string; sub?: string }
interface Sub { id: string; checkoutId: string; customerId: string; status: string; createdAt: string; devMode: boolean; currentPeriodEnd: string; cancelPolicy?: string | null }

export async function abacateFalso(porta: number, aviso: { url: string; segredo: string }) {
  const produtos = new Map<string, Record<string, unknown>>()
  const checkouts = new Map<string, Checkout>()
  const subs = new Map<string, Sub>()
  const chamadas: string[] = []
  const st = { fora: false, avisar: true, perder: false, recusa: null as null | { rota: string; status: number; erro: string } }
  let n = 0
  const base = `http://127.0.0.1:${porta}`
  const mandar = async (event: string, c: Checkout, extra: { id?: string; policy?: string | null; segredo?: string; estragar?: boolean; devMode?: boolean } = {}) => {
    const s = c.sub ? subs.get(c.sub) : undefined
    const corpo = JSON.stringify({ id: extra.id ?? `log_${++n}`, event, apiVersion: 2, devMode: extra.devMode ?? true, data: { subscription: s && { id: s.id, status: s.status, cancelPolicy: extra.policy ?? null }, checkout: { id: c.id, externalId: c.externalId } } })
    const sig = createHmac('sha256', PUBLICA).update(corpo).digest('base64')
    return (await fetch(aviso.url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-webhook-secret': extra.segredo ?? aviso.segredo, 'x-webhook-signature': sig }, body: extra.estragar ? corpo.replace('"devMode":true', '"devMode":true ') : corpo })).status
  }
  const pagar = async (id: string, outro?: string) => {
    const c = checkouts.get(id)!
    if (outro) c.customerId = outro
    c.sub = `subs_${++n}`
    subs.set(c.sub, { id: c.sub, checkoutId: c.id, customerId: c.customerId, status: 'ACTIVE', createdAt: new Date().toISOString(), devMode: true, currentPeriodEnd: new Date(Date.now() + 30 * 864e5).toISOString() })
    return st.avisar ? mandar('subscription.completed', c) : 0
  }
  const srv = createServer((q, r) => {
    void (async () => {
      const u = new URL(q.url!, base)
      let t = ''
      for await (const x of q) t += x
      const b = t ? JSON.parse(t) : {}
      const ok = (data: unknown) => r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data, error: null, success: true }))
      const nao = (s: number, error: string) => r.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify({ data: null, error, success: false }))
      if (u.pathname.startsWith('/pay/')) {
        const c = checkouts.get(u.pathname.slice(5))!
        if (u.searchParams.has('pagar')) { await pagar(c.id); return r.writeHead(302, { location: c.completionUrl }).end() }
        return r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(`<h1>Pagamento de teste</h1><a href="?pagar">Simular Pagamento</a>`)
      }
      if (u.pathname.startsWith('/portal')) return r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<h1>Portal do cliente</h1>')
      chamadas.push(`${q.method} ${u.pathname}`)
      if (st.fora) return nao(503, 'fora do ar')
      if (q.headers.authorization !== 'Bearer abc_dev_falsa') return nao(401, 'Invalid key')
      if (st.recusa?.rota === u.pathname) return nao(st.recusa.status, st.recusa.erro)
      switch (u.pathname) {
        case '/products/get': { const p = produtos.get(u.searchParams.get('externalId')!); return p ? ok(p) : nao(404, 'Product not found') }
        case '/products/create': { const p = { ...b, id: `prod_${++n}`, status: 'ACTIVE', devMode: true }; produtos.set(b.externalId, p); return ok(p) }
        case '/customers/create': return ok({ id: `cust_${++n}`, email: b.email, devMode: true })
        case '/subscriptions/create': {
          const c: Checkout = { id: `bill_${++n}`, externalId: b.externalId, customerId: b.customerId, produto: b.items[0].id, completionUrl: b.completionUrl }
          checkouts.set(c.id, c)
          return ok({ id: c.id, url: `${base}/pay/${c.id}`, status: 'PENDING' })
        }
        case '/subscriptions/get': { const c = [...checkouts.values()].find((x) => x.externalId === u.searchParams.get('externalId')); const s = subs.get(u.searchParams.get('id') ?? c?.sub ?? ''); return s ? ok(s) : nao(404, 'Subscription not found') }
        case '/subscriptions/cancel': { const s = subs.get(b.id); if (!s) return nao(404, 'Subscription not found'); s.status = 'CANCELLED'; s.cancelPolicy = 'NOW'; if (st.avisar) await mandar('subscription.cancelled', checkouts.get(s.checkoutId)!, { policy: 'NOW' }); return st.perder ? nao(500, 'caiu') : ok(s) }
        case '/customer-portal/create': if (![...subs.values()].some((x) => x.checkoutId === b.checkoutId && x.customerId === b.customerId)) return nao(400, 'Customer has no payment for this checkout'); return ok({ url: `${base}/portal/${b.checkoutId}` })
        default: return nao(404, 'rota')
      }
    })().catch((e) => r.writeHead(500).end(String(e)))
  })
  await new Promise<void>((ok) => srv.listen(porta, '127.0.0.1', ok))
  return { url: base, produtos, checkouts, subs, chamadas, st, mandar, pagar, fechar: () => new Promise((ok) => { srv.closeAllConnections(); srv.close(ok) }) }
}
