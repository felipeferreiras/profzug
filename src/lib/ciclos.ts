/**
 * Táticas por ciclos: o mesmo conjunto, na mesma ordem, cada vez mais rápido.
 * Protocolo de Smith e Tikkanen: formar o conjunto em cerca de 4 semanas, descansar, repetir em metade do prazo,
 * até resolver tudo num dia ou fechar o 7º ciclo. Diagnóstico, armadilhas, provas e o modo livre são nossos.
 */
import type { BankPuzzle } from './bank'

export interface Trap { f: string; t: string; ok: string[]; l: string[]; b: string[] }
export interface Item { id: string; fen: string; line: string[]; rating: number; themes: string[]; trap?: Trap; /** outros primeiros lances que resolvem igualmente */ alt?: string[] }
/** primeiro lance certo (0 ou 1), pontos, pontos possíveis, segundos pensando */
export type Score = [first: number, pts: number, max: number, secs: number]
export interface Cycle { start: string; end?: string; log: Record<string, Score>; /** segundos ativos por dia */ days: Record<string, number> }
export type TestKind = 'entrada' | 'final' | 'lembrar'
export interface Test { kind: TestKind; day: string; ok: number; n: number; level: number; secs: number; traps: [ok: number, n: number]; weak: string[] }
export interface Campaign { id: number; mode: 'fiel' | 'livre'; minutes: number; days: number; level: number; order: string[]; frozen: boolean; cycles: Cycle[]; why: Record<string, string>; tests: Test[]; ended?: string; /** versão de cada posição quando entrou no conjunto */ sig?: Record<string, string>; /** posições anuladas e o motivo: saem da conta de todos os ciclos, sem mudar a ordem */ out?: Record<string, 'saiu' | 'mudou'> }
export interface Past { id: number; size: number; day: string; first: number[]; secs: number[] }
export interface Ciclos { entry?: Test; cur?: Campaign; past: Past[] }

export const TARGETS = [28, 14, 7, 4, 2, 1, 1] as const
export const LAST = 7
/** A partir daqui vale reconhecer: só o primeiro lance. */
export const FAST_FROM = 6
export const TEST_N = 24
export const KEEP_N = 20
export const MIN_SET = 30
export const REDO_DAYS = 42
export const WHY = ['Não vi a ideia', 'Não vi a defesa', 'Troquei a ordem', 'Parei cedo', 'Joguei com pressa'] as const

/* ---------- datas locais ---------- */
export const dayOf = (t = Date.now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const num = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 864e5
export const diff = (a: string, b: string) => Math.round(num(b) - num(a))
export const addDays = (day: string, n: number) => new Date((num(day) + n) * 864e5).toISOString().slice(0, 10)

/* ---------- banco ---------- */
export const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h ^ (h >>> 15)) >>> 0
}
/** Um sétimo do banco fica só para as provas: nunca entra num conjunto. */
export const reserved = (id: string) => hash(id) % 7 === 0
export const trapId = (f: string) => 'arm:' + hash(f).toString(36)
export function itemsOf(bank: BankPuzzle[], traps: Trap[], alt: Record<string, string[]> = {}): Item[] {
  return [
    ...bank.filter((p) => p.id.startsWith('lb:')).map((p) => ({ id: p.id, fen: p.fen, line: p.moves, rating: p.rating, themes: p.themes, ...(alt[p.id.slice(3)] ? { alt: alt[p.id.slice(3)] } : {}) })),
    ...traps.map((t) => ({ id: trapId(t.f), fen: t.f, line: t.b, rating: 0, themes: [], trap: t })),
  ]
}

const DEF = ['defesa', 'igualar']
/** Fatias de fáceis, médios e difíceis, e o maior conjunto sugerido, pelo nível. */
export function mixOf(level: number): { easy: number; mid: number; hard: number; top: number } {
  if (level < 1000) return { easy: 0.9, mid: 0.1, hard: 0, top: 100 }
  if (level < 1400) return { easy: 0.7, mid: 0.3, hard: 0, top: 180 }
  if (level < 1800) return { easy: 0.4, mid: 0.6, hard: 0, top: 300 }
  if (level < 2200) return { easy: 0.25, mid: 0.7, hard: 0.05, top: 500 }
  return { easy: 0.2, mid: 0.75, hard: 0.05, top: 800 }
}
/** O que limita o tamanho do conjunto, para a tela dizer a verdade. */
export function limitFor(minutesWeek: number, secs: number, level: number, cap = Infinity, stock = Infinity): { size: number; by: 'tempo' | 'nivel' | 'plano' | 'estoque' } {
  const l = [['tempo', fitFor(minutesWeek, secs)], ['nivel', mixOf(level).top], ['plano', cap], ['estoque', stock]] as const
  const min = l.reduce((a, x) => (x[1] < a[1] ? x : a))
  return { size: Math.max(MIN_SET, min[1]), by: min[0] }
}
/** Posições do banco que servem ao nível: perto do rating, fora das reservadas para prova. */
export const stockOf = (all: Item[], level: number) => all.filter((p) => !reserved(p.id) && (p.trap || Math.abs(p.rating - (level - 150)) <= 500)).length
export const fitFor = (minutesWeek: number, secs: number) => Math.floor((4 * minutesWeek * 60 * 0.85) / Math.max(10, secs))
/** Quanto cabe em 4 semanas, com 15% de folga. `secs` já inclui conferir a resposta. */
export function sizeFor(minutesWeek: number, secs: number, level: number, cap = Infinity): number {
  return limitFor(minutesWeek, secs, level, cap).size
}

const shuffled = <T,>(a: T[], rnd: () => number) => a.map((x) => [rnd(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])
/** Escolhe perto do alvo, sem deixar um assunto tomar conta. */
function near(pool: Item[], n: number, want: number, skip: Set<string>, rnd: () => number): Item[] {
  const l = pool.filter((p) => !skip.has(p.id)).map((p) => ({ p, d: Math.abs(p.rating - want) + rnd() * 150 })).sort((a, b) => a.d - b.d)
  const out: Item[] = []
  const rest: Item[] = []
  let ends = 0
  for (const { p } of l) {
    if (out.length === n) break
    if (p.themes.includes('final') && ends >= n * 0.35) { rest.push(p); continue }
    if (p.themes.includes('final')) ends++
    out.push(p)
  }
  out.push(...rest.slice(0, n - out.length))
  for (const p of out) skip.add(p.id)
  return out
}
/** Monta o conjunto: fáceis primeiro, depois misturado; 15% de armadilhas e 20% de defesa, espalhadas. */
export function buildSet(all: Item[], level: number, size: number, seen: Record<string, number> = {}, exclude: string[] = [], rnd = Math.random): string[] {
  const skip = new Set(exclude)
  const free = all.filter((p) => !reserved(p.id) && !skip.has(p.id))
  const isDef = (p: Item) => p.themes.some((t) => DEF.includes(t))
  // o que ainda não viu vem antes
  const order = (l: Item[]) => [...l.filter((p) => !seen[p.id]), ...l.filter((p) => seen[p.id])]
  const traps = shuffled(free.filter((p) => p.trap), rnd)
  const nTrap = Math.min(traps.length, Math.round(size * 0.15))
  const m = mixOf(level)
  const body = size - nTrap
  const part = (share: number, want: number) => {
    const n = Math.round(body * share)
    if (!n) return []
    const fresh = order(free.filter((p) => !p.trap))
    const pool = fresh.filter((p) => !seen[p.id]).length >= n * 3 ? fresh.filter((p) => !seen[p.id]) : fresh
    const d = near(pool.filter(isDef), Math.round(n * 0.23), want, skip, rnd)
    return shuffled([...d, ...near(pool.filter((p) => !isDef(p)), n - d.length, want, skip, rnd)], rnd)
  }
  const easy = part(m.easy, level - 400)
  const mid = part(m.mid, level - 50)
  const rest = shuffled([...mid, ...part(m.hard, level + 200)], rnd)
  const out = [...easy, ...rest].map((p) => p.id)
  // uma armadilha a cada tantas posições, em lugar que não dá para prever
  const step = out.length / Math.max(1, nTrap)
  for (let i = nTrap - 1; i >= 0; i--) out.splice(Math.min(out.length, Math.floor((i + rnd()) * step)), 0, traps[i].id)
  return out
}

/* ---------- campanha ---------- */
export function start(o: Pick<Campaign, 'mode' | 'minutes' | 'days' | 'level' | 'order'>, now = Date.now()): Campaign {
  return { ...o, id: now, frozen: false, cycles: [{ start: dayOf(now), log: {}, days: {} }], why: {}, tests: [] }
}
export const cur = (c: Campaign) => c.cycles[c.cycles.length - 1]
export const targetOf = (n: number) => TARGETS[Math.min(n, LAST) - 1]
/** Posições que valem: a ordem do conjunto, sem as anuladas. */
export const live = (c: Campaign) => (c.out ? c.order.filter((id) => !c.out![id]) : c.order)
export const nextId = (c: Campaign) => live(c).find((id) => !cur(c).log[id])
export const doneIn = (c: Campaign) => live(c).filter((id) => cur(c).log[id]).length
export const sigOf = (it: Item) => hash([it.fen, ...it.line, it.trap?.t ?? '', ...(it.trap?.ok ?? [])].join('|')).toString(36)
/** Confere o conjunto com o banco: guarda a versão das posições novas e anula, com registro, a que saiu ou mudou. */
export function guard(c: Campaign, items: Map<string, Item>, day = dayOf()): Campaign {
  const sig = { ...c.sig }
  const out = { ...c.out }
  let dirty = false
  for (const id of c.order) {
    if (out[id]) continue
    const it = items.get(id)
    const now = it && sigOf(it)
    if (now && !sig[id]) { sig[id] = now; dirty = true } else if (!now || sig[id] !== now) { out[id] = now ? 'mudou' : 'saiu'; dirty = true }
  }
  if (!dirty) return c
  const next = { ...c, sig, ...(Object.keys(out).length ? { out } : {}) }
  // anular a última pendente fecha o ciclo
  return next.frozen && !cur(next).end && live(next).length && !nextId(next) ? close(next, day) : next
}

export type Phase =
  | { k: 'ativo'; n: number; done: number; total: number; used: number; target: number; today: number; doneToday: number }
  | { k: 'formar'; done: number }
  | { k: 'descanso'; until: string; n: number }
  | { k: 'pronto'; n: number }
  | { k: 'fim'; test: TestKind | null; next?: string; redo: boolean }

/** Primeiro dia em que o próximo ciclo pode começar: no modo fiel, um dia inteiro sem xadrez. */
export const restUntil = (c: Campaign) => addDays(cur(c).end!, c.mode === 'fiel' ? 2 : 1)
/** Dias inteiros sem xadrez, no modo fiel: o que vem depois de fechar cada ciclo. */
export const restDays = (c: Campaign) => (c.mode === 'fiel' ? c.cycles.filter((y, i) => y.end && !(c.ended && i === c.cycles.length - 1)).map((y) => addDays(y.end!, 1)) : [])
export function phase(c: Campaign, day = dayOf()): Phase {
  const y = cur(c)
  const n = c.cycles.length
  if (!y.end) {
    const done = doneIn(c)
    const total = live(c).length
    if (!c.frozen && done === total) return { k: 'formar', done }
    const used = Math.max(1, diff(y.start, day) + 1)
    const target = targetOf(n)
    const doneToday = y.days[day] ? Object.values(y.log).length - (y.days['#' + day] ?? 0) : 0
    const open = Math.max(1, Math.ceil(((target - used + 1) * c.days) / 7))
    return { k: 'ativo', n, done, total, used, target, doneToday, today: Math.ceil((total - done + doneToday) / open) }
  }
  if (c.ended) {
    const at = diff(c.ended, day)
    const has = (k: TestKind) => c.tests.filter((t) => t.kind === k).length
    const keeps = has('lembrar')
    const test: TestKind | null = !has('final') && at >= 1 ? 'final' : at >= 7 && keeps === 0 ? 'lembrar' : at >= 30 && keeps === 1 ? 'lembrar' : null
    const next = !has('final') ? addDays(c.ended, 1) : keeps === 0 ? addDays(c.ended, 7) : keeps === 1 ? addDays(c.ended, 30) : addDays(c.ended, REDO_DAYS)
    return { k: 'fim', test, next: test ? undefined : next, redo: at >= REDO_DAYS }
  }
  const until = restUntil(c)
  return diff(day, until) > 0 ? { k: 'descanso', until, n: n + 1 } : { k: 'pronto', n: n + 1 }
}

/** Registra uma resposta. Repetir o envio não muda nada: vale a primeira do ciclo. */
export function answer(c: Campaign, id: string, s: Score, active: number, day = dayOf()): Campaign {
  const y = cur(c)
  if (y.end || y.log[id] || c.out?.[id] || !c.order.includes(id)) return c
  const days = { ...y.days, [day]: (y.days[day] ?? 0) + active }
  // quantas já estavam feitas quando o dia começou
  days['#' + day] ??= Object.keys(y.log).length
  const next = { ...c, cycles: [...c.cycles.slice(0, -1), { ...y, log: { ...y.log, [id]: s }, days }] }
  return next.frozen && !nextId(next) ? close(next, day) : next
}
export const daysUsed = (y: Cycle) => Object.keys(y.days).filter((d) => d[0] !== '#').length
function close(c: Campaign, day: string): Campaign {
  const n = c.cycles.length
  const y = { ...cur(c), end: day }
  const over = !!c.ended || n >= LAST || (n > 1 && daysUsed(y) === 1)
  return { ...c, cycles: [...c.cycles.slice(0, -1), y], ended: over ? day : undefined }
}
/** Fecha o conjunto com o que foi resolvido no 1º ciclo. Daqui em diante nada entra nem sai. */
export function freeze(c: Campaign, day = dayOf()): Campaign {
  if (c.frozen) return c
  return close({ ...c, frozen: true, order: c.order.filter((id) => cur(c).log[id]) }, day)
}
export function extend(c: Campaign, more: string[]): Campaign {
  return c.frozen ? c : { ...c, order: [...c.order, ...more.filter((id) => !c.order.includes(id))] }
}
export function nextCycle(c: Campaign, day = dayOf()): Campaign {
  const p = phase(c, day)
  return p.k === 'pronto' || (p.k === 'fim' && p.redo) ? { ...c, cycles: [...c.cycles, { start: day, log: {}, days: {} }] } : c
}

/* ---------- números ---------- */
export const quant = (l: number[], q: number) => {
  if (!l.length) return 0
  const s = [...l].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}
/** Fase da partida não é ideia tática. */
export const isVague = (t: string) => t === 'abertura' || t === 'meioJogo' || t.startsWith('final')
export interface Stat { n: number; done: number; first: number; full: number; median: number; active: number; days: number; end?: string }
export function stats(c: Campaign): Stat[] {
  return c.cycles.map((y, i) => {
    // mesma base em todos os ciclos: a anulada sai de todos
    const l = Object.entries(y.log).filter(([id]) => !c.out?.[id]).map((x) => x[1])
    const sum = (k: number) => l.reduce((a, s) => a + s[k], 0)
    return { n: i + 1, done: l.length, first: l.length ? (100 * sum(0)) / l.length : 0, full: l.length ? (100 * sum(1)) / sum(2) : 0, median: quant(l.map((s) => s[3]), 0.5), active: Object.entries(y.days).reduce((a, [d, v]) => a + (d[0] === '#' ? 0 : v), 0), days: daysUsed(y), end: y.end }
  })
}
/** Rápido demais: a precisão do primeiro lance caiu mais de 5 pontos em relação ao ciclo anterior. */
export function tooFast(c: Campaign): boolean {
  const s = stats(c)
  const [a, b] = [s[s.length - 2], s[s.length - 1]]
  return !!a && b.done >= 20 && b.first < a.first - 5
}
/** Posições que falham ciclo após ciclo, e os temas em que os erros se juntam. */
export const stubborn = (c: Campaign) => live(c).filter((id) => c.cycles.filter((y) => y.log[id] && !y.log[id][0]).length >= 2)
export function byTheme(c: Campaign, items: Map<string, Item>): { theme: string; miss: number; n: number }[] {
  const m = new Map<string, { miss: number; n: number }>()
  for (const [id, s] of Object.entries(cur(c).log)) {
    const it = items.get(id)
    if (!it) continue
    for (const t of it.trap ? ['armadilha'] : it.themes.filter((x) => !isVague(x))) {
      const v = m.get(t) ?? { miss: 0, n: 0 }
      v.n++
      if (!s[0]) v.miss++
      m.set(t, v)
    }
  }
  return [...m].map(([theme, v]) => ({ theme, ...v })).filter((x) => x.miss && x.n >= 5).sort((a, b) => b.miss / b.n - a.miss / a.n)
}

/* ---------- prova com posições inéditas ---------- */
/** Uma em cada seis é armadilha, sem aviso. A dificuldade sobe com o acerto e desce com o erro. */
export const isTrapTurn = (i: number) => i % 6 === 4
export const gain = (i: number) => Math.max(60, 260 - i * 14)
export function drawTest(all: Item[], i: number, level: number, seen: Record<string, number>, used: Set<string>, rnd = Math.random): Item {
  const pool = all.filter((p) => reserved(p.id) && !used.has(p.id) && !!p.trap === isTrapTurn(i))
  const fresh = pool.filter((p) => !seen[p.id])
  const l = (fresh.length ? fresh : pool).map((p) => ({ p, d: (p.trap ? 0 : Math.abs(p.rating - level)) + rnd() * 80 })).sort((a, b) => a.d - b.d)
  return l[0].p
}
export function keepSet(c: Campaign, rnd = Math.random): string[] {
  return shuffled(live(c), rnd).slice(0, KEEP_N)
}
/** Terminar o protocolo e provar que ele transferiu são coisas diferentes. */
export function verdicts(c: Campaign, entry?: Test): { protocol: 'andamento' | 'concluido'; general: 'pendente' | 'melhorou' | 'nao' | 'incerto'; memory: 'pendente' | 'sim' | 'nao' } {
  const fin = c.tests.find((t) => t.kind === 'final')
  const keep = c.tests.filter((t) => t.kind === 'lembrar').pop()
  const d = fin && entry ? fin.level - entry.level : 0
  return {
    protocol: c.ended ? 'concluido' : 'andamento',
    general: !fin ? 'pendente' : !entry || Math.abs(d) < 150 ? 'incerto' : d > 0 ? 'melhorou' : 'nao',
    memory: !keep ? 'pendente' : keep.ok / keep.n >= 0.8 ? 'sim' : 'nao',
  }
}
/** Tempos só se comparam com a mesma exigência: a linha inteira, até o 5º ciclo. */
export const sameDemand = <T,>(l: T[]) => l.slice(0, FAST_FROM - 1)
export const archive = (c: Campaign, day = dayOf()): Past => ({ id: c.id, size: live(c).length, day: c.ended ?? day, first: stats(c).map((s) => Math.round(s.first)), secs: stats(c).map((s) => Math.round(s.median)) })
