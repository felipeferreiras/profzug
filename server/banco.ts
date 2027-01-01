/** Banco (Postgres). As tabelas são criadas na primeira visita, uma vez, sem passo manual. */
import type { Pool, PoolClient } from 'pg'

/** Cada item é uma versão. Nunca edite um que já foi publicado: acrescente outro. */
const VERSOES = [
  `
create table "user" ("id" text primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default current_timestamp not null, "updatedAt" timestamptz default current_timestamp not null);
create table "session" ("id" text primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default current_timestamp not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);
create table "account" ("id" text primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default current_timestamp not null, "updatedAt" timestamptz not null);
create table "verification" ("id" text primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default current_timestamp not null, "updatedAt" timestamptz default current_timestamp not null);
create table "rateLimit" ("id" text primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);
create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");
create table progresso_rev (user_id text primary key references "user" ("id") on delete cascade, rev integer not null);
create table progresso (user_id text not null references "user" ("id") on delete cascade, chave text not null, rev integer not null, bytes integer not null, dados jsonb not null, primary key (user_id, chave));
create index progresso_rev_idx on progresso (user_id, rev);
create table cliente (user_id text not null references "user" ("id") on delete cascade, teste boolean not null, cliente_id text not null, primary key (user_id, teste));
create table pedido (id text primary key, user_id text not null references "user" ("id") on delete cascade, teste boolean not null, oferta text not null, checkout_id text unique, url text, criado timestamptz not null default now(), conferido timestamptz);
create index pedido_user_idx on pedido (user_id, criado);
create table assinatura (id text primary key, pedido_id text not null references pedido (id) on delete cascade, user_id text not null references "user" ("id") on delete cascade, teste boolean not null, plano text not null, status text not null, ate timestamptz not null, renova boolean not null, atualizada timestamptz not null default now());
create index assinatura_user_idx on assinatura (user_id);
create table aviso (id text primary key, evento text not null, recebido timestamptz not null default now());
`,
  // cancelou pelo site: até quando fica com o plano que já pagou
  `alter table assinatura add column fica timestamptz`,
  // a Stripe entra no lugar do Abacate Pay; o que veio de lá (só testes) fica guardado e não conta. `fica` e a tabela `aviso` não são mais usadas
  `
alter table pedido add column casa text not null default 'abacate';
alter table assinatura add column casa text not null default 'abacate';
create table cliente_stripe (user_id text not null references "user" ("id") on delete cascade, teste boolean not null, cliente_id text not null, primary key (user_id, teste));
`,
  // segredo do aviso que o próprio servidor cadastrou na Stripe; `chave` é a impressão da chave usada, não a chave
  `create table aviso_stripe (url text not null, chave text not null, segredo text not null, em timestamptz not null default now(), primary key (url, chave))`,
  // gestão: dias grátis, convites com um ano de plano e quem administra
  `
alter table pedido add column dias integer not null default 0;
create table ajuste (chave text primary key, valor text not null);
create table cortesia (id text primary key, codigo text not null unique, para text not null, plano text not null, criado timestamptz not null default now(), user_id text references "user" ("id") on delete cascade, ate timestamptz, cancelada boolean not null default false);
create index cortesia_user_idx on cortesia (user_id);
`,
]

export async function transacao<T>(pool: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const r = await fn(c)
    await c.query('commit')
    return r
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}

let pronto = false
export async function preparar(pool: Pool) {
  if (pronto) return
  const { rows } = await pool.query<{ t: string | null }>(`select to_regclass('versao_banco')::text as t`)
  const v = rows[0].t ? Number((await pool.query('select max(v) as v from versao_banco')).rows[0].v ?? 0) : 0
  if (v < VERSOES.length) {
    await transacao(pool, async (c) => {
      // duas visitas ao mesmo tempo: a segunda espera e encontra tudo pronto
      await c.query('select pg_advisory_xact_lock(718281)')
      await c.query('create table if not exists versao_banco (v integer primary key, em timestamptz not null default now())')
      const de = Number((await c.query('select max(v) as v from versao_banco')).rows[0].v ?? 0)
      for (let i = de; i < VERSOES.length; i++) {
        for (const sql of VERSOES[i].split(';')) if (sql.trim()) await c.query(sql)
        await c.query('insert into versao_banco (v) values ($1)', [i + 1])
      }
    })
  }
  pronto = true
}
/** Só para os testes, que trocam de banco no mesmo processo. */
export const esquecer = () => { pronto = false }
