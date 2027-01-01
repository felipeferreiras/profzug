/** Imita a Stripe em modo de teste, com o mesmo contrato da documentação: página de pagamento, API v1 e avisos assinados. */
import { createHmac } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import { createServer } from 'node:http'

type O = Record<string, any> // oxlint-disable-line
const DIA = 86_400
const agora = () => Math.floor(Date.now() / 1000)
/** a[b][0]=c vira { a: { b: { 0: c } } } */
const ler = (t: string) => {
  const o: O = {}
  for (const [k, v] of new URLSearchParams(t)) {
    const c = k.split(/[[\]]+/).filter(Boolean)
    let x = o
    for (const y of c.slice(0, -1)) x = x[y] ??= {}
    x[c.at(-1)!] = v
  }
  return o
}

export async function stripeFalsa(porta: number, aviso: { url: string; segredo: string }, chave = 'sk_test_falsa') {
  const precos: O[] = []; const clientes = new Map<string, O>(); const sessoes = new Map<string, O>(); const subs = new Map<string, O>(); const configs: O[] = []; const avisos: O[] = []; const cupons: O[] = []; const promos: O[] = []
  const st = { fora: false, avisar: true, recusa: null as null | { rota: string; status: number; error: O } }
  let n = 0
  const base = `http://127.0.0.1:${porta}`
  const mandar = async (type: string, object: O, x: { segredo?: string; estragar?: boolean; livemode?: boolean; t?: number; fino?: boolean } = {}) => {
    const cab = { id: `evt_${++n}`, type, livemode: x.livemode ?? false }
    const corpo = JSON.stringify(x.fino ? { ...cab, related_object: { id: object.id } } : { ...cab, data: { object } })
    const t = x.t ?? agora()
    const v1 = createHmac('sha256', x.segredo ?? aviso.segredo).update(`${t}.${corpo}`).digest('hex')
    return (await fetch(aviso.url, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${'0'.repeat(64)},v1=${v1}` }, body: x.estragar ? corpo.replace('evt_', 'evt-') : corpo })).status
  }
  const mudou = async (s: O, type = 'customer.subscription.updated') => (st.avisar ? mandar(type, s) : 0)
  const pagar = async (id: string) => {
    const c = sessoes.get(id)!
    const dias = Number(c.subscription_data.trial_period_days ?? 0)
    const s: O = { id: `sub_${++n}`, object: 'subscription', status: dias ? 'trialing' : 'active', trial_end: dias ? agora() + dias * DIA : null, livemode: false, customer: c.customer, metadata: c.subscription_data.metadata, cancel_at: null, cancel_at_period_end: false, ended_at: null, items: { data: [{ current_period_start: agora(), current_period_end: agora() + (dias || 30) * DIA }] } }
    subs.set(s.id, s)
    c.subscription = s.id
    return st.avisar ? mandar('checkout.session.completed', c) : 0
  }
  const srv = createServer((q, r) => {
    void (async () => {
      const u = new URL(q.url!, base)
      let t = ''
      for await (const x of q) t += x
      const html = (h: string) => r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(h)
      const ok = (d: unknown) => r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(d))
      const nao = (s: number, error: O) => r.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify({ error }))
      const rota = u.pathname
      if (rota.startsWith('/pay/')) {
        const c = sessoes.get(rota.slice(5))!
        if (u.searchParams.has('pagar')) { await pagar(c.id); return r.writeHead(302, { location: c.success_url }).end() }
        return html('<h1>Pagamento de teste</h1><a href="?pagar">Pagar</a>')
      }
      if (rota.startsWith('/portal/')) return html('<h1>Portal da assinatura</h1>')
      if (st.fora) return nao(503, { message: 'fora do ar' })
      if (q.headers.authorization !== `Bearer ${chave}`) return nao(401, { message: `Invalid API Key provided: ${chave}` })
      if (!q.headers['stripe-version']) return nao(400, { message: 'sem versão' })
      // para conferir os pedidos com a especificação oficial, fora daqui
      if (process.env.GRAVAR_PEDIDOS) appendFileSync(process.env.GRAVAR_PEDIDOS, JSON.stringify([q.method, rota, q.method === 'GET' ? u.search.slice(1) : t]) + '\n')
      if (st.recusa?.rota === rota) return nao(st.recusa.status, st.recusa.error)
      const b = ler(q.method === 'GET' ? u.search : t)
      const [, parte, id] = /^\/(.+?)(?:\/((?:sub|cs|we|promo)_\w+))?$/.exec(rota)!
      const dono = () => (clientes.has(b.customer) ? null : { code: 'resource_missing', param: 'customer', message: `No such customer: '${b.customer}'` })
      switch (`${q.method} ${parte}`) {
        case 'GET prices': return ok({ data: precos.filter((p) => Object.values(b.lookup_keys).includes(p.lookup_key)) })
        case 'POST prices': {
          const antes = precos.find((p) => p.lookup_key === b.lookup_key)
          if (antes && b.transfer_lookup_key !== 'true') return nao(400, { message: 'A price already uses that lookup key.' })
          if (antes) antes.lookup_key = null
          const p = { id: `price_${++n}`, lookup_key: b.lookup_key, unit_amount: Number(b.unit_amount), currency: b.currency, livemode: false, recurring: { interval: b.recurring.interval, interval_count: Number(b.recurring.interval_count) } }
          precos.push(p)
          return ok(p)
        }
        case 'POST customers': { const c = { id: `cus_${++n}`, email: b.email }; clientes.set(c.id, c); return ok(c) }
        case 'POST checkout/sessions': {
          const e = dono(); if (e) return nao(400, e)
          const cs = `cs_test_${++n}`
          sessoes.set(cs, { ...b, id: cs, object: 'checkout.session', url: `${base}/pay/${cs}`, subscription: null })
          return ok(sessoes.get(cs))
        }
        case 'GET checkout/sessions': { const c = sessoes.get(id); return c ? ok({ ...c, subscription: c.subscription && subs.get(c.subscription) }) : nao(404, { code: 'resource_missing', message: 'No such session' }) }
        case 'POST coupons': { const c = { ...b, id: `cup_${++n}` }; cupons.push(c); return ok(c) }
        case 'GET promotion_codes': return ok({ data: promos.filter((p) => (!b.code || p.code === b.code) && (!b.active || p.active)) })
        case 'POST promotion_codes': {
          const ja = promos.find((p) => p.id === id)
          if (ja) { ja.active = b.active !== 'false'; return ok(ja) }
          const p = { id: `promo_${++n}`, code: b.code, active: true, created: agora(), expires_at: Number(b.expires_at), max_redemptions: b.max_redemptions ? Number(b.max_redemptions) : null, times_redeemed: 0, metadata: b.metadata, promotion: b.promotion }
          promos.push(p); return ok(p)
        }
        case 'GET webhook_endpoints': return ok({ data: avisos.map(({ secret: _, ...a }) => a) })
        case 'POST webhook_endpoints': { const a = { id: `we_${++n}`, url: b.url, enabled_events: Object.values(b.enabled_events), metadata: b.metadata, secret: 'whsec_' + String(n).padStart(32, 'c') }; avisos.push(a); return ok(a) }
        case 'DELETE webhook_endpoints': avisos.splice(avisos.findIndex((a) => a.id === id), 1); return ok({ id, deleted: true })
        case 'GET billing_portal/configurations': return ok({ data: configs })
        case 'POST billing_portal/configurations': { const c = { id: `bpc_${++n}`, metadata: b.metadata }; configs.push(c); return ok(c) }
        case 'POST billing_portal/sessions': { const e = dono(); return e ? nao(400, e) : ok({ url: `${base}/portal/${b.customer}` }) }
      }
      const s = subs.get(id)
      if (parte !== 'subscriptions' || !s) return nao(404, { code: 'resource_missing', message: 'No such subscription' })
      if (q.method === 'GET') return ok(s)
      if (s.status === 'canceled') return nao(404, { code: 'resource_missing', message: 'No such subscription' })
      if (q.method === 'DELETE') Object.assign(s, { status: 'canceled', ended_at: agora() })
      else if ('cancel_at' in b) s.cancel_at = null
      else { s.cancel_at_period_end = b.cancel_at_period_end === 'true'; s.cancel_at = s.cancel_at_period_end ? s.items.data[0].current_period_end : null }
      // o aviso pode chegar antes da resposta
      await mudou(s, q.method === 'DELETE' ? 'customer.subscription.deleted' : undefined)
      return ok(s)
    })().catch((e) => r.writeHead(500).end(String(e)))
  })
  await new Promise<void>((ok) => srv.listen(porta, '127.0.0.1', ok))
  return { url: base, precos, clientes, sessoes, subs, configs, avisos, cupons, promos, st, mandar, mudou, pagar, fechar: () => new Promise((ok) => { srv.closeAllConnections(); srv.close(ok) }) }
}
