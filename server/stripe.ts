/** Assinaturas pela Stripe. O cartão é digitado na página deles; aqui só guardamos o que vale e até quando. */
import type { Pool } from 'pg'
import { CICLO, OFERTAS, type Oferta } from './ofertas.ts'
import { BRAND } from '../src/config/brand.ts'
import { transacao } from './banco.ts'
import { Aviso, igual, type Env } from './env.ts'

const API = 'https://api.stripe.com/v1'
/** Versão fixa: a Stripe não muda o formato das respostas por conta própria. */
const VERSAO = '2026-09-30.endive'
const DIA = 86_400_000
/** Dias além do vencimento, para o cartão ser tentado de novo sem o aluno perder o plano. */
const FOLGA = 7 * DIA

/** Modo do pagamento pela chave. Chave de produção sem PAGAMENTO_REAL fica desligada, para ninguém ser cobrado por engano. */
export function modo(env: Env): 'teste' | 'real' | null {
  const k = env.STRIPE_CHAVE ?? ''
  if (/^[sr]k_test_/.test(k)) return 'teste'
  return /^[sr]k_live_/.test(k) && env.PAGAMENTO_REAL === 'sim' ? 'real' : null
}
export const ehTeste = (env: Env) => modo(env) === 'teste'

/* ───────────── API ───────────── */
type Valor = string | number | boolean | undefined | Valor[] | { [k: string]: Valor }
/** A Stripe recebe formulário: a[b][0]=c */
export function formulario(o: Record<string, Valor>): URLSearchParams {
  const p = new URLSearchParams()
  const por = (k: string, v: Valor) => {
    if (v === undefined) return
    if (typeof v === 'object') for (const [i, x] of Object.entries(v)) por(`${k}[${i}]`, x)
    else p.append(k, String(v))
  }
  for (const [k, v] of Object.entries(o)) por(k, v)
  return p
}
class Recusa extends Aviso {
  codigo: string
  campo: string
  constructor(msg: string, codigo: string, campo: string) { super(502, msg); this.codigo = codigo; this.campo = campo }
}
export async function api<T>(env: Env, metodo: 'GET' | 'POST' | 'DELETE', rota: string, dados: Record<string, Valor> = {}, chave?: string): Promise<T> {
  const f = formulario(dados)
  const q = metodo === 'GET' && f.size ? `?${f}` : ''
  const r = await fetch(`${env.STRIPE_API ?? API}${rota}${q}`, {
    method: metodo,
    headers: { authorization: `Bearer ${env.STRIPE_CHAVE}`, 'stripe-version': VERSAO, ...(metodo === 'POST' ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...(chave ? { 'idempotency-key': chave } : {}) },
    body: metodo === 'POST' ? f.toString() : undefined,
    signal: AbortSignal.timeout(15_000),
  })
  const j = (await r.json().catch(() => null)) as (T & { error?: { code?: string; param?: string; message?: string } }) | null
  if (r.ok && j) return j
  const e = j?.error ?? {}
  // no registro do servidor, sem dados do aluno
  const onde = rota.replace(/\/(sub|cs|cus|price|bpc|we|promo)_\w+/g, '/…')
  console.error('stripe', metodo, onde, r.status, e.code ?? '')
  // no Modo Teste, diz a quem está configurando o que foi recusado. Sem chave e sem e-mail.
  const limpo = (e.message ?? '').replace(/\S+@\S+/g, '(e-mail)').replace(/\b(?:[sr]k|whsec)_\S+/g, '(chave)').slice(0, 220)
  throw new Recusa('A Stripe não respondeu como esperado. Tente de novo em alguns minutos.' + (ehTeste(env) ? ` [Modo Teste: ${onde}, código ${r.status}${limpo ? `, ${limpo}` : ''}]` : ''), e.code ?? '', e.param ?? '')
}
/** Só mandamos o aluno para endereços da própria Stripe. */
const paginaDeles = (env: Env, url: string) => { try { const u = new URL(url); return env.STRIPE_API ? u.origin === new URL(env.STRIPE_API).origin : u.protocol === 'https:' && u.hostname.endsWith('.stripe.com') } catch { return false } }

/* ───────────── ofertas ───────────── */
interface Preco { id: string; lookup_key: string | null; unit_amount: number | null; currency: string; livemode: boolean; recurring: { interval: string; interval_count: number } | null }
export interface OfertaPronta extends Omit<Oferta, 'valor'> { centavos: number; preco: string }
let guardadas: { chave: string; em: number; l: OfertaPronta[] } | null = null
export const esquecerOfertas = () => { guardadas = null }
const busca = (o: { id: string }) => `fortaleza-${o.id}`

/** Preços que existem no painel. Os que faltam são criados. No Modo Teste, mudar o valor aqui troca o preço lá; no real, nunca. */
export async function ofertas(env: Env): Promise<OfertaPronta[]> {
  if (!modo(env)) return []
  if (guardadas && guardadas.chave === env.STRIPE_CHAVE && Date.now() - guardadas.em < 5 * 60_000) return guardadas.l
  const ler = async () => (await api<{ data: Preco[] }>(env, 'GET', '/prices', { active: true, lookup_keys: OFERTAS.map(busca), limit: 100 })).data
  let l = await ler()
  const serve = (o: Oferta) => l.some((p) => p.lookup_key === busca(o) && (!ehTeste(env) || p.unit_amount === o.valor))
  const faltam = OFERTAS.filter((o) => !serve(o))
  if (faltam.length) {
    const r = await Promise.allSettled(faltam.map((o) => api<Preco>(env, 'POST', '/prices', { lookup_key: busca(o), currency: 'brl', unit_amount: o.valor, recurring: { ...CICLO[o.ciclo] }, transfer_lookup_key: l.some((p) => p.lookup_key === busca(o)) || undefined, product_data: { name: `${ehTeste(env) ? 'TESTE ' : ''}${BRAND.name}: ${o.nome}` } })))
    // duas visitas ao mesmo tempo: a outra pode ter criado antes
    l = await ler()
    const ruim = r.find((x) => x.status === 'rejected')
    if (ruim && OFERTAS.some((o) => !serve(o))) throw ruim.reason
  }
  const prontas = OFERTAS.flatMap(({ valor: _, ...o }): OfertaPronta[] => {
    const p = l.find((x) => x.lookup_key === busca(o))
    return p?.unit_amount && p.currency === 'brl' && p.recurring?.interval === CICLO[o.ciclo].interval && p.recurring.interval_count === CICLO[o.ciclo].interval_count && p.livemode !== ehTeste(env) ? [{ ...o, centavos: p.unit_amount, preco: p.id }] : []
  })
  guardadas = { chave: env.STRIPE_CHAVE!, em: Date.now(), l: prontas }
  return prontas
}

/* ───────────── o que vale ───────────── */
export interface Remota {
  id: string; status: string; livemode: boolean; metadata: Record<string, string>
  cancel_at: number | null; cancel_at_period_end: boolean; ended_at: number | null; trial_end?: number | null
  items: { data: { current_period_start: number; current_period_end: number }[] }
}
/** Traduz a assinatura deles: até quando o plano vale e se vai renovar. */
export function vale(r: Remota, agora = Date.now()): { ate: number; renova: boolean } {
  const p = r.items.data[0]
  if (!p || !['active', 'trialing', 'past_due'].includes(r.status)) return { ate: r.ended_at ? r.ended_at * 1000 : agora, renova: false }
  const acaba = r.cancel_at ?? (r.cancel_at_period_end ? p.current_period_end : null)
  // renovação recusada: o ciclo novo já começou, mas não foi pago
  // e, se foi a primeira cobrança depois do teste grátis, nunca houve pagamento: sem folga
  if (r.status === 'past_due' && r.trial_end && p.current_period_start <= r.trial_end) return { ate: p.current_period_start * 1000, renova: true }
  if (r.status === 'past_due') return { ate: p.current_period_start * 1000 + FOLGA, renova: true }
  return acaba ? { ate: Math.min(acaba, p.current_period_end) * 1000, renova: false } : { ate: p.current_period_end * 1000 + FOLGA, renova: true }
}

/** Grava o que a Stripe diz agora. Quem manda é sempre a consulta, nunca o conteúdo do aviso. */
async function gravar(env: Env, pool: Pool, r: Remota): Promise<void> {
  // ainda não pagou a primeira vez
  if (r.status.startsWith('incomplete') || r.livemode === ehTeste(env)) return
  const id = r.metadata?.pedido ?? ''
  const ped = (await pool.query<{ user_id: string; oferta: string }>(`select user_id, oferta from pedido where id = $1 and teste = $2 and casa = 'stripe'`, [id, ehTeste(env)])).rows[0]
  const plano = OFERTAS.find((o) => o.id === ped?.oferta)?.plano
  if (!plano) return console.error('assinatura de pedido que não está aqui; se a conta foi excluída, confira no painel da Stripe', r.status)
  const { ate, renova } = vale(r)
  // encerrada não volta: consulta atrasada não ressuscita
  await pool.query(
    `insert into assinatura (id, pedido_id, user_id, teste, casa, plano, status, ate, renova) values ($1, $2, $3, $4, 'stripe', $5, $6, to_timestamp($7::double precision / 1000), $8)
     on conflict (id) do update set status = excluded.status, ate = excluded.ate, renova = excluded.renova, atualizada = now() where assinatura.status <> 'canceled'`,
    [r.id, id, ped.user_id, ehTeste(env), plano, r.status, ate, renova])
}
const buscar = (env: Env, id: string) => api<Remota>(env, 'GET', `/subscriptions/${encodeURIComponent(id)}`)

export interface Situacao { plano: 'gratis' | 'aluno' | 'pro'; ate?: number; renova?: boolean; /** a renovação foi recusada; vale até `ate` */ atraso?: boolean; oferta?: string; /** está nos dias grátis: a primeira cobrança é em `ate` */ gratuito?: boolean; /** plano dado por convite, sem cobrança */ convidado?: boolean }
export async function situacao(env: Env, pool: Pool, user: string): Promise<Situacao> {
  if (!modo(env)) return { plano: 'gratis' }
  // perto do prazo e sem notícia: o aviso pode ter se perdido
  const velha = (await pool.query<{ id: string }>(`select id from assinatura where user_id = $1 and teste = $2 and casa = 'stripe' and status <> 'canceled' and ate < now() + interval '6 days' and atualizada < now() - interval '1 hour' limit 1`, [user, ehTeste(env)])).rows[0]
  if (velha) {
    await pool.query('update assinatura set atualizada = now() where id = $1', [velha.id])
    await buscar(env, velha.id).then((r) => gravar(env, pool, r)).catch(() => {})
  }
  const a = (await pool.query<{ plano: 'aluno' | 'pro'; ate: Date; renova: boolean; status: string; oferta: string }>(
    `select a.plano, a.ate, a.renova, a.status, p.oferta from assinatura a join pedido p on p.id = a.pedido_id where a.user_id = $1 and a.teste = $2 and a.casa = 'stripe' and a.ate > now() order by a.plano = 'pro' desc, a.renova desc, a.ate desc limit 1`, [user, ehTeste(env)])).rows[0]
  if (!a) return { plano: 'gratis' }
  const atraso = a.status === 'past_due'
  return { plano: a.plano, ate: +a.ate - (a.renova && !atraso ? FOLGA : 0), renova: a.renova, atraso, oferta: a.oferta, ...(a.status === 'trialing' && { gratuito: true }) }
}

/** Voltou da página de pagamento: confere na hora, sem esperar o aviso. */
export async function conferirRecentes(env: Env, pool: Pool, user: string) {
  const { rows } = await pool.query<{ id: string; checkout_id: string }>(
    `select p.id, p.checkout_id from pedido p left join assinatura a on a.pedido_id = p.id where p.user_id = $1 and p.teste = $2 and p.casa = 'stripe' and a.id is null and p.checkout_id is not null and p.criado > now() - interval '2 days' and (p.conferido is null or p.conferido < now() - interval '4 seconds') order by p.criado desc limit 3`, [user, ehTeste(env)])
  for (const p of rows) {
    await pool.query('update pedido set conferido = now() where id = $1', [p.id])
    const c = await api<{ subscription: Remota | null }>(env, 'GET', `/checkout/sessions/${encodeURIComponent(p.checkout_id)}`, { expand: ['subscription'] })
    if (c.subscription) await gravar(env, pool, c.subscription)
  }
}

/* ───────────── assinar ───────────── */
/** Os dias grátis valem uma vez por conta, antes da primeira assinatura. */
export const nuncaAssinou = async (env: Env, pool: Pool, user: string) => !(await pool.query(`select 1 from assinatura where user_id = $1 and teste = $2 and casa = 'stripe' limit 1`, [user, ehTeste(env)])).rows.length
async function clienteDe(env: Env, pool: Pool, user: { id: string; email: string; name: string }): Promise<string> {
  const ja = (await pool.query<{ cliente_id: string }>('select cliente_id from cliente_stripe where user_id = $1 and teste = $2', [user.id, ehTeste(env)])).rows[0]?.cliente_id
  if (ja) return ja
  const { id } = await api<{ id: string }>(env, 'POST', '/customers', { email: user.email, name: user.name, preferred_locales: ['pt-BR'] })
  // dois cliques ao mesmo tempo: vale o que gravou primeiro
  return (await pool.query<{ cliente_id: string }>('insert into cliente_stripe (user_id, teste, cliente_id) values ($1, $2, $3) on conflict (user_id, teste) do update set cliente_id = cliente_stripe.cliente_id returning cliente_id', [user.id, ehTeste(env), id])).rows[0].cliente_id
}

export async function assinar(env: Env, pool: Pool, user: { id: string; email: string; name: string }, ofertaId: unknown, site: string, diasGratis = 0): Promise<{ url: string }> {
  const o = (await ofertas(env)).find((x) => x.id === ofertaId)
  if (!o) throw new Aviso(400, 'Esse plano não está disponível.')
  const teste = ehTeste(env)
  // pagou numa outra aba e o aviso ainda não chegou
  await conferirRecentes(env, pool, user.id).catch(() => {})
  const s = await situacao(env, pool, user.id)
  if (s.renova) throw new Aviso(409, 'Você já tem uma assinatura ativa. Para trocar de plano, cancele a atual primeiro.')
  if (s.oferta === o.id) throw new Aviso(409, 'Esse plano ainda está valendo. Para continuar com ele, clique em Retomar assinatura, em Conta.')
  // cobrança recusada que passou do prazo: a Stripe ainda tentaria o cartão, e seriam duas assinaturas
  for (const { id } of (await pool.query<{ id: string }>(`select id from assinatura where user_id = $1 and teste = $2 and casa = 'stripe' and status = 'past_due' and ate <= now()`, [user.id, teste])).rows) {
    const r = await buscar(env, id)
    await gravar(env, pool, r.status === 'canceled' ? r : await api<Remota>(env, 'DELETE', caminho(id)))
  }
  const dias = diasGratis && (await nuncaAssinou(env, pool, user.id)) ? diasGratis : 0
  const rec = (await pool.query<{ n: string; url: string | null }>(
    `select count(*) as n, (select url from pedido p2 left join assinatura a on a.pedido_id = p2.id where p2.user_id = $1 and p2.teste = $2 and p2.casa = 'stripe' and p2.oferta = $3 and p2.dias = $4 and p2.url is not null and a.id is null and p2.criado > now() - interval '1 hour' order by p2.criado desc limit 1) as url from pedido where user_id = $1 and criado > now() - interval '1 hour'`, [user.id, teste, o.id, dias])).rows[0]
  if (rec.url) return { url: rec.url }
  if (Number(rec.n) >= 8) throw new Aviso(429, 'Muitas tentativas seguidas. Espere uma hora e tente de novo.')
  const id = crypto.randomUUID()
  await pool.query(`insert into pedido (id, user_id, teste, oferta, casa, dias) values ($1, $2, $3, $4, 'stripe', $5)`, [id, user.id, teste, o.id, dias])
  const abrir = async () => api<{ id: string; url: string }>(env, 'POST', '/checkout/sessions', {
    mode: 'subscription', customer: await clienteDe(env, pool, user), client_reference_id: id, line_items: [{ price: o.preco, quantity: 1 }],
    allowed_payment_method_types: ['card'], locale: 'pt-BR', allow_promotion_codes: true,
    subscription_data: { metadata: { pedido: id }, ...(dias && { trial_period_days: dias }) },
    success_url: `${site}/#/conta/pagamento`, cancel_url: `${site}/#/planos`,
  })
  const c = await abrir().catch(async (e: unknown) => {
    // cliente apagado no painel, ou chave de outra conta da Stripe
    if (!(e instanceof Recusa) || e.codigo !== 'resource_missing' || e.campo !== 'customer') throw e
    await pool.query('delete from cliente_stripe where user_id = $1 and teste = $2', [user.id, teste])
    return abrir()
  })
  if (!paginaDeles(env, c.url)) throw new Aviso(502, 'A Stripe não devolveu a página de pagamento.')
  await pool.query('update pedido set checkout_id = $2, url = $3 where id = $1', [id, c.id, c.url])
  return { url: c.url }
}

/* ───────────── cuidar da assinatura ───────────── */
/** O que o aluno pode fazer na página da Stripe. Fica guardado na conta deles e é reaproveitado. */
let config: { chave: string; id: string } | null = null
async function configDoPortal(env: Env): Promise<string> {
  if (config?.chave === env.STRIPE_CHAVE) return config!.id
  const l = await api<{ data: { id: string; metadata: Record<string, string> | null }[] }>(env, 'GET', '/billing_portal/configurations', { active: true, limit: 100 })
  const id = l.data.find((x) => x.metadata?.site === 'fortaleza')?.id ?? (await api<{ id: string }>(env, 'POST', '/billing_portal/configurations', {
    metadata: { site: 'fortaleza' },
    features: { payment_method_update: { enabled: true }, invoice_history: { enabled: true }, subscription_cancel: { enabled: true, mode: 'at_period_end' } },
  }, 'fortaleza-portal-1')).id
  config = { chave: env.STRIPE_CHAVE!, id }
  return id
}
/** Página da Stripe em que o aluno troca o cartão e vê os recibos. O login daqui já vale lá. */
export async function portal(env: Env, pool: Pool, user: string, site: string): Promise<{ url: string }> {
  const r = modo(env) && (await pool.query<{ cliente_id: string }>(`select c.cliente_id from cliente_stripe c where c.user_id = $1 and c.teste = $2 and exists (select 1 from assinatura a where a.user_id = c.user_id and a.teste = c.teste and a.casa = 'stripe')`, [user, ehTeste(env)])).rows[0]
  if (!r) throw new Aviso(404, 'Não há assinatura nesta conta.')
  const p = await api<{ url: string }>(env, 'POST', '/billing_portal/sessions', { customer: r.cliente_id, configuration: await configDoPortal(env), locale: 'pt-BR', return_url: `${site}/#/conta` })
  if (!paginaDeles(env, p.url)) throw new Aviso(502, 'A Stripe não devolveu a página da assinatura.')
  return { url: p.url }
}

const minhas = async (env: Env, pool: Pool, user: string, filtro: 'renova' | 'not renova and ate > now()') => (modo(env) ? (await pool.query<{ id: string }>(`select id from assinatura where user_id = $1 and teste = $2 and casa = 'stripe' and status <> 'canceled' and ${filtro}`, [user, ehTeste(env)])).rows : [])
const caminho = (id: string) => `/subscriptions/${encodeURIComponent(id)}`

/** Cancela: não há cobrança nova, e o plano segue até o fim do que já foi pago. Com a renovação em atraso, acaba agora. */
export async function cancelar(env: Env, pool: Pool, user: string): Promise<{ ok: true }> {
  const l = await minhas(env, pool, user, 'renova')
  if (!l.length) throw new Aviso(404, 'Não há assinatura para cancelar.')
  for (const { id } of l) {
    const r = await buscar(env, id)
    // marcar para o fim do ciclo deixaria a Stripe tentando cobrar a parcela em atraso
    await gravar(env, pool, r.status === 'canceled' ? r : r.status === 'past_due' ? await api<Remota>(env, 'DELETE', caminho(id)) : await api<Remota>(env, 'POST', caminho(id), { cancel_at_period_end: true }))
  }
  return { ok: true }
}
/** Desistiu de cancelar antes do prazo: volta a renovar, sem pagar de novo agora. */
export async function retomar(env: Env, pool: Pool, user: string): Promise<{ ok: true }> {
  if ((await minhas(env, pool, user, 'renova')).length) throw new Aviso(409, 'Você já tem uma assinatura ativa.')
  const s = await situacao(env, pool, user)
  const l = (await pool.query<{ id: string }>(`select a.id from assinatura a join pedido p on p.id = a.pedido_id where a.user_id = $1 and a.teste = $2 and a.casa = 'stripe' and a.status in ('active', 'trialing') and not a.renova and a.ate > now() and p.oferta = $3 order by a.ate desc limit 1`, [user, ehTeste(env), s.oferta ?? ''])).rows[0]
  if (!l) throw new Aviso(404, 'Essa assinatura já acabou. Para voltar, assine de novo.')
  const r = await buscar(env, l.id)
  if (r.status === 'canceled') { await gravar(env, pool, r); throw new Aviso(409, 'Essa assinatura já acabou. Para voltar, assine de novo.') }
  await gravar(env, pool, r.cancel_at_period_end ? await api<Remota>(env, 'POST', caminho(l.id), { cancel_at_period_end: false }) : r.cancel_at ? await api<Remota>(env, 'POST', caminho(l.id), { cancel_at: '' }) : r)
  return { ok: true }
}

/** Antes de apagar a conta: encerra as cobranças. Se não der, a conta não é apagada, para ninguém seguir pagando sem conta. */
export async function encerrar(env: Env, pool: Pool, user: string) {
  // pagou agora há pouco e o aviso ainda não chegou
  if (modo(env)) await conferirRecentes(env, pool, user)
  const { rows } = await pool.query<{ id: string; teste: boolean }>(`select id, teste from assinatura where user_id = $1 and casa = 'stripe' and status <> 'canceled'`, [user])
  for (const a of rows) {
    if (a.teste && !ehTeste(env)) continue
    if (!modo(env) || a.teste !== ehTeste(env)) throw new Aviso(409, 'Há uma assinatura ativa que não consegui cancelar agora.')
    try {
      const r = await buscar(env, a.id)
      if (r.status !== 'canceled') await api(env, 'DELETE', caminho(a.id))
    } catch (e) {
      // assinatura de teste que ficou em outra conta de teste: não cobra ninguém
      if (!(a.teste && e instanceof Recusa && e.codigo === 'resource_missing')) throw e
    }
  }
}

/* ───────────── aviso ───────────── */
/** Confere a assinatura do aviso: o segredo, o corpo inteiro e a hora (até 5 minutos, para não valer repetido depois). */
export async function avisoConfere(corpo: ArrayBuffer, cab: string, segredo: string, agora = Date.now()): Promise<boolean> {
  const partes = cab.split(',').map((x) => x.trim().split('='))
  const t = partes.find(([k]) => k === 't')?.[1] ?? ''
  if (!/^\d+$/.test(t) || Math.abs(agora / 1000 - Number(t)) > 300) return false
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const ini = new TextEncoder().encode(`${t}.`)
  const tudo = new Uint8Array(ini.length + corpo.byteLength)
  tudo.set(ini)
  tudo.set(new Uint8Array(corpo), ini.length)
  const certo = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, tudo))].map((b) => b.toString(16).padStart(2, '0')).join('')
  for (const [nome, v] of partes.slice(0, 20)) if (nome === 'v1' && (await igual(v ?? '', certo))) return true
  return false
}
const SEGREDO = /^whsec_.{16,}/
const impressao = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24)
async function segredosDoAviso(env: Env, pool: Pool): Promise<string[]> {
  if (SEGREDO.test(env.STRIPE_AVISO ?? '')) return [env.STRIPE_AVISO!]
  return (await pool.query<{ segredo: string }>('select segredo from aviso_stripe where chave = $1', [await impressao(env.STRIPE_CHAVE!)])).rows.map((r) => r.segredo)
}
/** Sem STRIPE_AVISO no painel, o servidor cadastra o próprio aviso na Stripe antes da primeira assinatura. */
export async function cadastrarAviso(env: Env, pool: Pool, site: string): Promise<void> {
  if (!modo(env) || SEGREDO.test(env.STRIPE_AVISO ?? '') || !(site.startsWith('https:') || env.STRIPE_API)) return
  const url = `${site}/api/stripe/aviso`
  const chave = await impressao(env.STRIPE_CHAVE!)
  const tem = async (c: Pick<Pool, 'query'>) => (await c.query('select 1 from aviso_stripe where url = $1 and chave = $2', [url, chave])).rows.length > 0
  if (await tem(pool)) return
  await transacao(pool, async (c) => {
    await c.query('select pg_advisory_xact_lock(718282)')
    if (await tem(c as unknown as Pool)) return
    // um aviso nosso sem o segredo guardado não serve mais: sai para não mandar em dobro
    const l = await api<{ data: { id: string; url: string; metadata: Record<string, string> | null }[] }>(env, 'GET', '/webhook_endpoints', { limit: 100 })
    for (const v of l.data) if (v.url === url && v.metadata?.site === 'fortaleza') await api(env, 'DELETE', `/webhook_endpoints/${encodeURIComponent(v.id)}`)
    const n = await api<{ secret?: string }>(env, 'POST', '/webhook_endpoints', { url, enabled_events: ['checkout.session.completed', 'customer.subscription.updated', 'customer.subscription.deleted'], metadata: { site: 'fortaleza' } })
    if (!SEGREDO.test(n.secret ?? '')) throw new Aviso(502, 'A Stripe não devolveu o segredo do aviso.')
    await c.query('insert into aviso_stripe (url, chave, segredo) values ($1, $2, $3)', [url, chave, n.secret])
  })
}
/** O aviso só diz qual assinatura mudou; o que mudou, perguntamos. Se a consulta falhar, o erro sobe e eles mandam de novo. */
export async function receberAviso(env: Env, pool: Pool, req: Request, corpo: ArrayBuffer): Promise<number> {
  const segredos = modo(env) ? await segredosDoAviso(env, pool) : []
  if (!segredos.length) return 503
  const cab = req.headers.get('stripe-signature') ?? ''
  if (!(await Promise.all(segredos.map((s) => avisoConfere(corpo, cab, s)))).some(Boolean)) return 400
  let ev: { livemode?: unknown; data?: { object?: { id?: unknown } }; related_object?: { id?: unknown } }
  try { ev = JSON.parse(new TextDecoder().decode(corpo)) } catch { return 400 }
  if (ev?.livemode === ehTeste(env)) return 200
  // o painel oferece dois formatos de aviso; os dois trazem o id
  const id = ev?.data?.object?.id ?? ev?.related_object?.id
  if (typeof id !== 'string') return 200
  if (/^sub_\w+$/.test(id)) await gravar(env, pool, await buscar(env, id))
  if (/^cs_\w+$/.test(id)) {
    const c = await api<{ subscription: Remota | null }>(env, 'GET', `/checkout/sessions/${id}`, { expand: ['subscription'] })
    if (c.subscription) await gravar(env, pool, c.subscription)
  }
  return 200
}
