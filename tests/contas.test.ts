import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { Pool } from 'pg'
import { conferir, encerrar, esquecerOfertas, fimDoCiclo, modo } from '../server/abacate.ts'
import type { Env } from '../server/env.ts'
import { responder } from '../server/app.ts'
import { abacateFalso } from './abacate-falso.ts'
import { bancoFalso, cliente } from './servidor-contas.ts'

const SENHA = 'uma senha comprida'
const SEGREDO = 'a'.repeat(40)
const env: Env = { DATABASE_URL: 'x', BETTER_AUTH_SECRET: 'k3J9x2Lq8Vb5Nw7Rt4Yp6Zs1Dc0Fg2Hm', CONVITE: 'convite-teste', ABACATE_CHAVE: 'abc_dev_falsa', ABACATE_AVISO: SEGREDO, ABACATE_API: 'http://127.0.0.1:4391' }
let pool: Pool
let ab: Awaited<ReturnType<typeof abacateFalso>>
let ponte: import('node:http').Server
before(async () => {
  pool = await bancoFalso()
  ab = await abacateFalso(4391, { url: 'http://127.0.0.1:4392/api/abacate/aviso', segredo: SEGREDO })
  const { createServer } = await import('node:http')
  ponte = createServer((q, r) => { void (async () => { const p: Buffer[] = []; for await (const x of q) p.push(x as Buffer); const res = await responder(new Request(`http://127.0.0.1:4392${q.url}`, { method: q.method, headers: q.headers as Record<string, string>, body: Buffer.concat(p) }), env, () => ({ pool, depois: () => {} })); r.writeHead(res.status).end(await res.text()) })() })
  await new Promise<void>((ok) => ponte.listen(4392, '127.0.0.1', ok))
})
after(async () => { await ab.fechar(); ponte.closeAllConnections(); ponte.close() })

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
  assert.equal(modo({ ABACATE_CHAVE: 'abc_dev_1' }), 'teste')
  assert.equal(modo({ ABACATE_CHAVE: 'abc_prod_1' }), null)
  assert.equal(modo({ ABACATE_CHAVE: 'abc_prod_1', PAGAMENTO_REAL: 'sim' }), 'real')
  assert.equal(modo({}), null)
})

test('chave colada com espaço ou quebra de linha funciona igual', async () => {
  const c = cliente({ ...env, ABACATE_CHAVE: ' abc_dev_falsa\n', CONVITE: 'convite-teste ' }, pool, undefined, '10.4.0.1')
  const { d } = await c.pedir('conta')
  assert.equal(d.pagamento, 'teste')
  assert.equal(d.cadastro, 'convite')
  assert.equal((await c.pedir('ofertas')).d.ofertas.length, 4)
})

test('fim do ciclo: usa o da API e, sem ele, conta os meses certos', () => {
  const t = (s: string) => Date.parse(s)
  assert.equal(fimDoCiclo({ createdAt: '2026-01-01T00:00:00Z', currentPeriodEnd: '2026-05-05T00:00:00Z' }, 'MONTHLY'), t('2026-05-05T00:00:00Z'))
  assert.equal(fimDoCiclo({ createdAt: '2026-01-31T10:00:00Z' }, 'MONTHLY', t('2026-02-10T00:00:00Z')), t('2026-02-28T10:00:00Z'))
  assert.equal(fimDoCiclo({ createdAt: '2026-01-31T10:00:00Z' }, 'MONTHLY', t('2026-03-01T00:00:00Z')), t('2026-03-31T10:00:00Z'))
  assert.equal(fimDoCiclo({ createdAt: '2026-01-31T10:00:00Z' }, 'ANNUALLY', t('2026-03-01T00:00:00Z')), t('2027-01-31T10:00:00Z'))
})

test('no Modo Teste, a recusa do Abacate Pay aparece com o motivo, sem chave nem e-mail', async () => {
  const c = await criar('recusa@exemplo.com')
  ab.st.recusa = { rota: '/customers/create', status: 401, erro: 'Insufficient permissions' }
  const a = await c.pedir('assinar', { oferta: 'aluno-mensal' })
  assert.equal(a.status, 502)
  assert.match(a.d.erro, /falta na chave a permissão CUSTOMER:CREATE/)
  ab.st.recusa = { rota: '/subscriptions/create', status: 400, erro: 'Bad customer recusa@exemplo.com abc_dev_falsa' }
  const b = await c.pedir('assinar', { oferta: 'aluno-mensal' })
  ab.st.recusa = null
  assert.match(b.d.erro, /subscriptions\/create, código 400/)
  assert.doesNotMatch(b.d.erro, /recusa@|abc_dev/)
  assert.equal((await c.pedir('assinar', { oferta: 'aluno-mensal' })).status, 200)
})

test('quem paga com outro e-mail ou CPF ainda abre a página de cancelamento', async () => {
  const c = await criar('outro@exemplo.com')
  const bill = (await c.pedir('assinar', { oferta: 'aluno-mensal' })).d.url.split('/pay/')[1]
  await ab.pagar(bill, 'cust_de_outro_cpf')
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'aluno')
  const p = await c.pedir('portal', { abrir: true })
  assert.equal(p.status, 200)
  assert.match(p.d.url, new RegExp(`/portal/${bill}$`))
})

test('assinar em teste: aviso libera o plano, repetido não muda nada, e cancelar respeita o prazo', async () => {
  esquecerOfertas()
  const c = await criar('paga@exemplo.com')
  const of = (await c.pedir('ofertas')).d
  assert.equal(of.teste, true)
  assert.equal(of.ofertas.length, 4)
  assert.ok(!('produto' in of.ofertas[0]))
  assert.equal((await c.pedir('assinar', { oferta: 'inventada' })).status, 400)
  const { url } = (await c.pedir('assinar', { oferta: 'aluno-mensal' })).d
  assert.equal((await c.pedir('assinar', { oferta: 'aluno-mensal' })).d.url, url, 'clicar de novo volta para a mesma página')
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'gratis', 'abrir a página não libera nada')
  const bill = url.split('/pay/')[1]
  const ck = ab.checkouts.get(bill)!
  // avisos falsos ou estragados
  assert.equal(await ab.mandar('subscription.completed', ck, { segredo: 'b'.repeat(40) }), 401)
  assert.equal(await ab.mandar('subscription.completed', ck, { estragar: true }), 401)
  // aviso verdadeiro na forma, mas sem pagamento do outro lado: a API é quem manda
  assert.equal(await ab.mandar('subscription.completed', ck), 200)
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'gratis')
  assert.equal(await ab.pagar(bill), 200)
  const s = (await c.pedir('conta')).d.assinatura
  assert.equal(s.plano, 'aluno')
  assert.equal(s.renova, true)
  assert.ok(Math.abs(s.ate - Date.now() - 30 * 864e5) < 60_000, 'mostra o fim do ciclo, sem a folga')
  assert.equal((await c.pedir('assinar', { oferta: 'pro-mensal' })).status, 409)
  assert.match((await c.pedir('portal', {})).d.url, /portal/)
  // API fora: responde erro para eles mandarem de novo, e o reenvio funciona
  const sub = ab.subs.get(ck.sub!)!
  sub.status = 'CANCELLED'
  ab.st.fora = true
  assert.equal(await ab.mandar('subscription.cancelled', ck, { id: 'log_c', policy: 'NEXT_CYCLE' }), 502)
  ab.st.fora = false
  assert.equal(await ab.mandar('subscription.cancelled', ck, { id: 'log_c', policy: 'NEXT_CYCLE' }), 200)
  const s2 = (await c.pedir('conta')).d.assinatura
  assert.equal(s2.plano, 'aluno', 'cancelou, mas o mês pago continua')
  assert.equal(s2.renova, false)
  // renovação atrasada não ressuscita; reembolso corta na hora
  sub.status = 'ACTIVE'
  await ab.mandar('subscription.renewed', ck)
  assert.equal((await c.pedir('conta')).d.assinatura.renova, false)
  sub.status = 'CANCELLED'
  await ab.mandar('subscription.cancelled', ck, { policy: 'NOW' })
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'gratis')
  await ab.mandar('checkout.refunded', ck)
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'gratis', 'aviso atrasado não devolve o prazo')
})

test('cancelar pelo site: para a cobrança, mantém o que foi pago, e só reembolso corta antes', async () => {
  const c = await criar('cancela@exemplo.com')
  assert.equal((await c.pedir('cancelar', {})).status, 404)
  assert.equal((await cliente(env, pool).pedir('cancelar', {})).status, 401)
  const assina = async () => { const b = (await c.pedir('assinar', { oferta: 'aluno-mensal' })).d.url.split('/pay/')[1]; await ab.pagar(b); return ab.checkouts.get(b)! }
  const ck = await assina()
  const antes = (await c.pedir('conta')).d.assinatura
  // recusou: continua ativa, e um cancelamento posterior pelo painel deles vale na hora
  ab.st.recusa = { rota: '/subscriptions/cancel', status: 500, erro: 'x' }
  assert.equal((await c.pedir('cancelar', {})).status, 502)
  ab.st.recusa = null
  assert.equal((await c.pedir('conta')).d.assinatura.renova, true)
  assert.equal((await pool.query('select fica from assinatura where id = $1', [ck.sub])).rows[0].fica, null)
  // o aviso com "vale já" chega antes da resposta, e a resposta ainda se perde
  ab.st.perder = true
  assert.equal((await c.pedir('cancelar', {})).status, 200)
  ab.st.perder = false
  assert.equal(ab.subs.get(ck.sub!)!.status, 'CANCELLED')
  const s = (await c.pedir('conta')).d.assinatura
  assert.equal(s.plano, 'aluno')
  assert.equal(s.renova, false)
  assert.equal(s.ate, antes.ate)
  await ab.mandar('subscription.cancelled', ck, { policy: 'NOW' })
  assert.equal((await c.pedir('conta')).d.assinatura.ate, antes.ate, 'aviso repetido não encurta')
  assert.equal((await c.pedir('cancelar', {})).status, 404)
  await ab.mandar('checkout.refunded', ck)
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'gratis')
  // assinou de novo e o dono cancelou pelo painel: vale na hora
  const ck2 = await assina()
  Object.assign(ab.subs.get(ck2.sub!)!, { status: 'CANCELLED', cancelPolicy: 'NOW' })
  await ab.mandar('subscription.cancelled', ck2, { policy: 'NOW' })
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'gratis')
})

test('aviso perdido: a volta do pagamento confere na hora', async () => {
  const c = await criar('perdido@exemplo.com')
  const bill = (await c.pedir('assinar', { oferta: 'pro-anual' })).d.url.split('/pay/')[1]
  ab.st.avisar = false
  await ab.pagar(bill)
  ab.st.avisar = true
  assert.equal((await c.pedir('conta')).d.assinatura.plano, 'gratis')
  assert.equal((await c.pedir('conta?pagamento=1')).d.assinatura.plano, 'pro')
  // assinatura de teste não vale quando o pagamento real for ligado
  assert.equal((await cliente({ ...env, ABACATE_CHAVE: undefined }, pool).pedir('conta')).d.pagamento, null)
  const ped = (await pool.query('select id from pedido where checkout_id = $1', [bill])).rows[0].id
  await conferir({ ...env, ABACATE_CHAVE: 'abc_prod_x', PAGAMENTO_REAL: 'sim' }, pool, ped)
  assert.equal((await pool.query('select teste from assinatura where pedido_id = $1', [ped])).rows[0].teste, true)
})

test('apagar a conta cancela a cobrança antes e leva tudo; se não der para cancelar, não apaga', async () => {
  const c = await criar('apaga@exemplo.com')
  await c.pedir('progresso', { base: 0, itens: { xp: 5 } })
  const bill = (await c.pedir('assinar', { oferta: 'aluno-anual' })).d.url.split('/pay/')[1]
  await ab.pagar(bill)
  ab.st.fora = true
  const nao = await c.pedir('auth/delete-user', { password: SENHA })
  assert.equal(nao.status, 409)
  assert.equal(nao.d.code, 'ASSINATURA_ATIVA')
  await assert.rejects(encerrar(env, pool, c.id))
  ab.st.fora = false
  assert.equal((await c.pedir('auth/delete-user', { password: 'senha errada aqui' })).status, 400)
  assert.equal((await c.pedir('auth/delete-user', { password: SENHA })).status, 200)
  assert.equal(ab.subs.get(ab.checkouts.get(bill)!.sub!)!.status, 'CANCELLED')
  for (const t of ['progresso', 'progresso_rev', 'pedido', 'assinatura', 'cliente']) assert.equal((await pool.query(`select 1 from ${t} where user_id = $1`, [c.id])).rows.length, 0, t)
  assert.equal((await pool.query('select 1 from "user" where id = $1', [c.id])).rows.length, 0)
})

test('pagou e excluiu antes de o aviso chegar: a assinatura é cancelada mesmo assim', async () => {
  const c = await criar('corrida@exemplo.com')
  const bill = (await c.pedir('assinar', { oferta: 'aluno-mensal' })).d.url.split('/pay/')[1]
  ab.st.avisar = false
  await ab.pagar(bill)
  ab.st.avisar = true
  assert.equal((await c.pedir('auth/delete-user', { password: SENHA })).status, 200)
  assert.equal(ab.subs.get(ab.checkouts.get(bill)!.sub!)!.status, 'CANCELLED')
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
