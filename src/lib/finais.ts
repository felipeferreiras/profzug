/** Curso de finais: exercícios conferidos por tabela, correção, prova e revisão espaçada. */
import table from '../data/finais-tabela.json'
import { STEPS, THEMES, type Step, type Theme } from '../data/finais-temas'
import { piecesFromFen, turnOf } from './chessutil'
import { srsReview, type SrsItem } from './srs'
import type { Verdict } from './tablebase'
import type { Shape } from './pgn'

/** f posição · r resultado de quem joga · ok lances que mantêm · l linha · b lance ruim → resposta · n mate em n · d facilidade */
export interface Drill { f: string; r: 'v' | 'e' | 'd'; ok: string[]; l: string[]; b?: Record<string, string[]>; n?: number; d: number }
export type Drills = Record<string, Drill[]>
export interface Item { theme: string; i: number; d: Drill }
/** O que o aluno já fez num tema. */
export interface Final {
  ok: number
  total: number
  /** exercícios já vistos (posição na lista) */
  seen: number[]
  /** melhor prova e quando passou */
  best: number
  passed?: number
  /** jogou uma posição até o fim sem deixar o resultado escapar */
  played?: number
  srs?: SrsItem
}
export type Finals = Record<string, Final>
export const RESULT: Record<Drill['r'], Verdict> = { v: 'vitória', e: 'empate', d: 'derrota' }

export const TRAIN_N = 6
export const EXAM_N = 8
export const EXAM_NEED = 6
export const REVIEW_N = 4
export const REVIEW_NEED = 3

let cache: Promise<Drills> | null = null
export const loadDrills = () => (cache ??= import('../data/finais.json').then((m) => m.default as unknown as Drills, (e) => { cache = null; throw e }))

export const themeOf = (id: string): Theme | undefined => THEMES.find((t) => t.id === id)
export const stepOf = (id: string): Step => STEPS.find((s) => s.themes.some((t) => t.id === id)) ?? STEPS[0]
export const blank = (): Final => ({ ok: 0, total: 0, seen: [], best: 0 })

/** Um em cada três exercícios só aparece na prova e na revisão. */
export const reserved = (i: number) => i % 3 === 2
export function pick(drills: Drills, theme: string, exam: boolean, n: number, seen: number[], rnd = Math.random): Item[] {
  const all = (drills[theme] ?? []).map((d, i) => ({ theme, i, d })).filter((x) => reserved(x.i) === exam)
  const mix = <T>(l: T[]) => l.map((x) => [rnd(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  const chosen = [...mix(all.filter((x) => !seen.includes(x.i))), ...mix(all.filter((x) => seen.includes(x.i)))].slice(0, n)
  // no treino, do mais fácil ao mais difícil; na prova, fora de ordem
  return exam ? chosen : chosen.sort((a, b) => a.i - b.i)
}
/** Rodada misturada: um tema por posição, sem repetir enquanto houver outros. */
export function pickMixed(drills: Drills, themes: string[], n: number, finals: Finals, rnd = Math.random): Item[] {
  const order = themes.map((t) => [rnd(), t] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  if (!order.length) return []
  const out: Item[] = []
  for (let k = 0; out.length < n && k < n * 3; k++) {
    const t = order[k % order.length]
    const x = pick(drills, t, false, 99, finals[t]?.seen ?? [], rnd).filter((y) => !out.some((o) => o.theme === t && o.i === y.i))
    if (x.length) out.push(x[Math.floor(rnd() * x.length)])
  }
  return out
}

/** certo · lento: segue ganho, mas havia mate mais curto · errado: mudou o resultado */
export function gradeMove(d: Drill, uci: string): 'certo' | 'lento' | 'errado' {
  if (d.ok.includes(uci)) return 'certo'
  return d.n && !d.b?.[uci] ? 'lento' : 'errado'
}

export type Stage = 'novo' | 'treinando' | 'dominado' | 'firme'
export const STAGE: Record<Stage, string> = { novo: 'Não começou', treinando: 'Em treino', dominado: 'Passou na prova', firme: 'Lembrou depois' }
export function stageOf(f?: Final): Stage {
  if (!f || (!f.total && !f.played)) return 'novo'
  if (!f.passed) return 'treinando'
  return f.srs?.kept ? 'firme' : 'dominado'
}
export const dueFinals = (f: Finals, now = Date.now()) => Object.entries(f).filter(([id, x]) => x.passed && x.srs && x.srs.due <= now && themeOf(id)).sort((a, b) => a[1].srs!.due - b[1].srs!.due).map(([id]) => id)

export function record(f: Final | undefined, items: { i: number; ok: boolean }[]): Final {
  const x = f ? structuredClone(f) : blank()
  for (const it of items) {
    x.total++
    if (it.ok) x.ok++
    if (!x.seen.includes(it.i)) x.seen.push(it.i)
  }
  return x
}
/** Prova e revisão alimentam o mesmo agendador; só a prova dá o tema como dominado. */
export function closeExam(f: Final | undefined, ok: number, review: boolean, now = Date.now()): Final {
  const x = f ? structuredClone(f) : blank()
  if (review) {
    if (x.passed) x.srs = srsReview(x.srs, ok >= REVIEW_NEED ? 2 : 0, now)
    return x
  }
  x.best = Math.max(x.best, ok)
  if (ok >= EXAM_NEED) {
    x.srs = srsReview(x.srs, 2, now)
    x.passed ??= now
  }
  return x
}

/** Rating aproximado para sugerir a etapa: prova de competências, senão perfil, senão puzzles. */
export function levelGuess(s: { skills?: Record<string, { level: number }>; profile?: { report?: unknown }; puzzle: { rating: number; attempts: number } }): number {
  const k = s.skills?.finais?.level
  if (k) return [900, 1150, 1450, 1700, 1950][k - 1] ?? 900
  const r = (s.profile?.report as { ratings?: { rating: number }[] } | undefined)?.ratings?.map((x) => x.rating) ?? []
  if (r.length) return Math.max(...r)
  return s.puzzle.attempts >= 10 ? s.puzzle.rating : 0
}
export const stepFor = (rating: number): Step => STEPS.find((s) => rating < s.max) ?? STEPS[STEPS.length - 1]
/** Próximo tema: revisão vencida, depois o primeiro sem prova a partir da etapa sugerida, depois os anteriores. */
export function nextTheme(f: Finals, rating: number, now = Date.now()): { theme: Theme; review: boolean } | null {
  const due = dueFinals(f, now)[0]
  if (due) return { theme: themeOf(due)!, review: true }
  const from = STEPS.indexOf(stepFor(rating))
  const t = [...STEPS.slice(from), ...STEPS.slice(0, from)].flatMap((s) => s.themes).find((x) => !f[x.id]?.passed)
  return t ? { theme: t, review: false } : null
}

/** "Gg1g8 Ra7" → setas e círculos */
export const shapesOf = (marks: string): Shape[] => marks.split(' ').filter(Boolean).map((m) => ({ brush: m[0] as Shape['brush'], orig: m.slice(1, 3), dest: m.slice(3, 5) || undefined }) as Shape)

/** Temas do curso que combinam com o material de um final do aluno. */
export function themesFor(fen: string): Theme[] {
  const by = { w: '', b: '' }
  for (const { p } of piecesFromFen(fen)) if (p[1] !== 'K') by[p[0] as 'w' | 'b'] += p[1]
  const norm = (x: string) => [...x].sort().join('')
  const [a, b] = [norm(by.w), norm(by.b)]
  const pawns = (x: string) => x.replace(/[^P]/g, '').length
  const pcs = (x: string) => x.replace(/P/g, '')
  const [pa, pb] = [pcs(a), pcs(b)]
  const pair = [pa, pb].sort().join('v')
  const n = [pawns(a), pawns(b)].sort().join('')
  const ids: string[] = []
  if (!pa && !pb) ids.push(...(n === '01' ? ['oposicao', 'casas-chave', 'peao-torre'] : n === '02' ? ['dois-peoes'] : n === '11' ? ['bloqueados', 'corrida'] : ['passado-distante', 'corrida']))
  else if (pair === 'RvR') ids.push('philidor', 'lucena', 'rei-cortado', 'torre-frente')
  else if (pair === 'BvB') {
    const c = piecesFromFen(fen).filter((x) => x.p[1] === 'B').map((x) => (x.sq.charCodeAt(0) + +x.sq[1]) % 2)
    ids.push(c[0] === c[1] ? 'bispos-iguais' : 'bispos-opostos')
  } else if (pair === 'vR') ids.push('torre-peao', 'peoes-torre')
  else if (pair === 'vB' || pair === 'vN') ids.push('peca-peao', ...(pair === 'vB' ? ['bispo-errado'] : []))
  else if (pair === 'vQ') ids.push('dama-peao')
  else if (pair === 'BvR' || pair === 'NvR') ids.push('torre-peca')
  return ids.map((i) => themeOf(i)!)
}

/** Posições para jogar até o fim: as escolhidas do tema e as mais difíceis do treino que não estão perdidas. */
export function playList(drills: Drills, t: Theme): { fen: string; v: Verdict }[] {
  const own = (t.play ?? []).map((fen) => ({ fen, v: RESULT[(table as Record<string, Drill['r']>)[fen]] }))
  const more = (drills[t.id] ?? []).filter((d, i) => !reserved(i) && d.r !== 'd' && (d.ok.length > 0)).map((d) => ({ fen: d.f, v: RESULT[d.r] }))
  const goal = t.kind === 'Mates' ? more.slice(-4) : more.filter((_, i) => i % Math.max(1, Math.floor(more.length / 4)) === 0)
  return [...own, ...goal.reverse()].slice(0, 5)
}
/** O final está resolvido na prática: promoção garantida ou rei sozinho contra dama ou torre. */
export function decided(start: string, fen: string, me: 'w' | 'b'): boolean {
  const has = (f: string, p: string) => piecesFromFen(f).filter((x) => x.p === p).length
  const opp = me === 'w' ? 'b' : 'w'
  const bare = piecesFromFen(fen).filter((x) => x.p[0] === opp).length === 1
  return has(fen, me + 'Q') > has(start, me + 'Q') || (bare && has(fen, me + 'Q') + has(fen, me + 'R') > 0)
}
export const moverName = (fen: string) => (turnOf(fen) === 'w' ? 'brancas' : 'pretas')
