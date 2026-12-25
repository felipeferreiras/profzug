/** Curso de finais: exercícios conferidos por tabela, correção, prova e revisão espaçada. */
import links from '../data/finais-ligacoes.json'
import table from '../data/finais-tabela.json'
import { STEPS, THEMES, type Step, type Theme } from '../data/finais-temas'
import { piecesFromFen, safeChess, turnOf } from './chessutil'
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
  /** posições diferentes jogadas até o fim, na primeira tentativa: [posição, sem ajuda] */
  runs?: [string, 0 | 1][]
  /** errou a revisão: só este tema volta a ser estudado */
  reopen?: number
}
export type Finals = Record<string, Final>
/** Andamento por etapa: a prova que fecha cada uma e a escolha do aluno. */
export interface FinalsCourse {
  /** rating informado pelo aluno; vale mais que a estimativa */
  level?: number
  /** etapa acima do nível que o aluno decidiu estudar */
  ahead?: string
  /** rating que serve de referência: site e ritmo, como "lichess:rapid" */
  ref?: string
  /** mates básicos executados do começo ao fim, sem ajuda */
  exec?: Record<string, { tries: number; ok?: number; /** o que deu errado na última tentativa */ why?: string }>
  steps: Record<string, { tries: number; best: number; passed?: number; /** temas errados na última prova, ainda não refeitos */ miss: string[] }>
}
/** Duas posições quase iguais com resultados diferentes. r do ponto de vista das brancas: b ganham · e empate · p pretas ganham. */
export interface Pair { a: { f: string; r: 'b' | 'e' | 'p'; l: string[] }; b: { f: string; r: 'b' | 'e' | 'p'; l: string[] }; w: string }
export const RESULT: Record<Drill['r'], Verdict> = { v: 'vitória', e: 'empate', d: 'derrota' }

export const TRAIN_N = 6
export const EXAM_N = 8
export const EXAM_NEED = 6
export const REVIEW_N = 5
export const REVIEW_NEED = 4
/** Prova da etapa: temas misturados, sem dizer qual. */
export const STEP_N = 10
export const STEP_NEED = 8
/* Concluir não é dominar. Estes números são do projeto e podem mudar; não vêm do livro. */
export const EXAM_MASTER = 7
export const STEP_MASTER = 9
export const RUNS = 5
export const RUNS_NEED = 4
/** Mates que a pessoa precisa executar sem erro para dominar a primeira etapa. */
export const EXEC = ['dama', 'torre', 'duas-torres', 'afogamento'] as const
export type ExecId = (typeof EXEC)[number]

let cache: Promise<Drills> | null = null
export const loadDrills = () => (cache ??= import('../data/finais.json').then((m) => m.default as unknown as Drills, (e) => { cache = null; throw e }))

let pairCache: Promise<Record<string, Pair[]>> | null = null
let sameCache: Promise<Record<string, Pair[]>> | null = null
/** Pares em que o detalhe muda e o resultado não. */
export const loadSame = () => (sameCache ??= import('../data/finais-iguais.json').then((m) => m.default as unknown as Record<string, Pair[]>, (e) => { sameCache = null; throw e }))
export const loadPairs = () => (pairCache ??= import('../data/finais-pares.json').then((m) => m.default as unknown as Record<string, Pair[]>, (e) => { pairCache = null; throw e }))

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
export function pickMixed(drills: Drills, themes: string[], n: number, finals: Finals, rnd = Math.random, exam = false): Item[] {
  const order = themes.map((t) => [rnd(), t] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  if (!order.length) return []
  const out: Item[] = []
  for (let k = 0; out.length < n && k < n * 3; k++) {
    const t = order[k % order.length]
    const x = pick(drills, t, exam, 99, finals[t]?.seen ?? [], rnd).filter((y) => !out.some((o) => o.theme === t && o.i === y.i))
    if (x.length) out.push(x[Math.floor(rnd() * x.length)])
  }
  return out
}

/** certo · lento: segue ganho, mas havia mate mais curto · errado: mudou o resultado */
export function gradeMove(d: Drill, uci: string): 'certo' | 'lento' | 'errado' {
  if (d.ok.includes(uci)) return 'certo'
  return d.n && !d.b?.[uci] ? 'lento' : 'errado'
}

export type Stage = 'novo' | 'treinando' | 'passou' | 'rever' | 'dominado' | 'firme'
export const STAGE: Record<Stage, string> = { novo: 'Não começou', treinando: 'Em treino', passou: 'Prova concluída', rever: 'Precisa rever', dominado: 'Dominado', firme: 'Dominado e lembrado' }
/** As últimas posições diferentes jogadas até o fim: quantas saíram sem ajuda. */
export const runsOf = (f?: Final) => { const l = (f?.runs ?? []).slice(-RUNS); return { n: l.length, ok: l.filter((x) => x[1]).length } }
/** Só a primeira tentativa em cada posição recente conta; repetir a mesma não prova nada novo. */
export function addRun(f: Final | undefined, fen: string, ok: boolean): Final {
  const x = f ? structuredClone(f) : blank()
  const key = fen.split(' ').slice(0, 2).join(' ')
  const runs = x.runs ?? []
  if (runs.slice(-RUNS).some((r) => r[0] === key)) return x
  x.runs = [...runs.filter((r) => r[0] !== key), [key, ok ? 1 : 0] as [string, 0 | 1]].slice(-30)
  return x
}
/** Domina quem foi bem na prova e executou posições diferentes sem ajuda. */
export const masters = (f?: Final) => { const r = runsOf(f); return !!f?.passed && f.best >= EXAM_MASTER && r.n >= RUNS && r.ok >= RUNS_NEED }
export type StepStage = 'aberta' | 'concluida' | 'dominada'
export const execLeft = (c: FinalsCourse) => EXEC.filter((id) => !c.exec?.[id]?.ok)
export function stepStage(c: FinalsCourse, id: string, f: Finals = {}): StepStage {
  const st = c.steps[id]
  if (!st?.passed) return 'aberta'
  if (st.best < STEP_MASTER) return 'concluida'
  // tema que entrou no curso depois da prova não tira o que a pessoa já conquistou
  const all = id === 'mates' ? !execLeft(c).length : required(STEPS.find((s) => s.id === id)!).filter((t) => !t.since || t.since <= st.passed!).every((t) => masters(f[t.id]))
  return all ? 'dominada' : 'concluida'
}
/** Registra uma execução de mate. Errar uma não apaga as outras já feitas. */
export function closeExec(c: FinalsCourse, id: ExecId, ok: boolean, why = '', now = Date.now()): FinalsCourse {
  const old = c.exec?.[id] ?? { tries: 0 }
  return { ...c, exec: { ...c.exec, [id]: ok ? { tries: old.tries + 1, ok: old.ok ?? now } : { ...old, tries: old.tries + 1, why } } }
}
/** Posição nova para executar um mate: peças sorteadas, sem captura nem afogamento de saída. */
export function execPosition(drills: Drills, id: ExecId, avoid: string[] = [], rnd = Math.random): string {
  if (id === 'afogamento') {
    const l = (drills.afogamento ?? []).filter((d, i) => !reserved(i) && !avoid.includes(d.f))
    return l[Math.floor(rnd() * l.length)].f
  }
  const men = ['k', 'K', ...(id === 'dama' ? ['Q'] : id === 'torre' ? ['R'] : ['R', 'R'])]
  for (;;) {
    const at = men.map(() => Math.floor(rnd() * 64))
    const xy = at.map((s) => [s % 8, s >> 3])
    // o rei adversário começa longe da borda, para o mate precisar de técnica
    if (new Set(at).size < at.length || xy[0].some((v) => v < 2 || v > 5)) continue
    const far = (i: number) => Math.max(Math.abs(xy[0][0] - xy[i][0]), Math.abs(xy[0][1] - xy[i][1]))
    if (xy.some((_, i) => i > 0 && far(i) < 2)) continue
    const g = Array.from({ length: 8 }, () => Array<string>(8).fill('1'))
    xy.forEach(([x, y], i) => { g[y][x] = men[i] })
    const fen = g.map((r) => r.join('').replace(/1+/g, (m) => String(m.length))).join('/') + ' w - - 0 1'
    // quem defende não pode estar em xeque com a vez das brancas
    if (avoid.includes(fen) || safeChess(fen.replace(' w ', ' b ')).isCheck()) continue
    return fen
  }
}
export function stageOf(f?: Final): Stage {
  if (!f || (!f.total && !f.played)) return 'novo'
  if (!f.passed) return 'treinando'
  if (f.reopen) return 'rever'
  return !masters(f) ? 'passou' : f.srs?.kept ? 'firme' : 'dominado'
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
    if (x.passed) {
      x.srs = srsReview(x.srs, ok >= REVIEW_NEED ? 2 : 0, now)
      x.reopen = ok >= REVIEW_NEED ? undefined : now
    }
    return x
  }
  x.best = Math.max(x.best, ok)
  if (ok >= EXAM_NEED) {
    x.srs = srsReview(x.srs, 2, now)
    x.passed ??= now
    x.reopen = undefined
  }
  return x
}

export interface Ref { key: string; site: string; tc: string; rating: number; games: number }
/** Ratings do Raio-X que podem servir de referência. Cada um é de um site e de um ritmo: nunca são somados nem misturados. */
export function ratingRefs(s: { profile?: { report?: unknown } }): Ref[] {
  const rep = s.profile?.report as { ratings?: { site?: string; rating: number; tc?: string }[]; games?: { site: string; timeClass: string }[] } | undefined
  const slow = ['bullet', 'daily', 'blitz', 'classical', 'rapid']
  return (rep?.ratings ?? []).filter((x) => x.tc !== 'puzzle' && x.rating > 0).map((x) => ({
    key: `${x.site ?? ''}:${x.tc ?? ''}`, site: x.site ?? '', tc: x.tc ?? '', rating: x.rating, games: (rep?.games ?? []).filter((g) => g.site === x.site && g.timeClass === x.tc).length,
  })).sort((a, b) => b.games - a.games || slow.indexOf(b.tc) - slow.indexOf(a.tc))
}
/** O escolhido pelo aluno; senão, o do ritmo em que ele mais joga. */
export const ratingRef = (s: { finalsCourse?: { ref?: string }; profile?: { report?: unknown } }): Ref | undefined => { const l = ratingRefs(s); return l.find((x) => x.key === s.finalsCourse?.ref) ?? l[0] }
/** Rating aproximado: o que o aluno informou, senão prova de competências, senão perfil, senão puzzles. */
export function levelGuess(s: { finalsCourse?: { level?: number; ref?: string }; skills?: Record<string, { level: number }>; profile?: { report?: unknown }; puzzle: { rating: number; attempts: number } }): number {
  if (s.finalsCourse?.level) return s.finalsCourse.level
  const k = s.skills?.finais?.level
  if (k) return [900, 1150, 1450, 1700, 1950][k - 1] ?? 900
  const r = ratingRef(s)
  if (r) return r.rating
  return s.puzzle.attempts >= 10 ? s.puzzle.rating : 0
}
export const stepFor = (rating: number): Step => STEPS.find((s) => rating < s.max) ?? STEPS[STEPS.length - 1]

/* O método: de baixo para cima, sem pular etapa, até a do seu nível ou no máximo uma acima. Depois, parar e treinar o resto. */
export const required = (s: Step): Theme[] => s.themes.filter((t) => !t.optional)
export type Next =
  | { kind: 'revisao'; theme: Theme; step: Step }
  | { kind: 'tema'; theme: Theme; step: Step }
  /** sondar: etapa abaixo do nível que o aluno pode provar que já sabe · fechar: temas prontos, falta a prova */
  | { kind: 'sondar'; step: Step }
  | { kind: 'fechar'; step: Step }
  | { kind: 'pausa'; step: Step; up?: Step }
export const LEVELS: [number, string][] = [[900, 'Até 1000'], [1100, '1000 a 1200'], [1300, '1200 a 1400'], [1500, '1400 a 1600'], [1700, '1600 a 1800'], [1900, '1800 a 2000'], [2100, '2000 a 2200'], [2300, 'Acima de 2200']]
export const levelIndex = (rating: number) => STEPS.indexOf(stepFor(rating))
export function nextFinal(f: Finals, c: FinalsCourse, rating: number, now = Date.now()): Next {
  const due = dueFinals(f, now)[0]
  if (due) return { kind: 'revisao', theme: themeOf(due)!, step: stepOf(due) }
  const at = levelIndex(rating)
  const above = STEPS[at + 1]
  const top = above && c.ahead === above.id ? at + 1 : at
  for (let i = 0; i <= top; i++) {
    const step = STEPS[i]
    const st = c.steps[step.id]
    if (st?.passed) continue
    const need = required(step)
    if (!st?.tries && i < at && !need.some((t) => f[t.id]?.total || f[t.id]?.passed)) return { kind: 'sondar', step }
    // depois de uma prova, só o que ela mostrou que falta
    const todo = st?.tries ? need.filter((t) => st.miss.includes(t.id)) : need.filter((t) => !f[t.id]?.passed)
    return todo.length ? { kind: 'tema', theme: todo[0], step } : { kind: 'fechar', step }
  }
  return { kind: 'pausa', step: STEPS[top], up: top === at ? above : undefined }
}
export const stepItems = (drills: Drills, step: Step, f: Finals, rnd = Math.random) => pickMixed(drills, required(step).map((t) => t.id), STEP_N, f, rnd, true)
export function closeStep(c: FinalsCourse, id: string, res: { theme: string; ok: boolean }[], now = Date.now()): FinalsCourse {
  const x = structuredClone(c)
  const ok = res.filter((r) => r.ok).length
  const st = (x.steps[id] ??= { tries: 0, best: 0, miss: [] })
  st.tries++
  st.best = Math.max(st.best, ok)
  st.miss = [...new Set(res.filter((r) => !r.ok).map((r) => r.theme))]
  if (ok >= STEP_NEED) st.passed ??= now
  return x
}
/** Passar na prova de um tema tira ele da lista de pendências da etapa. */
export function clearMiss(c: FinalsCourse, theme: string): FinalsCourse {
  const id = stepOf(theme).id
  const st = c.steps[id]
  return st?.miss.includes(theme) ? { ...c, steps: { ...c.steps, [id]: { ...st, miss: st.miss.filter((x) => x !== theme) } } } : c
}
/** Parte dos finais no tempo que táticas e finais dividem: iniciante treina sobretudo tática. Escolha do projeto. */
export const finalsShare = (rating: number) => (rating < 1000 ? 0.15 : rating < 1400 ? 0.25 : rating < 1600 ? 0.35 : rating < 1800 ? 0.4 : 0.5)
/** Minutos dos dois cursos num dia. O que não cabe em blocos de 5 minutos se acerta ao longo dos dias. */
export function split(minutes: number, rating: number, day: number): { tactics: number; finals: number } {
  const both = Math.max(5, Math.round(minutes / 10 + 0.01) * 5)
  const r = (both / 5) * finalsShare(rating)
  const blocks = Math.floor((day + 1) * r + 1e-6) - Math.floor(day * r + 1e-6)
  return { tactics: both - blocks * 5, finals: blocks * 5 }
}

/** "Gg1g8 Ra7" → setas e círculos */
export const shapesOf = (marks: string): Shape[] => marks.split(' ').filter(Boolean).map((m) => ({ brush: m[0] as Shape['brush'], orig: m.slice(1, 3), dest: m.slice(3, 5) || undefined }) as Shape)

/** Todos os peões na mesma metade do tabuleiro. */
const oneSide = (fen: string) => { const c = piecesFromFen(fen).filter((x) => x.p[1] === 'P').map((x) => x.sq.charCodeAt(0) - 97); return Math.min(...c) >= 3 || Math.max(...c) <= 4 }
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
  if (!pa && !pb) ids.push(...(n === '01' ? ['oposicao', 'casas-chave', 'peao-torre', 'oposicao-distante'] : n === '02' ? ['dois-peoes'] : n === '11' ? ['bloqueados', 'corrida', 'contorno'] : n === '12' ? ['passado-distante', 'triangulacao'] : ['golpe-peao', 'passado-distante', 'corrida']))
  else if (pair === 'RvR') {
    const edge = n === '01' && piecesFromFen(fen).some((x) => x.p[1] === 'P' && 'ah'.includes(x.sq[0]))
    ids.push(...(edge ? ['vancura', 'lucena-torre'] : []), ...(n === '02' ? ['torre-dois-peoes'] : n === '01' ? [] : n === '12' && oneSide(fen) ? ['torres-dois-um'] : ['torres-peao-cada']), 'philidor', 'lucena', 'rei-cortado', 'corte-fileira', 'philidor-imperfeita', 'torre-frente')
  } else if (n === '00' && ['vB', 'vN', 'vNN', 'vBB', 'vBN'].includes(pair)) ids.push('material-minimo')
  else if (n === '00' && (pair === 'vQR' || pair === 'vQQ')) ids.push('dama-torre-escada')
  else if (n === '00' && ['BBvQ', 'BNvQ', 'NNvQ'].includes(pair)) ids.push('fortalezas')
  else if (pair === 'BvQ' || pair === 'NvQ') ids.push('dama-peca')
  else if (pair === 'BvB') {
    const c = piecesFromFen(fen).filter((x) => x.p[1] === 'B').map((x) => (x.sq.charCodeAt(0) + +x.sq[1]) % 2)
    ids.push(c[0] === c[1] ? 'bispos-iguais' : n === '02' ? 'bispos-dois-peoes' : 'bispos-opostos')
  } else if (pair === 'vR') ids.push('torre-peao', 'peoes-torre')
  else if (pair === 'vB' || pair === 'vN') ids.push('peca-peao', ...(pair === 'vB' ? ['bispo-errado'] : []))
  else if (pair === 'vQ') ids.push('dama-peao')
  else if (pair === 'NvN') ids.push('cavalos')
  else if (pair === 'QvQ') ids.push('dama-passado')
  else if (pair === 'QvR') ids.push('dama-torre')
  else if (pair === 'BvR' || pair === 'NvR') ids.push('torre-peca', ...(pair === 'BvR' && n === '01' ? ['fortalezas'] : []))
  return ids.map((i) => themeOf(i)!)
}

/** Caminho conferido na tabela de uma posição de um tema até uma posição conhecida de outro. */
export interface Link { de: string; para: string; f: string; l: string[]; fim: string; r: 'b' | 'e' | 'p' }
export const linksOf = (id: string) => (links as Link[]).filter((x) => x.de === id)

export interface Real { n: number; slips: number; themes: string[]; date: number }
export interface Slips { games: number; slips: number; /** lances conferidos na tabela */ n: number; /** escorregões a cada 100 lances conferidos */ rate: number }
/** Nas partidas do aluno: escorregões por final antes e depois de passar na prova do tema. */
export function transfer(real: Record<string, Real>, f: Finals): { theme: Theme; before: Slips; after: Slips | null }[] {
  const by = new Map<string, Real[]>()
  for (const r of Object.values(real)) if (r.n) for (const t of r.themes) if (themeOf(t)) by.set(t, [...(by.get(t) ?? []), r])
  const sum = (l: Real[]) => { const n = l.reduce((x, r) => x + r.n, 0), slips = l.reduce((x, r) => x + r.slips, 0); return { games: l.length, slips, n, rate: n ? Math.round((1000 * slips) / n) / 10 : 0 } }
  return [...by].map(([id, l]) => {
    const at = f[id]?.passed
    return { theme: themeOf(id)!, before: sum(at ? l.filter((r) => r.date < at) : l), after: at ? sum(l.filter((r) => r.date >= at)) : null }
  }).sort((a, b) => b.before.slips + (b.after?.slips ?? 0) - a.before.slips - (a.after?.slips ?? 0))
}

/** Posições para jogar até o fim: as escolhidas do tema e as mais difíceis do treino que não estão perdidas. */
export function playList(drills: Drills, t: Theme, f?: Final): { fen: string; v: Verdict }[] {
  const own = (t.play ?? []).map((fen) => ({ fen, v: RESULT[(table as Record<string, Drill['r']>)[fen]] }))
  const more = (drills[t.id] ?? []).filter((d, i) => !reserved(i) && d.r !== 'd' && (d.ok.length > 0)).map((d) => ({ fen: d.f, v: RESULT[d.r] }))
  const goal = t.kind === 'Mates' ? more.slice(-4) : more.filter((_, i) => i % Math.max(1, Math.floor(more.length / 4)) === 0)
  // as já jogadas saem da frente: o que conta é resolver posições diferentes
  const old = new Set((f?.runs ?? []).map((r) => r[0]))
  const fresh = (x: { fen: string }) => !old.has(x.fen.split(' ').slice(0, 2).join(' '))
  const rest = more.filter((x) => !goal.includes(x)).reverse()
  const all = [...new Map([...own, ...goal.reverse(), ...rest].map((x) => [x.fen, x])).values()]
  return [...all.filter(fresh), ...all.filter((x) => !fresh(x))].slice(0, RUNS)
}
/** O final está resolvido na prática: promoção garantida ou rei sozinho contra dama ou torre. */
export function decided(start: string, fen: string, me: 'w' | 'b'): boolean {
  const has = (f: string, p: string) => piecesFromFen(f).filter((x) => x.p === p).length
  const opp = me === 'w' ? 'b' : 'w'
  const bare = piecesFromFen(fen).filter((x) => x.p[0] === opp).length === 1
  return has(fen, me + 'Q') > has(start, me + 'Q') || (bare && has(fen, me + 'Q') + has(fen, me + 'R') > 0)
}
export const moverName = (fen: string) => (turnOf(fen) === 'w' ? 'brancas' : 'pretas')
