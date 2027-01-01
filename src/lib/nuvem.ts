/** Leva o progresso para a conta e traz de volta. O navegador continua funcionando sozinho; a conta é uma cópia que se atualiza. */
import { getState, isDemo, setState, subscribe, type State } from './store'
import { igual, juntar } from './juntar'
import { clearRecords, loadRecords, saveRecord } from './memory'
import type { GameRecord } from './record'
import { sanitizeRecords, sanitizeState } from './sanitize'

type Secoes = Record<string, unknown>
interface Base { user: string; rev: number; selo: string; secoes: Secoes; /** partida → impressão do conteúdo já enviado */ partidas: Record<string, string> }
export class SemLogin extends Error {}

/* ───────────── última versão combinada com a conta ───────────── */
/**
 * O selo fica no mesmo lugar do progresso (localStorage) e a base, no IndexedDB. Se o navegador apagar
 * o progresso, o selo some junto, e a base velha não pode ser lida como "o aluno apagou tudo".
 */
const SELO = 'fortaleza-nuvem'
export const donoAqui = () => { try { return (JSON.parse(localStorage.getItem(SELO) ?? 'null') as { user?: string } | null)?.user ?? null } catch { return null } }
const seloAqui = () => { try { return (JSON.parse(localStorage.getItem(SELO) ?? 'null') as { selo?: string } | null)?.selo } catch { return undefined } }
export const esquecerDono = () => localStorage.removeItem(SELO)

function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open('fortaleza-nuvem', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('base')
    r.onerror = () => fail(r.error)
    r.onsuccess = () => {
      const t = r.result.transaction('base', mode)
      const q = fn(t.objectStore('base'))
      t.oncomplete = () => { r.result.close(); ok(q.result) }
      t.onerror = t.onabort = () => { r.result.close(); fail(t.error) }
    }
  })
}
async function lerBase(user: string): Promise<Base | null> {
  const b = await idb<Base | undefined>('readonly', (s) => s.get('b')).catch(() => undefined)
  return b && b.user === user && b.selo === seloAqui() ? b : null
}
async function gravarBase(b: Base) {
  await idb('readwrite', (s) => s.put(b, 'b'))
  localStorage.setItem(SELO, JSON.stringify({ user: b.user, selo: b.selo }))
}

/* ───────────── o que sobe ───────────── */
/** Login do Lichess, proxy e simulação de plano são deste aparelho: nunca saem daqui. */
export function paraNuvem(s: State): Secoes {
  const { lichessToken: _t, proxy: _p, plan: _s, ...settings } = s.settings
  void _t; void _p; void _s
  const { version: _v, ...resto } = { ...s, settings }
  void _v
  return JSON.parse(JSON.stringify(resto)) as Secoes
}
function deNuvem(sec: Secoes, aqui: State): State {
  const s = sanitizeState({ ...sec, version: 1 })
  const { lichessToken, proxy, plan } = aqui.settings
  s.settings = { ...s.settings, ...(lichessToken && { lichessToken }), ...(proxy && { proxy }), ...(plan && { plan }) }
  return s
}
/** Impressão curta do conteúdo, para saber se a partida mudou sem guardar outra cópia. */
export function impressao(v: unknown): string {
  const s = JSON.stringify(v)
  let a = 0x811c9dc5, b = 0x1000193
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) + i }
  return `${s.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`
}

async function pedir<T>(rota: string, corpo?: string): Promise<{ st: number; d: T & { erro?: string } }> {
  const r = await fetch(`/api/${rota}`, { method: corpo ? 'POST' : 'GET', headers: corpo ? { 'content-type': 'application/json' } : {}, body: corpo, signal: AbortSignal.timeout(60_000) })
  const d = (await r.json().catch(() => ({}))) as T & { erro?: string }
  if (r.status === 401) throw new SemLogin()
  if (!r.ok && r.status !== 409) throw new Error(d.erro ?? 'A conta não respondeu.')
  return { st: r.status, d }
}
async function baixar(desde: number) {
  const itens: Secoes = {}
  let rev = desde
  for (let i = 0; i < 200; i++) {
    const { d } = await pedir<{ rev: number; mais: boolean; itens: Secoes }>(`progresso?desde=${rev}`)
    Object.assign(itens, d.itens)
    rev = d.rev
    if (!d.mais) return { rev, itens }
  }
  throw new Error('A conta não terminou de responder.')
}

/** Tem algo que valha a pena guardar neste navegador? */
const temTreino = (s: State) => s.xp > 0 || s.puzzle.attempts > 0 || s.studies.length > 0 || !!Object.keys(s.srs).length || !!s.ciclos.cur
export const temProgresso = (s: State) => temTreino(s) || !!s.profile.report

/** Primeira vez neste aparelho e os dois lados têm progresso: o aluno escolhe. */
export type Escolha = 'juntar' | 'conta'
export type Resultado = { ok: true } | { ok: false; escolher: { outroDono: boolean } }

const LOTE = 1_500_000
const trava = <T>(fn: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request('fx-nuvem', fn) as Promise<T> : fn())

export const sincronizar = (user: string, escolha?: Escolha): Promise<Resultado> => trava(async () => {
  if (isDemo()) return { ok: true }
  for (let volta = 0; volta < 6; volta++) {
    const base = await lerBase(user)
    const { rev, itens } = await baixar(base?.rev ?? 0)
    const partidas: GameRecord[] = [], dele: Secoes = { ...base?.secoes }
    for (const [k, v] of Object.entries(itens)) if (k.startsWith('p:')) partidas.push(v as GameRecord); else dele[k] = v
    const antes = getState()
    const meu = paraNuvem(antes)
    const contaVazia = !base && !Object.keys(itens).length
    const outroDono = !!donoAqui() && donoAqui() !== user
    // um Raio-X feito antes de entrar não é treino: numa conta com progresso, vale o que está nela
    if (!base && !escolha && (outroDono ? temProgresso(antes) : temTreino(antes) && !contaVazia)) return { ok: false, escolher: { outroDono } }

    // 1. junta
    const trocar = !base && (escolha === 'conta' || (!(outroDono ? temProgresso(antes) : temTreino(antes)) && !contaVazia))
    const novo = trocar ? paraNuvem(sanitizeState({ ...dele, version: 1 })) : contaVazia ? meu : (juntar(base?.secoes ?? {}, meu, dele, '', !base) as Secoes)
    const limpo = paraNuvem(deNuvem(novo, antes))

    // 2. partidas analisadas: entram as que faltam; se as duas mudaram, fica a daqui
    // progresso de outra pessoa ou recusado pelo aluno: sai daqui e não sobe para a conta
    const zerar = !base && (escolha === 'conta' || (outroDono && escolha !== 'juntar'))
    if (zerar) await clearRecords()
    const minhas = zerar ? [] : await loadRecords()
    const daqui = new Map(minhas.map((r) => [r.key, r]))
    const marcas = { ...base?.partidas }
    for (const r of sanitizeRecords(partidas)) {
      const m = daqui.get(r.key)
      if (!m || (base?.partidas[r.key] === impressao(m))) await saveRecord(r)
      marcas[r.key] = impressao(r)
    }

    // 3. sobe só o que ficou diferente do que a conta tem
    const fila: [string, unknown][] = Object.entries(limpo).filter(([k, v]) => !igual(v, dele[k]))
    for (const r of minhas) if (marcas[r.key] !== impressao(r)) fila.push([`p:${r.key}`, r])
    let agora = rev, conflito = false
    const subiu: Secoes = { ...dele }
    while (fila.length) {
      const lote: [string, unknown][] = []
      let n = 0
      while (fila.length && lote.length < 400 && (n === 0 || n < LOTE)) { const x = fila.shift()!; n += JSON.stringify(x[1]).length; lote.push(x) }
      const { st, d } = await pedir<{ rev: number }>('progresso', JSON.stringify({ base: agora, itens: Object.fromEntries(lote) }))
      if (st === 409) { conflito = true; break }
      agora = d.rev
      for (const [k, v] of lote) if (k.startsWith('p:')) marcas[k.slice(2)] = impressao(v); else subiu[k] = v
    }

    // 4. aplica aqui sem atropelar o que o aluno fez enquanto isso
    const durante = getState()
    const fim = durante === antes ? limpo : (juntar(meu, paraNuvem(durante), limpo) as Secoes)
    if (zerar && outroDono) setState((s) => { delete s.settings.lichessToken; delete s.settings.proxy })
    if (!igual(fim, paraNuvem(durante))) setState((s) => void Object.assign(s, deNuvem(fim, s)))
    // no conflito a base é só o que a conta confirmou: a próxima volta junta de novo
    await gravarBase({ user, rev: agora, selo: `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`, secoes: subiu, partidas: marcas })
    escolha = undefined
    if (!conflito) return { ok: true }
  }
  throw new Error('Outro aparelho está gravando agora. Tento de novo daqui a pouco.')
})

/** Sincroniza sozinho: um tempo depois de cada mudança, ao voltar para a página e ao recuperar a internet. */
export function vigiar(rodar: () => void): () => void {
  let t = 0
  let ult = Date.now()
  const ja = () => { window.clearTimeout(t); t = 0; ult = Date.now(); rodar() }
  const mudou = () => { if (!t && !isDemo()) t = window.setTimeout(ja, 15_000) }
  const olho = () => { if (document.hidden) { if (t) ja() } else if (Date.now() - ult > 60_000) ja() }
  const off = subscribe(mudou)
  document.addEventListener('visibilitychange', olho)
  window.addEventListener('online', ja)
  return () => { off(); window.clearTimeout(t); document.removeEventListener('visibilitychange', olho); window.removeEventListener('online', ja) }
}
