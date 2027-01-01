/** Gestão: dias grátis, cupons e convites com um ano de plano. Só a conta de ADMIN_EMAIL chega aqui. */
import type { Pool } from 'pg'
import { api, modo, nuncaAssinou, situacao, type Situacao } from './stripe.ts'
import { Aviso, type Env } from './env.ts'

export const DIAS_GRATIS = 3
const NIVEL = { gratis: 0, aluno: 1, pro: 2 }
const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('')

/* ───────────── quem administra ───────────── */
/** Na primeira visita, a conta com esse e-mail fica registrada. Se ela for excluída, outra com o mesmo e-mail não herda a gestão. */
export async function ehAdmin(env: Env, pool: Pool, user: { id: string; email: string }): Promise<boolean> {
  const e = env.ADMIN_EMAIL?.toLowerCase()
  if (!e || user.email.toLowerCase() !== e) return false
  const chave = `admin:${await sha(e)}`
  await pool.query('insert into ajuste (chave, valor) values ($1, $2) on conflict do nothing', [chave, user.id])
  return (await pool.query<{ valor: string }>('select valor from ajuste where chave = $1', [chave])).rows[0]?.valor === user.id
}

/* ───────────── dias grátis ───────────── */
const gratisLigado = async (pool: Pool) => (await pool.query<{ valor: string }>(`select valor from ajuste where chave = 'dias-gratis'`)).rows[0]?.valor === 'sim'
/** Os dias grátis que um aluno novo recebe. */
export const diasDaPromo = async (env: Env, pool: Pool) => (modo(env) && (await gratisLigado(pool)) ? DIAS_GRATIS : 0)
/** Quantos dias grátis esta pessoa tem agora. Sem conta, mostra o que vale para quem é novo. */
export const diasGratis = async (env: Env, pool: Pool, user?: string) => (modo(env) && (await gratisLigado(pool)) && (!user || (await nuncaAssinou(env, pool, user))) ? DIAS_GRATIS : 0)

/* ───────────── convites com um ano de plano ───────────── */
const CODIGO = /^[A-Za-z0-9_-]{32}$/
const ativa = async (pool: Pool, user: string) => (await pool.query<{ plano: 'aluno' | 'pro'; ate: Date }>(`select plano, ate from cortesia where user_id = $1 and not cancelada and ate > now() order by plano = 'pro' desc, ate desc limit 1`, [user])).rows[0]
/** O plano que vale: o maior entre a assinatura e o convite. */
export async function planoDe(env: Env, pool: Pool, user: string): Promise<Situacao> {
  const s = await situacao(env, pool, user)
  const c = await ativa(pool, user)
  return c && NIVEL[c.plano] > NIVEL[s.plano] ? { plano: c.plano, ate: +c.ate, renova: false, convidado: true } : s
}
/** Ninguém paga pelo que já ganhou. */
export async function barrarConvidado(pool: Pool, user: string, oferta: unknown) {
  const c = await ativa(pool, user)
  if (c && NIVEL[c.plano] >= (String(oferta).startsWith('pro') ? 2 : 1)) throw new Aviso(409, `Seu convite já inclui esse plano até ${c.ate.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`)
}
/** Convite ainda sem dono: também serve de código para criar a conta. */
export const conviteLivre = async (pool: Pool, codigo: string) => CODIGO.test(codigo) && !!(await pool.query('select 1 from cortesia where codigo = $1 and user_id is null and not cancelada', [await sha(codigo)])).rows.length
export async function usarConvite(env: Env, pool: Pool, user: string, codigo: unknown): Promise<{ plano: string; ate: number }> {
  const nao = new Aviso(404, 'Esse convite já foi usado ou não vale mais.')
  if (typeof codigo !== 'string' || !CODIGO.test(codigo)) throw nao
  if ((await situacao(env, pool, user)).renova) throw new Aviso(409, 'Você tem uma assinatura ativa. Cancele-a antes de usar o convite, para não pagar à toa.')
  const c = await ativa(pool, user)
  if (c) throw new Aviso(409, 'Sua conta já tem um plano de convite. Este pode ser passado a outra pessoa.')
  const r = (await pool.query<{ plano: string; ate: Date }>(`update cortesia set user_id = $1, ate = now() + interval '1 year' where codigo = $2 and user_id is null and not cancelada returning plano, ate`, [user, await sha(codigo)])).rows[0]
  if (!r) throw nao
  return { plano: r.plano, ate: +r.ate }
}

/* ───────────── painel ───────────── */
interface Promo { id: string; code: string; active: boolean; created: number; expires_at: number | null; max_redemptions: number | null; times_redeemed: number; metadata: Record<string, string> | null }
async function cupons(env: Env) {
  if (!modo(env)) return []
  const l = await api<{ data: Promo[] }>(env, 'GET', '/promotion_codes', { limit: 100 })
  return l.data.filter((p) => p.metadata?.site === 'fortaleza').map((p) => ({ id: p.id, codigo: p.code, desconto: Number(p.metadata!.desconto), ativo: p.active, ate: (p.expires_at ?? 0) * 1000, usos: p.times_redeemed, limite: p.max_redemptions }))
}
export async function painel(env: Env, pool: Pool) {
  const conv = await pool.query<{ id: string; para: string; plano: string; criado: Date; ate: Date | null; cancelada: boolean; email: string | null }>('select c.id, c.para, c.plano, c.criado, c.ate, c.cancelada, u.email from cortesia c left join "user" u on u.id = c.user_id order by c.criado desc limit 200')
  return {
    pagamento: modo(env), gratis: await gratisLigado(pool), dias: DIAS_GRATIS, cupons: await cupons(env),
    convites: conv.rows.map((c) => ({ ...c, criado: +c.criado, ate: c.ate && +c.ate })),
  }
}
const inteiro = (v: unknown, min: number, max: number, nome: string) => { if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Aviso(400, `${nome}: use um número de ${min} a ${max}.`); return v }

export async function gerir(env: Env, pool: Pool, p: Record<string, unknown>, site: string): Promise<Record<string, unknown>> {
  switch (p.acao) {
    case 'gratis':
      await pool.query(`insert into ajuste (chave, valor) values ('dias-gratis', $1) on conflict (chave) do update set valor = excluded.valor`, [p.ligado === true ? 'sim' : 'nao'])
      return { ok: true }
    case 'cupom': {
      if (!modo(env)) throw new Aviso(409, 'O pagamento está desligado.')
      const codigo = String(p.codigo ?? '').trim().toUpperCase()
      if (!/^[A-Z0-9]{4,20}$/.test(codigo)) throw new Aviso(400, 'O código usa de 4 a 20 letras e números, sem espaço nem acento.')
      const desconto = inteiro(p.desconto, 1, 100, 'Desconto')
      const dias = inteiro(p.dias, 1, 365, 'Validade')
      const limite = p.limite == null ? undefined : inteiro(p.limite, 1, 100_000, 'Limite de usos')
      if ((await api<{ data: Promo[] }>(env, 'GET', '/promotion_codes', { code: codigo, active: true, limit: 1 })).data.length) throw new Aviso(409, 'Já existe um cupom ativo com esse código.')
      const metadata = { site: 'fortaleza', desconto: String(desconto) }
      // um mês, e não "uma vez": a fatura zerada dos dias grátis gastaria o desconto antes da primeira cobrança
      const c = await api<{ id: string }>(env, 'POST', '/coupons', { percent_off: desconto, duration: 'repeating', duration_in_months: 1, name: `${codigo}: ${desconto}%`, metadata })
      await api(env, 'POST', '/promotion_codes', { promotion: { type: 'coupon', coupon: c.id }, code: codigo, expires_at: Math.floor(Date.now() / 1000) + dias * 86_400, max_redemptions: limite, metadata })
      return { ok: true }
    }
    case 'cupom-fim': {
      if (!(await cupons(env)).some((c) => c.id === p.id)) throw new Aviso(404, 'Cupom não encontrado.')
      await api(env, 'POST', `/promotion_codes/${encodeURIComponent(String(p.id))}`, { active: false })
      return { ok: true }
    }
    case 'convite': {
      const para = String(p.para ?? '').trim().slice(0, 80)
      if (!para) throw new Aviso(400, 'Escreva para quem é o convite.')
      if (p.plano !== 'aluno' && p.plano !== 'pro') throw new Aviso(400, 'Escolha o plano.')
      const codigo = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_')
      await pool.query('insert into cortesia (id, codigo, para, plano) values ($1, $2, $3, $4)', [crypto.randomUUID(), await sha(codigo), para, p.plano])
      // só aparece agora: no banco fica a impressão, não o código
      return { link: `${site}/#/conta/convite/${codigo}` }
    }
    case 'convite-fim': {
      const r = await pool.query('update cortesia set cancelada = true where id = $1 and not cancelada returning id', [String(p.id)])
      if (!r.rows.length) throw new Aviso(404, 'Convite não encontrado.')
      return { ok: true }
    }
  }
  throw new Aviso(400, 'Pedido inválido.')
}
