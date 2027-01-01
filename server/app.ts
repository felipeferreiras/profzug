/** Tudo o que o site pede a /api. Usa só o padrão Request/Response: roda na Cloudflare e em qualquer Node. */
import type { Pool } from 'pg'
import { criarAuth, ROTAS } from './auth.ts'
import { assinar, cadastrarAviso, cancelar, conferirRecentes, encerrar, modo, ofertas, portal, receberAviso, retomar } from './stripe.ts'
import { barrarConvidado, conviteLivre, diasDaPromo, diasGratis, ehAdmin, gerir, painel, planoDe, usarConvite } from './gestao.ts'
import { preparar } from './banco.ts'
import { Aviso, cadastro, contasAtivas, temEmail, type Env } from './env.ts'
import { gravar, ler } from './progresso.ts'

export interface Contexto { pool: Pool; /** segura o servidor até a tarefa acabar */ depois: (p: Promise<unknown>) => void }

const SEG = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" }
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...SEG, 'content-type': 'application/json; charset=utf-8' } })
const MAX = 6_000_000

/** Lê o corpo sem confiar no tamanho anunciado. */
async function corpoDe(req: Request, max = MAX): Promise<ArrayBuffer> {
  if (Number(req.headers.get('content-length') ?? 0) > max) throw new Aviso(413, 'Arquivo grande demais.')
  if (!req.body) return new ArrayBuffer(0)
  const partes: Uint8Array[] = []
  let n = 0
  const r = req.body.getReader()
  for (;;) {
    const { done, value } = await r.read()
    if (done) break
    n += value.length
    if (n > max) { void r.cancel(); throw new Aviso(413, 'Arquivo grande demais.') }
    partes.push(value)
  }
  const t = new Uint8Array(n)
  let i = 0
  for (const p of partes) { t.set(p, i); i += p.length }
  return t.buffer
}
const lerJson = async (req: Request) => { try { return JSON.parse(new TextDecoder().decode(await corpoDe(req))) as Record<string, unknown> } catch (e) { throw e instanceof Aviso ? e : new Aviso(400, 'Pedido inválido.') } }

/** Chave colada no painel costuma vir com espaço ou quebra de linha na ponta. */
const semSobras = (env: Env) => Object.fromEntries(Object.entries(env).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as Env

export async function responder(req: Request, cru: Env, abrir: () => Contexto): Promise<Response> {
  const env = semSobras(cru)
  const url = new URL(req.url)
  const rota = url.pathname.replace(/^\/api\//, '')
  const site = (env.SITE_URL ?? url.origin).replace(/\/+$/, '')
  try {
    if (!contasAtivas(env)) return rota === 'conta' ? json({ ativo: false }) : json({ erro: 'Não encontrado.' }, 404)
    const { pool, depois } = abrir()
    const get = req.method === 'GET'
    const post = req.method === 'POST'

    if (rota === 'stripe/aviso' && post) {
      const corpo = await corpoDe(req, 500_000)
      await preparar(pool)
      const st = await receberAviso(env, pool, req, corpo)
      return json({ ok: st === 200 }, st)
    }
    // pedido que muda algo só vale se saiu do nosso próprio site
    if (!get && req.headers.get('origin') !== new URL(site).origin) return json({ erro: 'Origem não aceita.' }, 403)

    const auth = criarAuth(env, pool, site, depois, (id) => encerrar(env, pool, id), (c) => conviteLivre(pool, c))
    if (rota.startsWith('auth/')) {
      const r = rota.slice(5)
      if (!ROTAS.has(r) || get !== (r === 'verify-email')) return json({ erro: 'Não encontrado.' }, 404)
      const corpo = get ? undefined : await corpoDe(req, 20_000)
      await preparar(pool)
      const res = await auth.handler(new Request(req.url, { method: req.method, headers: req.headers, body: corpo }))
      const h = new Headers(res.headers)
      for (const [k, v] of Object.entries(SEG)) h.set(k, v)
      return new Response(res.body, { status: res.status, headers: h })
    }

    // visitante sem login não chega ao banco
    const logado = /(?:^|;\s*)(?:__Secure-)?fx\.session_token=/.test(req.headers.get('cookie') ?? '')
    if (logado) await preparar(pool)
    const user = logado ? (await auth.api.getSession({ headers: req.headers }))?.user : undefined

    if (rota === 'conta' && get) {
      const base = { ativo: true, cadastro: cadastro(env), email: temEmail(env), pagamento: modo(env) }
      if (!user) return json({ ...base, user: null })
      if (url.searchParams.has('pagamento') && modo(env)) await conferirRecentes(env, pool, user.id).catch(() => {})
      return json({ ...base, user: { id: user.id, nome: user.name, email: user.email }, assinatura: await planoDe(env, pool, user.id), admin: await ehAdmin(env, pool, user) })
    }
    if (rota === 'ofertas' && get) {
      if (!logado) await preparar(pool)
      return json({ gratis: await diasGratis(env, pool, user?.id), promo: await diasDaPromo(env, pool), teste: modo(env) === 'teste', ofertas: (await ofertas(env)).map(({ id, plano, ciclo, centavos }) => ({ id, plano, ciclo, centavos })) })
    }
    if (!['progresso', 'assinar', 'cancelar', 'retomar', 'portal', 'convite', 'gestao'].includes(rota)) return json({ erro: 'Não encontrado.' }, 404)
    if (!user) return json({ erro: 'Entre na sua conta de novo.' }, 401)
    if (rota === 'progresso' && get) {
      const d = Number(url.searchParams.get('desde') ?? 0)
      if (!Number.isInteger(d) || d < 0 || d > 2e9) throw new Aviso(400, 'Pedido inválido.')
      return json(await ler(pool, user.id, d))
    }
    if (rota === 'progresso' && post) return json(await gravar(pool, user.id, await lerJson(req)))
    if (rota === 'gestao') {
      if (!(await ehAdmin(env, pool, user))) return json({ erro: 'Não encontrado.' }, 404)
      return json(get ? await painel(env, pool) : await gerir(env, pool, await lerJson(req), site))
    }
    if (rota === 'convite' && post) return json(await usarConvite(env, pool, user.id, (await lerJson(req)).codigo))
    if (rota === 'assinar' && post) {
      const { oferta } = await lerJson(req)
      await barrarConvidado(pool, user.id, oferta)
      const pagina = await assinar(env, pool, user, oferta, site, await diasGratis(env, pool, user.id))
      // sem o aviso o pagamento ainda vale: a volta do aluno ao site confere na hora
      await cadastrarAviso(env, pool, site).catch((e) => console.error('aviso da stripe não cadastrado', e instanceof Aviso ? e.status : 'erro'))
      return json(pagina)
    }
    if (rota === 'cancelar' && post) return json(await cancelar(env, pool, user.id))
    if (rota === 'retomar' && post) return json(await retomar(env, pool, user.id))
    if (rota === 'portal' && post) return json(await portal(env, pool, user.id, site))
    return json({ erro: 'Não encontrado.' }, 404)
  } catch (e) {
    if (e instanceof Aviso) return json({ erro: e.message }, e.status)
    // sem dados do aluno no registro
    console.error('erro em', rota.slice(0, 60), e instanceof Error ? `${e.name}: ${e.message.slice(0, 160)}` : 'desconhecido')
    return json({ erro: 'Algo falhou no servidor. Tente de novo em instantes.' }, 500)
  }
}
