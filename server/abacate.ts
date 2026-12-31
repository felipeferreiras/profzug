/**
 * Abacate Pay (API v2). O aluno paga na página deles; aqui só guardamos qual plano vale e até quando.
 * O aviso (webhook) nunca é tomado como verdade: ele manda consultar a assinatura na API.
 */
import type { Pool } from 'pg'
import { Aviso, igual, type Env } from './env.ts'
import { OFERTAS, type Oferta } from './ofertas.ts'

const API = 'https://api.abacatepay.com/v2'
/** Chave pública do Abacate Pay, igual para todas as contas: confere que o aviso chegou inteiro. Quem prova a origem é o segredo. */
const PUBLICA = 't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9'
const DIA = 864e5
/** Folga depois do vencimento, para as novas tentativas de cobrança terminarem antes de cortar. */
const FOLGA = 7 * DIA

/** Modo do pagamento pela chave. Chave de produção sem PAGAMENTO_REAL fica desligada, para ninguém ser cobrado por engano. */
export function modo(env: Env): 'teste' | 'real' | null {
  const k = env.ABACATE_CHAVE ?? ''
  if (k.startsWith('abc_dev_')) return 'teste'
  return k.startsWith('abc_prod_') && env.PAGAMENTO_REAL === 'sim' ? 'real' : null
}
const ehTeste = (env: Env) => modo(env) === 'teste'

const PERMISSAO: Record<string, string> = {
  '/products/get': 'PRODUCT:READ', '/products/create': 'PRODUCT:CREATE', '/customers/create': 'CUSTOMER:CREATE', '/customer-portal/create': 'CUSTOMER:CREATE',
  '/subscriptions/create': 'SUBSCRIPTION:CREATE', '/subscriptions/get': 'SUBSCRIPTION:READ', '/subscriptions/cancel': 'SUBSCRIPTION:DELETE',
}
/** Só no Modo Teste: diz a quem está configurando o que o Abacate Pay recusou. Sem chave e sem e-mail. */
function motivo(rota: string, status: number, erro: string): string {
  const r = rota.split('?')[0]
  if (/insufficient permission/i.test(erro)) return ` [Modo Teste: falta na chave a permissão ${PERMISSAO[r] ?? r}]`
  const limpo = erro.replace(/\S+@\S+/g, '(e-mail)').replace(/abc_\w+/g, '(chave)').slice(0, 160)
  return ` [Modo Teste: ${r}, código ${status}${limpo ? `, ${limpo}` : ''}]`
}

async function api<T>(env: Env, rota: string, corpo?: unknown): Promise<T | null> {
  const r = await fetch(`${env.ABACATE_API ?? API}${rota}`, {
    method: corpo ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${env.ABACATE_CHAVE}`, ...(corpo ? { 'content-type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(15_000),
  })
  const j = (await r.json().catch(() => null)) as { data?: T; success?: boolean; error?: string | null } | null
  if (r.ok && j?.data && j.success !== false) return j.data
  if (r.status === 404 || /not found/i.test(j?.error ?? '')) return null
  // a mensagem deles vai para o registro do servidor, sem dados do aluno
  console.error('abacate', rota.split('?')[0], r.status, String(j?.error ?? '').slice(0, 120))
  throw new Aviso(502, 'O Abacate Pay não respondeu como esperado. Tente de novo em alguns minutos.' + (ehTeste(env) ? motivo(rota, r.status, String(j?.error ?? '')) : ''))
}

/* ───────────── ofertas ───────────── */
interface Produto { id: string; price: number; cycle: string | null; status: string; devMode: boolean }
export interface OfertaPronta extends Omit<Oferta, 'ficticio'> { centavos: number; produto: string }
let guardadas: { chave: string; em: number; l: OfertaPronta[] } | null = null
export const esquecerOfertas = () => { guardadas = null }

/** Ofertas que existem no painel. No Modo Teste, as que faltam são criadas com valor de mentira. */
export async function ofertas(env: Env): Promise<OfertaPronta[]> {
  if (!modo(env)) return []
  if (guardadas && guardadas.chave === env.ABACATE_CHAVE && Date.now() - guardadas.em < 5 * 60_000) return guardadas.l
  const l = await Promise.all(OFERTAS.map(async ({ ficticio, ...o }): Promise<OfertaPronta | null> => {
    const externalId = `fortaleza-${o.id}`
    let p = await api<Produto>(env, `/products/get?externalId=${externalId}`)
    if (!p && ehTeste(env)) p = await api<Produto>(env, '/products/create', { externalId, name: `TESTE ${o.nome}`, description: 'Valor fictício, só para testar.', price: ficticio, currency: 'BRL', cycle: o.ciclo })
    return p && p.status === 'ACTIVE' && p.cycle === o.ciclo && p.devMode === ehTeste(env) ? { ...o, centavos: p.price, produto: p.id } : null
  }))
  guardadas = { chave: env.ABACATE_CHAVE!, em: Date.now(), l: l.filter((x) => x !== null) }
  return guardadas.l
}

/* ───────────── assinatura ───────────── */
interface Remota { id: string; customerId?: string; checkoutId?: string | null; status: 'PENDING' | 'ACTIVE' | 'CANCELLED'; createdAt: string; devMode: boolean; currentPeriodEnd?: string | null; trialEndsAt?: string | null; cancelPolicy?: string | null }

/** Fim do ciclo pago. Se a API não disser, conta os ciclos a partir da contratação. */
export function fimDoCiclo(r: Pick<Remota, 'currentPeriodEnd' | 'trialEndsAt' | 'createdAt'>, ciclo: Oferta['ciclo'], agora = Date.now()): number {
  const dito = Date.parse(r.currentPeriodEnd ?? r.trialEndsAt ?? '')
  if (!Number.isNaN(dito)) return dito
  const ini = new Date(r.createdAt)
  for (let i = 1; i < 1200; i++) {
    const d = new Date(ini)
    const mes = ini.getUTCMonth() + (ciclo === 'ANNUALLY' ? 12 * i : i)
    d.setUTCDate(1)
    d.setUTCMonth(mes)
    // contratou no dia 31: nos meses curtos vence no último dia
    d.setUTCDate(Math.min(ini.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()))
    if (+d > agora) return +d
  }
  return agora
}

/** Consulta a assinatura de um pedido e grava o que vale. `corte` diz se um cancelamento vale já; `devolvido`, que o dinheiro voltou. */
export async function conferir(env: Env, pool: Pool, pedidoId: string, corte?: 'NOW' | 'NEXT_CYCLE' | null, devolvido = false): Promise<void> {
  const ped = (await pool.query<{ user_id: string; oferta: string; teste: boolean }>('update pedido set conferido = now() where id = $1 returning user_id, oferta, teste', [pedidoId])).rows[0]
  const of = OFERTAS.find((o) => o.id === ped?.oferta)
  if (!ped || !of || ped.teste !== ehTeste(env)) return
  const r = await api<Remota>(env, `/subscriptions/get?externalId=${encodeURIComponent(pedidoId)}`)
  if (!r || r.status === 'PENDING' || r.devMode !== ped.teste) return
  const fim = fimDoCiclo(r, of.ciclo)
  const viva = r.status === 'ACTIVE'
  const ate = viva ? fim + FOLGA : devolvido || (corte ?? r.cancelPolicy) === 'NOW' ? Date.now() : fim
  // uma assinatura cancelada não volta: aviso atrasado pode encurtar o prazo, nunca esticar.
  // cancelada pelo site (fica): para eles vale na hora, mas o aluno mantém o que já pagou, salvo reembolso
  await pool.query(
    `insert into assinatura (id, pedido_id, user_id, teste, plano, status, ate, renova) values ($1, $2, $3, $4, $5, $6, to_timestamp($7::double precision / 1000), $8)
     on conflict (id) do update set atualizada = now(),
       ate = case when assinatura.fica is not null and excluded.status = 'CANCELLED' and not $9 then least(assinatura.ate, assinatura.fica) when assinatura.status = 'CANCELLED' then least(assinatura.ate, excluded.ate) else excluded.ate end,
       status = case when assinatura.status = 'CANCELLED' then assinatura.status else excluded.status end,
       renova = assinatura.status <> 'CANCELLED' and excluded.renova`,
    [r.id, pedidoId, ped.user_id, ped.teste, of.plano, r.status, ate, viva, devolvido])
}

export interface Situacao { plano: 'gratis' | 'aluno' | 'pro'; ate?: number; renova?: boolean; oferta?: string }
export async function situacao(env: Env, pool: Pool, user: string): Promise<Situacao> {
  if (!modo(env)) return { plano: 'gratis' }
  // passou do prazo e ainda consta ativa: o aviso da renovação pode ter se perdido
  const velha = (await pool.query<{ pedido_id: string }>(`select pedido_id from assinatura where user_id = $1 and teste = $2 and status = 'ACTIVE' and ate < now() + interval '6 days' and atualizada < now() - interval '1 hour' limit 1`, [user, ehTeste(env)])).rows[0]
  if (velha) {
    await pool.query('update assinatura set atualizada = now() where pedido_id = $1', [velha.pedido_id])
    await conferir(env, pool, velha.pedido_id).catch(() => {})
  }
  const a = (await pool.query<{ plano: 'aluno' | 'pro'; ate: Date; renova: boolean; oferta: string }>(
    `select a.plano, a.ate, a.renova, p.oferta from assinatura a join pedido p on p.id = a.pedido_id where a.user_id = $1 and a.teste = $2 and a.ate > now() order by a.plano = 'pro' desc, a.renova desc, a.ate desc limit 1`, [user, ehTeste(env)])).rows[0]
  return a ? { plano: a.plano, ate: +a.ate - (a.renova ? FOLGA : 0), renova: a.renova, oferta: a.oferta } : { plano: 'gratis' }
}

/** Voltou da página de pagamento: confere na hora, sem esperar o aviso. */
export async function conferirRecentes(env: Env, pool: Pool, user: string) {
  const { rows } = await pool.query<{ id: string }>(
    `select p.id from pedido p left join assinatura a on a.pedido_id = p.id where p.user_id = $1 and p.teste = $2 and a.id is null and p.checkout_id is not null and p.criado > now() - interval '2 days' and (p.conferido is null or p.conferido < now() - interval '4 seconds') order by p.criado desc limit 2`, [user, ehTeste(env)])
  for (const r of rows) await conferir(env, pool, r.id)
}

export async function assinar(env: Env, pool: Pool, user: { id: string; email: string; name: string }, ofertaId: unknown, site: string): Promise<{ url: string }> {
  const o = (await ofertas(env)).find((x) => x.id === ofertaId)
  if (!o) throw new Aviso(400, 'Esse plano não está disponível.')
  const teste = ehTeste(env)
  const s = await situacao(env, pool, user.id)
  if (s.renova) throw new Aviso(409, 'Você já tem uma assinatura ativa. Para trocar de plano, cancele a atual primeiro.')
  const rec = (await pool.query<{ n: string; url: string | null }>(
    `select count(*) as n, (select url from pedido p2 left join assinatura a on a.pedido_id = p2.id where p2.user_id = $1 and p2.teste = $2 and p2.oferta = $3 and p2.url is not null and a.id is null and p2.criado > now() - interval '1 hour' order by p2.criado desc limit 1) as url from pedido where user_id = $1 and criado > now() - interval '1 hour'`, [user.id, teste, o.id])).rows[0]
  if (rec.url) return { url: rec.url }
  if (Number(rec.n) >= 8) throw new Aviso(429, 'Muitas tentativas seguidas. Espere uma hora e tente de novo.')
  let cli: string | undefined = (await pool.query<{ cliente_id: string }>('select cliente_id from cliente where user_id = $1 and teste = $2', [user.id, teste])).rows[0]?.cliente_id
  if (!cli) {
    cli = (await api<{ id: string }>(env, '/customers/create', { email: user.email, name: user.name }))?.id
    if (!cli) throw new Aviso(502, 'O Abacate Pay não respondeu como esperado. Tente de novo em alguns minutos.')
    await pool.query('insert into cliente (user_id, teste, cliente_id) values ($1, $2, $3) on conflict (user_id, teste) do nothing', [user.id, teste, cli])
  }
  const id = crypto.randomUUID()
  await pool.query('insert into pedido (id, user_id, teste, oferta) values ($1, $2, $3, $4)', [id, user.id, teste, o.id])
  const c = await api<{ id: string; url: string }>(env, '/subscriptions/create', {
    items: [{ id: o.produto, quantity: 1 }], customerId: cli, externalId: id, methods: env.ABACATE_PIX === 'sim' ? ['CARD', 'PIX'] : ['CARD'],
    returnUrl: `${site}/#/planos`, completionUrl: `${site}/#/conta/pagamento`, retryPolicy: { maxRetry: 3, retryEvery: 2 },
  })
  if (!c?.url || !paginaDeles(env, c.url)) throw new Aviso(502, 'O Abacate Pay não devolveu a página de pagamento.')
  await pool.query('update pedido set checkout_id = $2, url = $3 where id = $1', [id, c.id, c.url])
  return { url: c.url }
}
/** Só mandamos o aluno para endereços do próprio Abacate Pay. */
const paginaDeles = (env: Env, url: string) => { try { const u = new URL(url); return env.ABACATE_API ? u.origin === new URL(env.ABACATE_API).origin : u.protocol === 'https:' && (u.hostname === 'abacatepay.com' || u.hostname.endsWith('.abacatepay.com')) } catch { return false } }

/** Página do Abacate Pay em que o aluno troca o cartão, cancela e vê os pagamentos. */
export async function portal(env: Env, pool: Pool, user: string): Promise<{ url: string }> {
  const r = (await pool.query<{ id: string; checkout_id: string; cliente_id: string }>(
    `select a.id, p.checkout_id, c.cliente_id from assinatura a join pedido p on p.id = a.pedido_id join cliente c on c.user_id = a.user_id and c.teste = a.teste where a.user_id = $1 and a.teste = $2 order by a.renova desc, a.ate desc limit 1`, [user, ehTeste(env)])).rows[0]
  if (!r || !modo(env)) throw new Aviso(404, 'Não há assinatura nesta conta.')
  // quem digita outro e-mail ou CPF na página de pagamento vira outro cliente lá: vale o que consta na assinatura
  const s = await api<Remota>(env, `/subscriptions/get?id=${encodeURIComponent(r.id)}`)
  const p = await api<{ url: string }>(env, '/customer-portal/create', { customerId: s?.customerId ?? r.cliente_id, checkoutId: s?.checkoutId ?? r.checkout_id })
  if (!p?.url || !paginaDeles(env, p.url)) throw new Aviso(502, 'O Abacate Pay não devolveu a página da assinatura.')
  return { url: p.url }
}

/** Cancela pelo site: não há cobrança nova, e o plano segue até o fim do que já foi pago. */
export async function cancelar(env: Env, pool: Pool, user: string): Promise<{ ok: true }> {
  const { rows } = modo(env) ? await pool.query<{ id: string; oferta: string }>(`select a.id, p.oferta from assinatura a join pedido p on p.id = a.pedido_id where a.user_id = $1 and a.teste = $2 and a.renova`, [user, ehTeste(env)]) : { rows: [] }
  if (!rows.length) throw new Aviso(404, 'Não há assinatura para cancelar.')
  for (const a of rows) {
    const ver = () => api<Remota>(env, `/subscriptions/get?id=${encodeURIComponent(a.id)}`)
    const r = await ver()
    const ciclo = OFERTAS.find((o) => o.id === a.oferta)?.ciclo
    if (!r || !ciclo) throw new Aviso(502, 'O Abacate Pay não encontrou a assinatura. Nada foi cancelado.')
    // guarda o prazo antes: o aviso deles pode chegar antes da resposta
    await pool.query('update assinatura set fica = to_timestamp($2::double precision / 1000) where id = $1', [a.id, fimDoCiclo(r, ciclo)])
    if (r.status !== 'CANCELLED') {
      const feito = await api<Remota>(env, '/subscriptions/cancel', { id: a.id }).catch(async (e: unknown) => {
        // a resposta pode ter se perdido depois de cancelar: pergunta antes de dizer que falhou
        const s = await ver().catch(() => undefined)
        if (s?.status === 'CANCELLED') return s
        if (s) await pool.query('update assinatura set fica = null where id = $1 and renova', [a.id])
        throw e
      })
      if (feito?.status !== 'CANCELLED') throw new Aviso(502, 'O Abacate Pay ainda não confirmou o cancelamento. Atualize a página em alguns minutos para conferir.')
    }
    await pool.query(`update assinatura set status = 'CANCELLED', renova = false, ate = least(ate, fica), atualizada = now() where id = $1`, [a.id])
  }
  return { ok: true }
}

/** Antes de apagar a conta: encerra as cobranças. Se não der, a conta não é apagada, para ninguém seguir pagando sem conta. */
export async function encerrar(env: Env, pool: Pool, user: string) {
  // pagou agora há pouco e o aviso ainda não chegou
  if (modo(env)) await conferirRecentes(env, pool, user)
  const { rows } = await pool.query<{ id: string; pedido_id: string; teste: boolean }>('select id, pedido_id, teste from assinatura where user_id = $1 and renova', [user])
  for (const a of rows) {
    if (a.teste && !ehTeste(env)) continue
    if (!modo(env) || a.teste !== ehTeste(env)) throw new Aviso(409, 'Há uma assinatura ativa que não consegui cancelar agora.')
    const r = await api<Remota>(env, '/subscriptions/cancel', { id: a.id })
    if (r && r.status !== 'CANCELLED') throw new Aviso(502, 'O Abacate Pay ainda não confirmou o cancelamento. Tente de novo em alguns minutos.')
  }
}

/* ───────────── aviso ───────────── */
async function assinaturaConfere(corpo: ArrayBuffer, dita: string): Promise<boolean> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(PUBLICA), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const s = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, corpo))))
  return igual(s, dita)
}
export async function receberAviso(env: Env, pool: Pool, req: Request, corpo: ArrayBuffer): Promise<number> {
  const segredo = env.ABACATE_AVISO ?? ''
  if (segredo.length < 32 || !modo(env)) return 503
  const veio = req.headers.get('x-webhook-secret') ?? new URL(req.url).searchParams.get('webhookSecret') ?? ''
  if (!(await igual(veio, segredo)) || !(await assinaturaConfere(corpo, req.headers.get('x-webhook-signature') ?? ''))) return 401
  let ev: { id?: unknown; event?: unknown; devMode?: unknown; data?: { subscription?: { cancelPolicy?: unknown }; checkout?: { id?: unknown } } }
  try { ev = JSON.parse(new TextDecoder().decode(corpo)) } catch { return 400 }
  if (typeof ev?.id !== 'string' || typeof ev.event !== 'string') return 400
  if (ev.devMode !== ehTeste(env)) return 200
  if ((await pool.query('select 1 from aviso where id = $1', [ev.id])).rows.length) return 200
  const bill = ev.data?.checkout?.id
  if (typeof bill === 'string' && /^(subscription|checkout)\./.test(ev.event)) {
    const ped = (await pool.query<{ id: string }>('select id from pedido where checkout_id = $1', [bill])).rows[0]
    const pol = ev.data?.subscription?.cancelPolicy
    // se a consulta falhar, o erro sobe, eles recebem 5xx e mandam de novo
    if (!ped) console.error('aviso de pedido que não está aqui; se a conta foi excluída, confira no painel do Abacate Pay', ev.event)
    else await conferir(env, pool, ped.id, ev.event === 'subscription.cancelled' && (pol === 'NOW' || pol === 'NEXT_CYCLE') ? pol : null, ev.event === 'checkout.refunded')
  }
  // só depois de dar certo
  await pool.query('insert into aviso (id, evento) values ($1, $2) on conflict do nothing', [ev.id.slice(0, 200), ev.event.slice(0, 80)])
  return 200
}
