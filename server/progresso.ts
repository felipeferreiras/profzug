/** Progresso do aluno, em pedaços. Só vai e volta o que mudou; quem chega atrasado recebe 409, junta e tenta de novo. */
import type { Pool } from 'pg'
import { transacao } from './banco.ts'
import { Aviso } from './env.ts'

const CHAVE = /^(?:[a-zA-Z]{2,30}|p:[\x21-\x7e]{1,300})$/
const MAX_TOTAL = 25_000_000
const MAX_CHAVES = 2200
/** Uma resposta por vez, para não estourar a memória do servidor. */
const PAGINA = 4_000_000

export async function ler(pool: Pool, user: string, desde: number) {
  const { rows } = await pool.query<{ chave: string; rev: number; dados: unknown }>(
    `select chave, rev, dados from (select chave, rev, dados, sum(bytes) over (order by rev, chave) - bytes as antes from progresso where user_id = $1 and rev > $2) t where antes < $3 order by rev, chave`, [user, desde, PAGINA])
  const r = await pool.query<{ rev: number }>('select rev from progresso_rev where user_id = $1', [user])
  const total = r.rows[0]?.rev ?? 0
  const n = await pool.query<{ n: string }>('select count(*) as n from progresso where user_id = $1 and rev > $2 and rev <= $3', [user, desde, total])
  // página cortada no meio de uma revisão: o que sobrou dela não pode ser pulado
  let itens = rows.filter((x) => x.rev <= total)
  let ate = total
  if (itens.length < Number(n.rows[0].n)) {
    // gravaram durante a leitura: a próxima página traz
    if (!itens.length) return { rev: desde, mais: true, itens: {} }
    const ult = itens[itens.length - 1].rev
    if (itens[0].rev < ult) { itens = itens.filter((x) => x.rev < ult); ate = itens[itens.length - 1].rev }
    else { itens = (await pool.query('select chave, rev, dados from progresso where user_id = $1 and rev = $2', [user, ult])).rows; ate = ult }
  }
  return { rev: ate, mais: ate < total, itens: Object.fromEntries(itens.map((x) => [x.chave, x.dados])) }
}

export async function gravar(pool: Pool, user: string, corpo: unknown) {
  const b = corpo as { base?: unknown; itens?: unknown }
  if (!b || !Number.isInteger(b.base) || typeof b.itens !== 'object' || !b.itens || Array.isArray(b.itens)) throw new Aviso(400, 'Pedido inválido.')
  const itens = Object.entries(b.itens as Record<string, unknown>)
  if (itens.length > 500 || itens.some(([k, v]) => !CHAVE.test(k) || v === null || v === undefined)) throw new Aviso(400, 'Pedido inválido.')
  return transacao(pool, async (c) => {
    await c.query('insert into progresso_rev (user_id, rev) values ($1, 0) on conflict do nothing', [user])
    const rev = (await c.query<{ rev: number }>('select rev from progresso_rev where user_id = $1 for update', [user])).rows[0].rev
    if (rev !== b.base) throw new Aviso(409, 'Há progresso mais novo na conta.')
    if (!itens.length) return { rev }
    for (const [k, v] of itens) {
      // o Postgres não aceita o caractere nulo nem emoji cortado ao meio
      const s = JSON.stringify(v, (_, x) => (typeof x === 'string' ? x.replaceAll('\0', '').toWellFormed() : x))
      await c.query('insert into progresso (user_id, chave, rev, bytes, dados) values ($1, $2, $3, $4, $5::jsonb) on conflict (user_id, chave) do update set rev = excluded.rev, bytes = excluded.bytes, dados = excluded.dados', [user, k, rev + 1, s.length, s])
    }
    const t = (await c.query<{ b: string; n: string }>('select sum(bytes) as b, count(*) as n from progresso where user_id = $1', [user])).rows[0]
    if (Number(t.b) > MAX_TOTAL || Number(t.n) > MAX_CHAVES) throw new Aviso(413, 'O progresso passou do tamanho que cabe na conta.')
    await c.query('update progresso_rev set rev = $2 where user_id = $1', [user, rev + 1])
    return { rev: rev + 1 }
  })
}
