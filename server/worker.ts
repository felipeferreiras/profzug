/** Entrada na Cloudflare: /api vem para cá, o resto são os arquivos do site. */
import pg from 'pg'
import { responder } from './app.ts'
import type { Env } from './env.ts'

interface Ctx { waitUntil(p: Promise<unknown>): void }
export default {
  async fetch(req: Request, env: Env & { ASSETS: { fetch(r: Request): Promise<Response> } }, ctx: Ctx): Promise<Response> {
    if (!new URL(req.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    let pool: pg.Pool | null = null
    const tarefas: Promise<unknown>[] = []
    try {
      return await responder(req, env, () => {
        // uma conexão por visita: na Cloudflare ela não pode passar de uma visita para outra
        pool = new pg.Pool({ connectionString: env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL?.trim(), max: 3, connectionTimeoutMillis: 10_000 })
        pool.on('error', () => {})
        return { pool, depois: (p) => void tarefas.push(p) }
      })
    } finally {
      const p = pool as pg.Pool | null
      ctx.waitUntil(Promise.allSettled(tarefas).then(() => p?.end()).catch(() => {}))
    }
  },
}
