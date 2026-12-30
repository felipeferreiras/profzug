/** Banco Postgres em memória e o servidor de contas, para os testes. */
import { PGlite } from '@electric-sql/pglite'
import type { Pool } from 'pg'
import { responder } from '../server/app.ts'
import { esquecer } from '../server/banco.ts'
import type { Env } from '../server/env.ts'

export async function bancoFalso(): Promise<Pool> {
  const db = new PGlite()
  // o PGlite tem uma conexão só: uma transação de cada vez
  let fila: Promise<void> = Promise.resolve()
  const pegar = async () => { let solta = () => {}; const antes = fila; fila = new Promise((ok) => { solta = ok }); await antes; return solta }
  const run = async (q: string | { text: string; values?: unknown[] }, p?: unknown[]) => {
    const r = await db.query(typeof q === 'string' ? q : q.text, (typeof q === 'string' ? p : (q.values ?? p)) as never)
    return { rows: r.rows, rowCount: r.rows.length || r.affectedRows, command: '' }
  }
  esquecer()
  return {
    query: async (q: string, p?: unknown[]) => { const solta = await pegar(); try { return await run(q, p) } finally { solta() } },
    connect: async () => { const solta = await pegar(); return { query: run, release: solta } },
    end: async () => {}, on: () => {},
  } as unknown as Pool
}

/** Um navegador mínimo: guarda os cookies e manda a origem. */
export function cliente(env: Env, pool: Pool, site = 'http://127.0.0.1:4188', ip = '10.0.0.1') {
  const jar = new Map<string, string>()
  const tarefas: Promise<unknown>[] = []
  const pedir = async (rota: string, corpo?: unknown, cab: Record<string, string> = {}) => {
    const res = await responder(new Request(`${site}/api/${rota}`, {
      method: corpo === undefined ? 'GET' : 'POST',
      headers: { 'cf-connecting-ip': ip, ...(corpo === undefined ? {} : { origin: site, 'content-type': 'application/json' }), ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...cab },
      body: corpo === undefined ? undefined : typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
    }), env, () => ({ pool, depois: (p) => void tarefas.push(p) }))
    for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split(/=(.*)/s); if (v && !/max-age=0/i.test(c)) jar.set(k, v); else jar.delete(k) }
    await Promise.all(tarefas)
    const t = await res.text()
    return { status: res.status, h: res.headers, d: (t ? (() => { try { return JSON.parse(t) } catch { return t } })() : null) as any } // oxlint-disable-line
  }
  return { pedir, jar }
}
