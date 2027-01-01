import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { Pool } from 'pg'
import { encerrar, esquecerOfertas, formulario, modo, vale, type Remota } from '../server/stripe.ts'
import type { Env } from '../server/env.ts'
import { responder } from '../server/app.ts'
import { stripeFalsa } from './stripe-falsa.ts'
import { bancoFalso, cliente } from './servidor-contas.ts'

const SENHA = 'uma senha comprida'
const SEGREDO = 'whsec_' + 'a'.repeat(32)
const env: Env = { DATABASE_URL: 'x', BETTER_AUTH_SECRET: 'k3J9x2Lq8Vb5Nw7Rt4Yp6Zs1Dc0Fg2Hm', CONVITE: 'convite-teste', STRIPE_CHAVE: 'sk_test_falsa', STRIPE_AVISO: SEGREDO, STRIPE_API: 'http://127.0.0.1:4391' }
let pool: Pool
let st: Awaited<ReturnType<typeof stripeFalsa>>
let ponte: import('node:http').Server
before(async () => {
  pool = await bancoFalso()
  st = await stripeFalsa(4391, { url: 'http://127.0.0.1:4392/api/stripe/aviso', segredo: SEGREDO })
  const { createServer } = await import('node:http')
  ponte = createServer((q, r) => { void (async () => { const p: Buffer[] = []; for await (const x of q) p.push(x as Buffer); const res = await responder(new Request(`http://127.0.0.1:4392${q.url}`, { method: q.method, headers: q.headers as Record<string, string>, body: Buffer.concat(p) }), env, () => ({ pool, depois: () => {} })); r.writeHead(res.status).end(await res.text()) })() })
  await new Promise<void>((ok) => ponte.listen(4392, '127.0.0.1', ok))
})
after(async () => { await st.fechar(); ponte.closeAllConnections(); ponte.close() })

let ips = 10
const criar = async (email: string, e: Env = env) => {
  const c = cliente(e, pool, undefined, `10.1.0.${++ips}`)
  const r = await c.pedir('auth/sign-up/email', { email, password: SENHA, name: 'Ana' }, { 'x-convite': 'convite-teste' })
  assert.equal(r.status, 200, JSON.stringify(r.d))
  return { ...c, id: r.d.user.id as string }
}

test('sem chaves, nada liga e a tela recebe só "inativo"', async () => {
  const c = cliente({}, pool)
  assert.deepEqual((await c.pedir('conta')).d, { ativo: false })
  for (const r of ['progresso', 'ofertas', 'auth/get-session']) assert.equal((await c.pedir(r)).status, 404)
  assert.equal((await cliente({ ...env, BETTER_AUTH_SECRET: 'curto' }, pool).pedir('conta')).d.ativo, false)
})

test('cadastro: fechado por padrão, com convite certo entra, e aberto exige e-mail', async () => {
  const dados = { email: 'x@exemplo.com', password: SENHA, name: 'X' }
  const fechado = cliente({ ...env, CONVITE: undefined }, pool, undefined, '10.2.0.1')
  assert.equal((await fechado.pedir('auth/sign-up/email', dados)).d.code, 'CADASTRO_FECHADO')
  assert.equal((await cliente({ ...env, CONVITE: undefined, CADASTRO: 'aberto' }, pool, undefined, '10.2.0.2').pedir('auth/sign-up/email', dados)).d.code, 'CADASTRO_FECHADO')
  const c = cliente(env, pool, undefined, '10.2.0.3')
  assert.equal((await c.pedir('auth/sign-up/email', dados, { 'x-convite': 'errado' })).d.code, 'CONVITE_ERRADO')
  assert.equal((await c.pedir('auth/sign-up/email', { ...dados, password: 'curta' }, { 'x-convite': 'convite-teste' })).status, 400)
  const st: number[] = []
  for (let i = 0; i < 10; i++) st.push((await c.pedir('auth/sign-up/email', dados, { 'x-convite': `chute-${i}` })).status)
  assert.ok(st.includes(429), 'adivinhar o convite esbarra no limite')
})

test('entrar, sair, senha errada e a senha nunca em texto no banco', async () => {
  const a = await criar('ana@exemplo.com')
  const conta = (await a.pedir('conta')).d
  assert.equal(conta.user.email, 'ana@exemplo.com')
  assert.equal(conta.assinatura.plano, 'gratis')
  assert.ok(!JSON.stringify((await pool.query('select * from account')).rows).includes(SENHA))
  await a.pedir('auth/sign-out', {})
  assert.equal((await a.pedir('conta')).d.user, null)
  assert.equal((await a.pedir('auth/sign-in/email', { email: 'ana@exemplo.com', password: 'outra senha qualquer' })).status, 401)
  assert.equal((await a.pedir('auth/sign-in/email', { email: 'ana@exemplo.com', password: SENHA })).status, 200)
  assert.equal((await a.pedir('conta')).d.user.nome, 'Ana')
})

test('rotas de login que o site não usa e pedidos de outro site são recusados', async () => {
  const c = await criar('rotas@exemplo.com')
  for (const r of ['auth/list-sessions', 'auth/get-session', 'auth/ok']) assert.equal((await c.pedir(r)).status, 404)
  assert.equal((await c.pedir('auth/update-user', { name: 'z' })).status, 404)
  assert.equal((await c.pedir('progresso', { base: 0, itens: {} }, { origin: 'https://outro.com' })).status, 403)
  assert.equal((await c.pedir('auth/sign-out', {}, { origin: 'https://outro.com' })).status, 403)
  const falso = cliente(env, pool); falso.jar.set('fx.session_token', 'inventado.xxx')
  assert.equal((await falso.pedir('progresso')).status, 401)
})

test('progresso: vai e volta, conflito dá 409, e um aluno nunca vê o do outro', async () => {
  const a = await criar('p1@exemplo.com')
  const b = await criar('p2@exemplo.com')
  assert.deepEqual((await a.pedir('progresso', { base: 0, itens: { xp: 10, name: 'nulo\0aqui', 'p:lichess:abc': { key: 'lichess:abc' } } })).d, { rev: 1 })
  assert.equal((await a.pedir('progresso', { base: 0, itens: { xp: 99 } })).status, 409)
  assert.equal((await a.pedir('progresso', { base: 1, itens: { xp: 20 } })).d.rev, 2)
  assert.deepEqual((await a.pedir('progresso?desde=1')).d, { rev: 2, mais: false, itens: { xp: 20 } })
  assert.equal((await a.pedir('progresso?desde=0')).d.itens.name, 'nuloaqui')
  assert.deepEqual((await b.pedir('progresso')).d, { rev: 0, mais: false, itens: {} })
  for (const ruim of [{ base: 0 }, { base: 'x', itens: {} }, { base: 2, itens: { 'a b': 1 } }, { base: 2, itens: { xp: null } }, { base: 2, itens: [] }, 'não é json']) assert.equal((await a.pedir('progresso', ruim)).status, 400)
  assert.equal((await a.pedir('progresso?desde=1;drop')).status, 400)
  assert.equal((await a.pedir('progresso', { base: 2, itens: { xp: 'x'.repeat(6_100_000) } })).status, 413)
})

test('progresso grande chega em páginas, sem perder nem repetir', async () => {
  const a = await criar('grande@exemplo.com')
  for (let i = 0; i < 4; i++) assert.equal((await a.pedir('progresso', { base: i, itens: { [`p:g${i}`]: 'y'.repeat(1_800_000), [`p:h${i}`]: i } })).status, 200)
  const vistos: string[] = []
  let desde = 0, voltas = 0
  for (;;) { const { d } = await a.pedir(`progresso?desde=${desde}`); vistos.push(...Object.keys(d.itens)); desde = d.rev; voltas++; if (!d.mais) break; assert.ok(voltas < 9) }
  assert.ok(voltas > 1)
  assert.equal(vistos.length, 8)
  assert.equal(new Set(vistos).size, 8)
})

test('só a chave de teste vale; a de produção precisa de liberação explícita', () => {
  assert.equal(modo({ STRIPE_CHAVE: 'sk_test_1' }), 'teste')
  assert.equal(modo({ STRIPE_CHAVE: 'rk_test_1' }), 'teste')
  assert.equal(modo({ STRIPE_CHAVE: 'sk_live_1' }), null)
  assert.equal(modo({ STRIPE_CHAVE: 'sk_live_1', PAGAMENTO_REAL: 'sim' }), 'real')
  assert.equal(modo({ STRIPE_CHAVE: 'pk_test_1' }), null, 'a chave publicável não serve')
  assert.equal(modo({}), null)
})

test('chave colada com espaço ou quebra de linha funciona igual; preços de teste nascem uma vez só', async () => {
  const c = cliente({ ...env, STRIPE_CHAVE: ' sk_test_falsa\n', CONVITE: 'convite-teste ' }, pool, undefined, '10.4.0.1')
  const { d } = await c.pedir('conta')
  assert.equal(d.pagamento, 'teste')
  assert.equal(d.cadastro, 'convite')
  const l = await Promise.all([c.pedir('ofertas'), c.pedir('ofertas')])
  for (const x of l) assert.equal(x.d.ofertas.length, 6)
  assert.equal(st.precos.length, 6)
})

test('o formulário e o prazo seguem o formato da Stripe', () => {
  assert.equal(decodeURIComponent(formulario({ a: [{ b: 1 }], c: { d: true }, e: undefined, f: '' }).toString()), 'a[0][b]=1&c[d]=true&f=')
  const DIA = 864e5
  const s = (x: Partial<Remota>): Remota => ({ id: 'sub_1', status: 'active', livemode: false, metadata: {}, cancel_at: null, cancel_at_period_end: false, ended_at: null, items: { data: [{ current_period_start: 1000, current_period_end: 2000 }] }, ...x })
  assert.deepEqual(vale(s({})), { ate: 2_000_000 + 7 * DIA, renova: true })
  assert.deepEqual(vale(s({ cancel_at_period_end: true })), { ate: 2_000_000, renova: false })
  assert.deepEqual(vale(s({ cancel_at: 1500 })), { ate: 1_500_000, renova: false })
  assert.deepEqual(vale(s({ status: 'past_due' })), { ate: 1_000_000 + 7 * DIA, renova: true }, 'recusado: conta da virada, não do ciclo que não foi pago')
  assert.deepEqual(vale(s({ status: 'past_due', trial_end: 1000 })), { ate: 1_000_000, renova: true }, 'nunca pagou: sem dias de folga')
  assert.deepEqual(vale(s({ status: 'canceled', ended_at: 1200 })), { ate: 1_200_000, renova: false })
  assert.deepEqual(vale(s({ status: 'unpaid' }), 5), { ate: 5, renova: false })
})

const assina = async (c: Awaited<ReturnType<typeof criar>>, oferta = 'aluno-mensal') => {
  const { url } = (await c.pedir('assinar', { oferta })).d
  const cs = st.sessoes.get(url.split('/pay/')[1])!
  assert.ok([0, 200].includes(await st.pagar(cs.id)))
  return st.subs.get(cs.subscription)!
}
const plano = async (c: Awaited<ReturnType<typeof criar>>) => (await c.pedir('conta')).d.assinatura

test('no Modo Teste, a recusa da Stripe aparece com o motivo, sem chave nem e-mail', async () => {
  const c = await criar('recusa@exemplo.com')
  st.st.recusa = { rota: '/checkout/sessions', status: 400, error: { message: 'Bad recusa@exemplo.com sk_test_falsa: set a business name' } }
  const a = await c.pedir('assinar', { oferta: 'aluno-mensal' })
  st.st.recusa = null
  assert.equal(a.status, 502)
  assert.match(a.d.erro, /checkout\/sessions, código 400.*business name/)
  assert.doesNotMatch(a.d.erro, /recusa@|sk_test/)
  assert.equal((await c.pedir('assinar', { oferta: 'aluno-mensal' })).status, 200)
})

test('cliente que sumiu da Stripe (outra conta de teste) é criado de novo', async () => {
  const c = await criar('sumiu@exemplo.com')
  await pool.query('insert into cliente_stripe (user_id, teste, cliente_id) values ($1, true, $2)', [c.id, 'cus_de_outra_conta'])
  assert.equal((await c.pedir('assinar', { oferta: 'aluno-mensal' })).status, 200)
  assert.notEqual((await pool.query('select cliente_id from cliente_stripe where user_id = $1', [c.id])).rows[0].cliente_id, 'cus_de_outra_conta')
})

test('assinar em teste: só o pagamento conferido libera, e aviso falso não entra', async () => {
  esquecerOfertas()
  const c = await criar('paga@exemplo.com')
  const of = (await c.pedir('ofertas')).d
  assert.equal(of.teste, true)
  assert.ok(!('preco' in of.ofertas[0]))
  assert.equal((await c.pedir('assinar', { oferta: 'inventada' })).status, 400)
  const { url } = (await c.pedir('assinar', { oferta: 'aluno-mensal' })).d
  assert.equal((await c.pedir('assinar', { oferta: 'aluno-mensal' })).d.url, url, 'clicar de novo volta para a mesma página')
  const cs = st.sessoes.get(url.split('/pay/')[1])!
  assert.equal(st.clientes.get(cs.customer)!.email, 'paga@exemplo.com', 'o e-mail vai preenchido')
  const ev = 'checkout.session.completed'
  assert.equal(await st.mandar(ev, cs, { segredo: 'whsec_' + 'b'.repeat(32) }), 400)
  assert.equal(await st.mandar(ev, cs, { estragar: true }), 400)
  assert.equal(await st.mandar(ev, cs, { t: Math.floor(Date.now() / 1000) - 600 }), 400, 'aviso velho não vale')
  assert.equal(await st.mandar(ev, cs), 200)
  assert.equal((await plano(c)).plano, 'gratis', 'sem pagamento do outro lado, o aviso não libera')
  assert.equal(await st.pagar(cs.id), 200)
  const s = await plano(c)
  assert.equal(s.plano, 'aluno')
  assert.equal(s.renova, true)
  assert.ok(Math.abs(s.ate - Date.now() - 30 * 864e5) < 60_000, 'mostra o fim do ciclo, sem a folga')
  assert.equal((await c.pedir('assinar', { oferta: 'pro-mensal' })).status, 409)
  assert.match((await c.pedir('portal', {})).d.url, /portal/)
  await c.pedir('portal', {})
  assert.equal(st.configs.length, 1)
  const outro = await criar('outro@exemplo.com')
  for (const r of ['portal', 'cancelar', 'retomar']) assert.equal((await outro.pedir(r, {})).status, 404, r)
  for (const r of ['portal', 'cancelar', 'retomar', 'assinar']) assert.equal((await cliente(env, pool).pedir(r, {})).status, 401, r)
})

test('cancelar e retomar: para a cobrança, mantém o que foi pago e não cobra duas vezes', async () => {
  const c = await criar('cancela@exemplo.com')
  const s = await assina(c)
  const antes = await plano(c)
  st.st.recusa = { rota: `/subscriptions/${s.id}`, status: 500, error: {} }
  assert.equal((await c.pedir('cancelar', {})).status, 502)
  st.st.recusa = null
  assert.equal((await plano(c)).renova, true, 'falhou: continua como estava')
  assert.equal((await c.pedir('cancelar', {})).status, 200)
  assert.equal(s.cancel_at_period_end, true)
  assert.equal(s.status, 'active')
  let p = await plano(c)
  assert.deepEqual([p.plano, p.renova, p.ate], ['aluno', false, antes.ate])
  assert.equal((await c.pedir('assinar', { oferta: 'aluno-mensal' })).status, 409, 'o mesmo plano se retoma, não se paga de novo')
  assert.equal((await c.pedir('retomar', {})).status, 200)
  p = await plano(c)
  assert.deepEqual([p.renova, p.ate, s.cancel_at], [true, antes.ate, null])
  // cancelou no portal, que pode marcar só a data; os dois formatos de aviso valem
  s.cancel_at = s.items.data[0].current_period_end
  assert.equal(await st.mandar('v1.customer.subscription.updated', s, { fino: true }), 200)
  assert.equal((await plano(c)).renova, false)
  assert.equal((await c.pedir('retomar', {})).status, 200)
  assert.equal(s.cancel_at, null)
  // encerrada pelo painel: vale na hora e não volta
  Object.assign(s, { status: 'canceled', ended_at: Math.floor(Date.now() / 1000) - 1 })
  assert.equal(await st.mudou(s), 200)
  assert.equal((await plano(c)).plano, 'gratis')
  s.status = 'active'
  await st.mudou(s)
  assert.equal((await plano(c)).plano, 'gratis')
})

test('renovação recusada: avisa, mantém por uns dias, e cancelar encerra na hora', async () => {
  const c = await criar('atraso@exemplo.com')
  const s = await assina(c)
  const t = Math.floor(Date.now() / 1000)
  s.status = 'past_due'
  s.items.data[0] = { current_period_start: t, current_period_end: t + 30 * 86_400 }
  st.st.fora = true
  assert.equal(await st.mudou(s), 502, 'Stripe fora: responde erro para eles mandarem de novo')
  st.st.fora = false
  assert.equal(await st.mudou(s), 200)
  const p = await plano(c)
  assert.deepEqual([p.plano, p.atraso, p.renova], ['aluno', true, true])
  assert.ok(Math.abs(p.ate - Date.now() - 7 * 864e5) < 60_000)
  assert.equal((await c.pedir('cancelar', {})).status, 200)
  assert.equal(s.status, 'canceled')
  assert.equal((await plano(c)).plano, 'gratis')
})

test('aviso perdido: a volta do pagamento confere na hora, e teste não vale como real', async () => {
  const c = await criar('perdido@exemplo.com')
  st.st.avisar = false
  const s = await assina(c, 'pro-anual')
  st.st.avisar = true
  assert.equal((await plano(c)).plano, 'gratis')
  assert.equal((await c.pedir('conta?pagamento=1')).d.assinatura.plano, 'pro')
  assert.equal((await cliente({ ...env, STRIPE_CHAVE: undefined }, pool).pedir('conta')).d.pagamento, null)
  // aviso de produção num servidor de teste não mexe em nada
  s.status = 'canceled'
  assert.equal(await st.mandar('customer.subscription.updated', s, { livemode: true }), 200)
  assert.equal((await plano(c)).plano, 'pro')
})

test('o que veio do Abacate Pay fica guardado, mas não vale nem atrapalha', async () => {
  const c = await criar('antigo@exemplo.com')
  await pool.query(`insert into pedido (id, user_id, teste, oferta, checkout_id, url) values ('ped_velho', $1, true, 'pro-mensal', 'bill_1', 'https://app.abacatepay.com/pay/bill_1')`, [c.id])
  await pool.query(`insert into assinatura (id, pedido_id, user_id, teste, plano, status, ate, renova) values ('subs_1', 'ped_velho', $1, true, 'pro', 'ACTIVE', now() + interval '9 days', true)`, [c.id])
  assert.equal((await plano(c)).plano, 'gratis')
  assert.doesNotMatch((await c.pedir('assinar', { oferta: 'pro-mensal' })).d.url, /abacate/)
  assert.equal((await c.pedir('auth/delete-user', { password: SENHA })).status, 200)
})

test('apagar a conta cancela a cobrança antes e leva tudo; se não der para cancelar, não apaga', async () => {
  const c = await criar('apaga@exemplo.com')
  await c.pedir('progresso', { base: 0, itens: { xp: 5 } })
  const s = await assina(c, 'aluno-anual')
  st.st.fora = true
  const nao = await c.pedir('auth/delete-user', { password: SENHA })
  assert.equal(nao.status, 409)
  assert.equal(nao.d.code, 'ASSINATURA_ATIVA')
  await assert.rejects(encerrar(env, pool, c.id))
  st.st.fora = false
  assert.equal((await c.pedir('auth/delete-user', { password: 'senha errada aqui' })).status, 400)
  assert.equal((await c.pedir('auth/delete-user', { password: SENHA })).status, 200)
  assert.equal(s.status, 'canceled')
  for (const t of ['progresso', 'progresso_rev', 'pedido', 'assinatura', 'cliente_stripe']) assert.equal((await pool.query(`select 1 from ${t} where user_id = $1`, [c.id])).rows.length, 0, t)
  assert.equal((await pool.query('select 1 from "user" where id = $1', [c.id])).rows.length, 0)
})

test('pagou e excluiu antes de o aviso chegar: a assinatura é cancelada mesmo assim', async () => {
  const c = await criar('corrida@exemplo.com')
  st.st.avisar = false
  const s = await assina(c)
  st.st.avisar = true
  assert.equal((await c.pedir('auth/delete-user', { password: SENHA })).status, 200)
  assert.equal(s.status, 'canceled')
})

test('com e-mail: só entra depois de confirmar, e a troca de senha derruba as sessões', async () => {
  const cx: { to: string; text: string }[] = []
  const e: Env = { ...env, CADASTRO: 'aberto', EMAIL_DE: 'oi@exemplo.com', EMAIL: { send: async (m) => void cx.push(m) } }
  const c = cliente(e, pool, undefined, '10.3.0.1')
  assert.equal((await c.pedir('conta')).d.cadastro, 'aberto')
  assert.equal((await c.pedir('auth/sign-up/email', { email: 'mail@exemplo.com', password: SENHA, name: 'M' })).status, 200)
  assert.equal((await c.pedir('conta')).d.user, null)
  assert.equal((await c.pedir('auth/sign-in/email', { email: 'mail@exemplo.com', password: SENHA })).status, 403)
  const link = /(http\S+)/.exec(cx[0].text)![1]
  const v = await c.pedir(link.split('/api/')[1])
  assert.ok(v.status === 302 || v.status === 200, String(v.status))
  assert.equal((await c.pedir('conta')).d.user.email, 'mail@exemplo.com')
  cx.length = 0
  await c.pedir('auth/request-password-reset', { email: 'mail@exemplo.com' })
  await c.pedir('auth/request-password-reset', { email: 'ninguem@exemplo.com' })
  assert.equal(cx.length, 1)
  const token = /#\/conta\/senha\/(\S+)/.exec(cx[0].text)![1]
  assert.equal((await c.pedir('auth/reset-password', { token, newPassword: 'outra senha comprida' })).status, 200)
  assert.equal((await c.pedir('conta')).d.user, null)
  assert.equal((await c.pedir('auth/reset-password', { token, newPassword: 'mais uma comprida' })).status, 400)
})

test('sem segredo no painel, o servidor cadastra o aviso sozinho, uma vez, e só aceita o que ele assina', async () => {
  const e: Env = { ...env, STRIPE_AVISO: undefined }
  const c = await criar('sozinho@exemplo.com', e)
  await pool.query('delete from aviso_stripe')
  await Promise.all([c.pedir('assinar', { oferta: 'aluno-mensal' }), c.pedir('assinar', { oferta: 'aluno-mensal' })])
  await c.pedir('assinar', { oferta: 'aluno-mensal' })
  assert.equal(st.avisos.length, 1)
  assert.match(st.avisos[0].url, /\/api\/stripe\/aviso$/)
  const { createHmac } = await import('node:crypto')
  const mandar = async (segredo: string) => {
    const corpo = JSON.stringify({ livemode: false, data: { object: { id: 'outro' } } }), t = Math.floor(Date.now() / 1000)
    return (await responder(new Request(st.avisos[0].url, { method: 'POST', body: corpo, headers: { 'stripe-signature': `t=${t},v1=${createHmac('sha256', segredo).update(`${t}.${corpo}`).digest('hex')}` } }), e, () => ({ pool, depois: () => {} }))).status
  }
  assert.equal(await mandar(st.avisos[0].secret), 200)
  assert.equal(await mandar('whsec_' + 'b'.repeat(32)), 400)
  // o banco perdeu o segredo: troca o aviso antigo em vez de mandar em dobro
  const antigo = st.avisos[0].id
  await pool.query('delete from aviso_stripe')
  await c.pedir('assinar', { oferta: 'aluno-mensal' })
  assert.equal(st.avisos.length, 1)
  assert.notEqual(st.avisos[0].id, antigo)
})
test('a Stripe recusou o aviso: a página de pagamento abre do mesmo jeito', async () => {
  const e: Env = { ...env, STRIPE_AVISO: undefined }
  const c = await criar('recusado@exemplo.com', e)
  await pool.query('delete from aviso_stripe')
  st.st.recusa = { rota: '/webhook_endpoints', status: 403, error: { message: 'sem permissão' } }
  const r = await c.pedir('assinar', { oferta: 'aluno-mensal' })
  st.st.recusa = null
  assert.match(r.d.url, /\/pay\//)
})

/* ───── gestão ───── */
const gestor = async (email: string) => { const e: Env = { ...env, ADMIN_EMAIL: email.toUpperCase() }; return { e, c: await criar(email, e) } }

test('preços: três ciclos por plano, e mudar o valor no Modo Teste troca o preço lá', async () => {
  esquecerOfertas()
  const velho = st.precos.find((p) => p.lookup_key === 'fortaleza-aluno-mensal')!
  velho.unit_amount = 100
  const l = (await cliente(env, pool).pedir('ofertas')).d.ofertas as { id: string; centavos: number; ciclo: string }[]
  assert.deepEqual(l.map((o) => [o.id, o.centavos]), [['aluno-mensal', 1990], ['aluno-trimestral', 4990], ['aluno-anual', 17900], ['pro-mensal', 3990], ['pro-trimestral', 9990], ['pro-anual', 35900]])
  assert.equal(velho.lookup_key, null)
  const tri = st.precos.find((p) => p.lookup_key === 'fortaleza-pro-trimestral')!
  assert.deepEqual(tri.recurring, { interval: 'month', interval_count: 3 })
  const c = await criar('tri@exemplo.com')
  await assina(c, 'pro-trimestral')
  assert.equal((await plano(c)).plano, 'pro')
})

test('a gestão só responde à conta certa, e a conta excluída não passa o lugar adiante', async () => {
  const { e, c } = await gestor('chefe@exemplo.com')
  const outro = await criar('curioso@exemplo.com', e)
  assert.equal((await outro.pedir('gestao')).status, 404)
  assert.equal((await outro.pedir('gestao', { acao: 'gratis', ligado: true })).status, 404)
  assert.equal((await outro.pedir('conta')).d.admin, false)
  assert.equal((await cliente(e, pool).pedir('gestao')).status, 401)
  assert.equal((await c.pedir('conta')).d.admin, true)
  assert.equal((await c.pedir('gestao')).status, 200)
  assert.equal((await c.pedir('gestao', { acao: 'inventada' })).status, 400)
  assert.equal((await c.pedir('gestao', { acao: 'gratis', ligado: true }, { origin: 'https://outro.com' })).status, 403)
  assert.equal((await c.pedir('auth/delete-user', { password: SENHA })).status, 200)
  const novo = await criar('chefe@exemplo.com', e)
  assert.equal((await novo.pedir('gestao')).status, 404)
})

test('dias grátis: desligados por padrão, uma vez por conta, e a cobrança recusada não deixa folga', async () => {
  const { c: g } = await gestor('gratis@exemplo.com')
  const a = await criar('prova@exemplo.com')
  assert.equal((await a.pedir('ofertas')).d.gratis, 0)
  const antes = (await a.pedir('assinar', { oferta: 'pro-anual' })).d.url
  assert.equal(st.sessoes.get(antes.split('/pay/')[1])!.subscription_data.trial_period_days, undefined)
  await g.pedir('gestao', { acao: 'gratis', ligado: true })
  try {
    assert.equal((await cliente(env, pool).pedir('ofertas')).d.gratis, 3)
    const { url } = (await a.pedir('assinar', { oferta: 'pro-anual' })).d
    assert.notEqual(url, antes, 'a página aberta antes, sem os dias, não é reaproveitada')
    const cs = st.sessoes.get(url.split('/pay/')[1])!
    assert.equal(cs.subscription_data.trial_period_days, '3')
    assert.equal(cs.allow_promotion_codes, 'true')
    await st.pagar(cs.id)
    let p = await plano(a)
    assert.deepEqual([p.plano, p.gratuito, p.renova], ['pro', true, true])
    assert.ok(Math.abs(p.ate - Date.now() - 3 * 864e5) < 60_000)
    // cancelou nos dias grátis: fica até o fim deles e não paga
    await a.pedir('cancelar', {})
    p = await plano(a)
    assert.deepEqual([p.plano, p.renova], ['pro', false])
    await a.pedir('retomar', {})
    // a primeira cobrança foi recusada
    const s = st.subs.get(cs.subscription)!
    const t = Math.floor(Date.now() / 1000)
    Object.assign(s, { status: 'past_due', trial_end: t, items: { data: [{ current_period_start: t, current_period_end: t + 365 * 86_400 }] } })
    await st.mudou(s)
    assert.equal((await plano(a)).plano, 'gratis')
    // tenta de novo: a antiga é encerrada antes, e não há dias grátis outra vez
    const v = (await a.pedir('ofertas')).d
    assert.deepEqual([v.gratis, v.promo], [0, 3], 'quem já assinou não ganha de novo, mas a oferta segue no ar')
    const de2 = (await a.pedir('assinar', { oferta: 'aluno-mensal' })).d.url
    assert.equal(s.status, 'canceled')
    assert.equal(st.sessoes.get(de2.split('/pay/')[1])!.subscription_data.trial_period_days, undefined)
  } finally { await g.pedir('gestao', { acao: 'gratis', ligado: false }) }
  assert.equal((await cliente(env, pool).pedir('ofertas')).d.gratis, 0)
})

test('cupom: nasce com prazo, vale na primeira cobrança mesmo com dias grátis, e dá para encerrar', async () => {
  const { c } = await gestor('cupom@exemplo.com')
  for (const ruim of [{ codigo: 'com espaço', desconto: 10, dias: 30 }, { codigo: 'VALE10', desconto: 0, dias: 30 }, { codigo: 'VALE10', desconto: 101, dias: 30 }, { codigo: 'VALE10', desconto: 10, dias: 0 }, { codigo: 'VALE10', desconto: '10', dias: 30 }]) assert.equal((await c.pedir('gestao', { acao: 'cupom', ...ruim })).status, 400)
  assert.equal((await c.pedir('gestao', { acao: 'cupom', codigo: 'vale30', desconto: 30, dias: 30, limite: 5 })).status, 200)
  assert.equal((await c.pedir('gestao', { acao: 'cupom', codigo: 'VALE30', desconto: 50, dias: 30 })).status, 409)
  const k = st.cupons.at(-1)!
  assert.deepEqual([k.percent_off, k.duration, k.duration_in_months], ['30', 'repeating', '1'])
  const l = (await c.pedir('gestao')).d.cupons
  assert.equal(l.length, 1)
  assert.deepEqual([l[0].codigo, l[0].desconto, l[0].limite, l[0].ativo], ['VALE30', 30, 5, true])
  assert.ok(Math.abs(l[0].ate - Date.now() - 30 * 864e5) < 60_000)
  assert.equal((await c.pedir('gestao', { acao: 'cupom-fim', id: 'promo_outro' })).status, 404)
  assert.equal((await c.pedir('gestao', { acao: 'cupom-fim', id: l[0].id })).status, 200)
  assert.equal((await c.pedir('gestao')).d.cupons[0].ativo, false)
})

test('convite: um ano de plano, uma pessoa por link, sem cobrança, e dá para encerrar', async () => {
  const { c } = await gestor('convida@exemplo.com')
  const novo = async (plano_: string) => ((await c.pedir('gestao', { acao: 'convite', para: 'Aluno X', plano: plano_ })).d.link as string).split('/convite/')[1]
  const codigo = await novo('pro')
  assert.ok(!JSON.stringify((await pool.query('select * from cortesia')).rows).includes(codigo), 'o banco não guarda o código')
  // cria a conta com o próprio convite, mesmo com o cadastro fechado
  const f = cliente({ ...env, CONVITE: undefined }, pool, undefined, '10.5.0.1')
  const dados = { email: 'ganhou@exemplo.com', password: SENHA, name: 'G' }
  assert.equal((await f.pedir('auth/sign-up/email', dados, { 'x-convite': 'x'.repeat(32) })).status, 403)
  assert.equal((await f.pedir('auth/sign-up/email', dados, { 'x-convite': codigo })).status, 200)
  assert.equal((await f.pedir('conta')).d.assinatura.plano, 'gratis', 'criar a conta não ativa sozinho')
  assert.equal((await f.pedir('convite', { codigo })).status, 200)
  const p = (await f.pedir('conta')).d.assinatura
  assert.deepEqual([p.plano, p.convidado, p.renova], ['pro', true, false])
  assert.ok(Math.abs(p.ate - Date.now() - 365 * 864e5) < 2 * 864e5)
  assert.equal((await f.pedir('conta')).d.pagamento, 'teste')
  assert.equal((await f.pedir('assinar', { oferta: 'aluno-mensal' })).status, 409)
  // o mesmo link não serve a mais ninguém
  const b = await criar('segundo@exemplo.com')
  assert.equal((await b.pedir('convite', { codigo })).status, 404)
  assert.equal((await cliente(env, pool, undefined, '10.5.0.2').pedir('auth/sign-up/email', { ...dados, email: 'z@exemplo.com' }, { 'x-convite': codigo })).status, 403)
  // dois ao mesmo tempo: só um leva
  const disputa = await novo('aluno')
  const d = await criar('terceiro@exemplo.com')
  const r = await Promise.all([b.pedir('convite', { codigo: disputa }), d.pedir('convite', { codigo: disputa })])
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 404])
  // quem ganhou Aluno ainda pode assinar o Pro
  const dono = r[0].status === 200 ? b : d
  assert.equal((await dono.pedir('assinar', { oferta: 'aluno-anual' })).status, 409)
  assert.equal((await dono.pedir('assinar', { oferta: 'pro-mensal' })).status, 200)
  // quem paga precisa cancelar antes, para não pagar à toa
  const paga = await criar('pagante@exemplo.com')
  await assina(paga)
  assert.equal((await paga.pedir('convite', { codigo: await novo('pro') })).status, 409)
  // encerrar corta na hora
  const lista = (await c.pedir('gestao')).d.convites as { id: string; email: string | null }[]
  assert.equal((await c.pedir('gestao', { acao: 'convite-fim', id: lista.find((x) => x.email === 'ganhou@exemplo.com')!.id })).status, 200)
  assert.equal((await f.pedir('conta')).d.assinatura.plano, 'gratis')
})
