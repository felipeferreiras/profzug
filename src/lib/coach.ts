/** Diagnósticos do Treinador, calculados a partir dos registros de partidas. Sem motor e sem tela. */
import { ERR, type GameRecord, type MyMove, type ErrorRec, type ThreatKind, type Defence } from './record'
import { STRUCTURES } from './structure'
import { safeChess, sanPt, type Color } from './chessutil'
import type { TrainLog } from './store'

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const r1 = (n: number) => Math.round(n * 10) / 10
/** Número com vírgula decimal. */
export const br = (n: number) => String(n).replace('.', ',')
export const pctOf = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const points = (g: { result: string }) => (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0)
export interface Spot { game: GameRecord; move: MyMove }
export const spots = (games: GameRecord[]): Spot[] => games.flatMap((game) => game.my.map((move) => ({ game, move })))

/* ───────────── 1. erros recorrentes ───────────── */
export const PATTERNS: Record<string, { label: string; tip: string; route: string }> = {
  solta: { label: 'Deixar peça sem defesa', tip: 'Antes de soltar o lance, pergunte: que peça minha ficou sem defesa?', route: '#/taticas/penduradas' },
  troca: { label: 'Permitir captura por peça menor', tip: 'Veja o que cada peão e peça leve do adversário ataca antes de mover a dama ou as torres.', route: '#/taticas/penduradas' },
  garfo: { label: 'Levar garfo', tip: 'Procure casas de onde uma peça dele ataca duas suas, sobretudo cavalos e xeques.', route: '#/taticas/trilha' },
  cravada: { label: 'Levar cravada ou espeto', tip: 'Evite alinhar rei e dama, ou dama e torre, na mesma linha aberta.', route: '#/taticas/trilha' },
  'mate-sofrido': { label: 'Permitir mate', tip: 'Todo lance do adversário: há xeque? Meu rei tem casa de fuga?', route: '#/taticas/trilha' },
  'mate-perdido': { label: 'Deixar passar mate', tip: 'Olhe todos os xeques antes de qualquer outro lance.', route: '#/taticas/trilha' },
  chance: { label: 'Não punir o erro do adversário', tip: 'Depois de cada lance dele, pergunte: o que ficou pior ou sem defesa?', route: '#/taticas/trilha' },
  material: { label: 'Perder material em sequência', tip: 'Calcule a linha até não haver mais capturas nem xeques.', route: '#/treinador/calculo' },
  'posicional-abertura': { label: 'Piorar a posição na abertura', tip: 'Desenvolva, faça o roque e só então ataque.', route: '#/treinador/repertorio' },
  'posicional-meio-jogo': { label: 'Piorar a posição no meio-jogo', tip: 'Melhore sua pior peça antes de começar uma ação.', route: '#/estrategia' },
  'posicional-final': { label: 'Piorar a posição no final', tip: 'Ative o rei e conte os tempos dos peões.', route: '#/finais' },
}
export function patternOf(e: ErrorRec, phase: MyMove['phase']): string {
  if (e.motif === 'mate') return e.kind === 'sofrido' ? 'mate-sofrido' : 'mate-perdido'
  if (e.kind === 'chance') return 'chance'
  if (e.motif === 'peca-solta') return 'solta'
  if (e.motif === 'troca-ruim') return 'troca'
  if (e.motif === 'posicional') return 'posicional-' + phase
  return e.motif
}
export interface Pattern { id: string; spots: Spot[]; games: number; openings: number; cost: number; when: string[] }

const PIECE: Record<string, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama' }
type Trait = [string, (s: Spot) => boolean]
const TRAITS: Trait[] = [
  ['com menos de 10% do relógio', ({ game, move }) => move.left !== undefined && move.left < game.initial * 0.1],
  ['em lances jogados em até 2 segundos, com relógio sobrando', ({ game, move }) => move.t !== undefined && move.t <= 2 && move.left! > game.initial * 0.3],
  ['ignorando uma ameaça que já existia', ({ move }) => move.threat?.o === 'ignorada'],
  ['quando você já estava melhor', ({ move }) => move.wp >= 70],
  ['quando você já estava pior', ({ move }) => move.wp <= 30],
  ['na abertura', ({ move }) => move.phase === 'abertura'],
  ['no meio-jogo', ({ move }) => move.phase === 'meio-jogo'],
  ['no final', ({ move }) => move.phase === 'final'],
  ['de brancas', ({ game }) => game.color === 'w'],
  ['de pretas', ({ game }) => game.color === 'b'],
]

/** Recorrente = o mesmo tipo de erro em pelo menos 3 partidas. */
export function patterns(games: GameRecord[], min = 3): Pattern[] {
  const all = spots(games)
  const by = new Map<string, Spot[]>()
  for (const s of all) if (s.move.err) {
    const id = patternOf(s.move.err, s.move.phase)
    by.set(id, [...(by.get(id) ?? []), s])
  }
  const base = TRAITS.map(([, f]) => all.filter(f).length / Math.max(1, all.length))
  return [...by].map(([id, list]) => {
    const n = new Set(list.map((s) => s.game.key)).size
    // só cita uma circunstância se ela aparece em metade dos casos e bem mais do que no geral
    const when = TRAITS.map(([label, f], i) => ({ label, share: list.filter(f).length / list.length, base: base[i], phase: / (abertura|meio-jogo|final)$/.test(label) }))
      .filter((t) => t.share * list.length >= 4 && t.share >= 0.5 && t.share >= t.base * 1.4 && !(t.phase && id.startsWith('posicional')))
      .sort((a, b) => b.share / b.base - a.share / a.base)
      .slice(0, 2)
      .map((t) => `${Math.round(t.share * 100)}% ${t.label}`)
    const pieces = list.map((s) => s.move.err!.piece).filter((p): p is string => !!p)
    if (id === 'solta' && pieces.length >= 4) {
      const count = (t: string) => pieces.filter((p) => p === t).length
      const top = [...new Set(pieces)].sort((x, y) => count(y) - count(x))[0]
      if (count(top) / pieces.length >= 0.4) when.unshift(`${pctOf(count(top), pieces.length)}% com ${PIECE[top]}`)
    }
    return { id, spots: list, games: n, openings: new Set(list.map((s) => s.game.family)).size, cost: Math.round(list.reduce((x, s) => x + s.move.loss, 0)), when }
    // concretos primeiro: "piorar a posição" é frequente, mas é o mais difícil de treinar diretamente
  }).filter((p) => p.games >= min && PATTERNS[p.id])
    .sort((a, b) => Number(a.id.startsWith('posicional')) - Number(b.id.startsWith('posicional')) || b.games - a.games || b.cost - a.cost)
}

/* ───────────── 2. repertório pessoal ───────────── */
export interface RepEdge { san: string; to: string; mine: boolean; n: number; pts: number; loss: number[]; url: string; family: string }
export interface RepNode { key: string; fen: string; n: number; pts: number; edges: Map<string, RepEdge> }
export interface RepGame { color: Color; result: string; moves: string[]; url: string; family: string; losses?: Map<number, number> }
const posKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

/** Junta transposições: a mesma posição é o mesmo nó, venha de onde vier. */
export function repertoire(games: RepGame[], color: Color, plies = 24): { root: string; nodes: Map<string, RepNode> } {
  const nodes = new Map<string, RepNode>()
  const node = (fen: string) => {
    const key = posKey(fen)
    let n = nodes.get(key)
    if (!n) nodes.set(key, (n = { key, fen, n: 0, pts: 0, edges: new Map() }))
    return n
  }
  const root = node(safeChess().fen())
  for (const g of games) {
    if (g.color !== color) continue
    const ch = safeChess()
    let cur = root
    const pts = points(g)
    const seen = new Set<string>()
    const visit = (n: RepNode) => {
      if (seen.has(n.key)) return
      seen.add(n.key)
      n.n++
      n.pts += pts
    }
    visit(cur)
    for (let i = 0; i < Math.min(plies, g.moves.length); i++) {
      let san: string
      try {
        san = ch.move(g.moves[i]).san
      } catch {
        break
      }
      const next = node(ch.fen())
      let e = cur.edges.get(san)
      if (!e) cur.edges.set(san, (e = { san, to: next.key, mine: (i % 2 === 0) === (color === 'w'), n: 0, pts: 0, loss: [], url: g.url, family: g.family }))
      e.n++
      e.pts += pts
      const l = g.losses?.get(i + 1)
      if (l !== undefined) e.loss.push(l)
      visit(next)
      cur = next
    }
  }
  return { root: root.key, nodes }
}
export interface Break { path: string[]; san: string; fen: string; n: number; score: number; loss: number | null; /** partidas analisadas que entraram na média da perda; `n` conta todas */ lossN: number; family: string; kind: 'lance' | 'resultado' | 'aposta'; url: string }

/** Em cada variante, o PRIMEIRO lance do aluno em que o problema começa. `inside`: partidas de uma abertura só, em que o lance único não tem com o que comparar. */
export function breaks(rep: ReturnType<typeof repertoire>, inside = false): Break[] {
  const out: Break[] = []
  const seen = new Set<string>()
  const walk = (key: string, path: string[]) => {
    if (seen.has(key)) return
    seen.add(key)
    const node = rep.nodes.get(key)!
    for (const e of [...node.edges.values()].sort((a, b) => b.n - a.n)) {
      if (e.n < 2) continue
      if (e.mine) {
        const loss = e.loss.length >= 2 ? r1(mean(e.loss)) : null
        const score = pctOf(e.pts, e.n)
        const item = { path, san: e.san, fen: node.fen, n: e.n, score, loss, lossN: e.loss.length, family: e.family, url: e.url }
        if (loss !== null && loss >= 6 && e.n >= 5 && score >= 50) {
          // gambito ou aposta que rende: avisa e continua procurando mais adiante
          out.push({ ...item, kind: 'aposta' })
          walk(e.to, [...path, e.san])
          continue
        }
        if (loss !== null && loss >= 6) {
          out.push({ ...item, kind: 'lance' })
          continue
        }
        // o lance é aceitável, mas a partir daqui os resultados despencam em relação à posição anterior
        const rest = node.n - e.n
        const restScore = rest ? pctOf(node.pts - e.pts, rest) : inside ? score : 50
        if (e.n >= 5 && score <= 35 && restScore - score >= 15) {
          out.push({ ...item, kind: 'resultado' })
          continue
        }
      }
      walk(e.to, [...path, e.san])
    }
  }
  walk(rep.root, [])
  return out.sort((a, b) => Number(a.kind === 'aposta') - Number(b.kind === 'aposta') || b.n * (100 - b.score) - a.n * (100 - a.score))
}
/** A perda vem só das partidas analisadas lance a lance; o aproveitamento, de todas. O texto não mistura as duas contas. */
export function lossText(x: { loss: number; lossN: number; n: number; score: number }): string {
  const all = `${x.n} ${x.n === 1 ? 'partida passou' : 'partidas passaram'} por aqui, com ${x.score}% de aproveitamento`
  return x.lossN >= x.n ? `custa em média ${br(x.loss)} pontos de chance de vitória. ${all}, todas analisadas lance a lance.`
    : `custa em média ${br(x.loss)} pontos de chance de vitória, medidos em ${x.lossN} ${x.lossN === 1 ? 'partida analisada' : 'partidas analisadas'} lance a lance. ${all}; nas outras ${x.n - x.lossN}, só o resultado é conhecido.${x.lossN < 5 ? ' Ainda é um indício.' : ''}`
}
export const lineText = (sans: string[]) => sans.map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + sanPt(s)).join(' ')

/* ───────────── 3. ameaças ignoradas ───────────── */
export const THREATS: Record<ThreatKind, string> = {
  mate: 'Ameaça de mate', 'peca-solta': 'Captura de peça sem defesa', 'troca-ruim': 'Captura por peça de menor valor', garfo: 'Garfo', cravada: 'Cravada ou espeto', material: 'Ganho de material em sequência',
}
export const DEFENCES: Record<Defence, string> = { capturar: 'Capturar a peça que ameaçava', mover: 'Tirar a peça atacada', proteger: 'Proteger a peça atacada', outra: 'Bloquear ou contra-atacar' }
export function threatReport(games: GameRecord[]) {
  const all = spots(games).filter((s) => s.move.threat)
  const by = (k: string) => all.filter((s) => s.move.threat!.o === k)
  const wasted = [...by('ignorada'), ...by('mal')]
  const kinds = (Object.keys(THREATS) as ThreatKind[]).map((k) => {
    const l = all.filter((s) => s.move.threat!.k === k)
    return { k, n: l.length, ignored: l.filter((s) => s.move.threat!.o === 'ignorada').length, wrong: l.filter((s) => s.move.threat!.o === 'mal').length }
  }).filter((x) => x.n)
  const defences = (Object.keys(DEFENCES) as Defence[]).map((d) => ({ d, n: wasted.filter((s) => s.move.threat!.d === d).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
  return { total: all.length, ok: by('ok').length, ignored: by('ignorada'), wrong: by('mal'), kinds, defences }
}

/* ───────────── 5. estruturas de peões ───────────── */
/** Uma partida conta se a estrutura durou pelo menos 5 lances do aluno depois da abertura. */
export function structureReport(games: GameRecord[]) {
  const overall = mean(spots(games).filter((s) => s.move.phase !== 'abertura').map((s) => s.move.loss))
  const rows = STRUCTURES.map((s, i) => {
    const inIt = games.map((g) => ({ g, my: g.my.filter((m) => m.phase !== 'abertura' && m.st & (1 << i)) })).filter((x) => x.my.length >= 5)
    const loss = mean(inIt.flatMap((x) => x.my.map((m) => m.loss)))
    return { ...s, games: inIt.length, score: pctOf(inIt.reduce((x, y) => x + points(y.g), 0), inIt.length), loss: r1(loss), errors: r1((inIt.flatMap((x) => x.my).filter((m) => m.loss >= ERR).length / Math.max(1, inIt.flatMap((x) => x.my).length)) * 100) }
  }).filter((r) => r.games)
  return { overall: r1(overall), score: pctOf(games.reduce((x, g) => x + points(g), 0), games.length), rows: rows.sort((a, b) => b.games - a.games) }
}

/* ───────────── 6. trocas ───────────── */
const PLURAL: Record<string, string> = { p: 'peões', n: 'cavalos', b: 'bispos', r: 'torres', q: 'damas' }
export function tradeName(t: string): string {
  if (t[0] === t[1]) return `Troca de ${PLURAL[t[0]]}`
  return `Seu ${PIECE[t[0]]} por ${PIECE[t[1]]}`.replace('Seu torre', 'Sua torre').replace('Seu dama', 'Sua dama')
}
export function tradeReport(games: GameRecord[]) {
  const all = spots(games)
  const done = all.filter((s) => s.move.trade)
  const avoided = all.filter((s) => s.move.avoided)
  const names = [...new Set([...done.map((s) => s.move.trade!), ...avoided.map((s) => s.move.avoided!)])]
  const rows = names.map((t) => {
    const l = done.filter((s) => s.move.trade === t)
    return { t, n: l.length, good: l.filter((s) => s.move.loss < 2).length, bad: l.filter((s) => s.move.loss >= 5), loss: r1(mean(l.map((s) => s.move.loss))), avoided: avoided.filter((s) => s.move.avoided === t) }
  }).sort((a, b) => b.n + b.avoided.length - a.n - a.avoided.length)
  const when = ([['Com material a mais', (m: number) => m >= 2], ['Material igual', (m: number) => Math.abs(m) < 2], ['Com material a menos', (m: number) => m <= -2]] as const).map(([label, f]) => {
    const l = done.filter((s) => f(s.move.mat))
    return { label, n: l.length, bad: l.filter((s) => s.move.loss >= 5).length }
  })
  return { total: done.length, good: done.filter((s) => s.move.loss < 2).length, bad: done.filter((s) => s.move.loss >= 5).length, avoided: avoided.length, rows, when }
}

/* ───────────── 7. decisões críticas ───────────── */
/** Tempos em % do tempo inicial, para juntar blitz e rápidas na mesma conta. */
export function criticalReport(games: GameRecord[]) {
  const all = spots(games).filter((s) => s.move.phase !== 'abertura' || s.move.crit)
  const share = (s: Spot) => (s.move.t! / s.game.initial) * 100
  const timed = all.filter((s) => s.move.t !== undefined)
  const crit = all.filter((s) => s.move.crit)
  const tCrit = timed.filter((s) => s.move.crit)
  const tRest = timed.filter((s) => !s.move.crit)
  const avgCrit = mean(tCrit.map(share))
  const avgRest = mean(tRest.map(share))
  const miss = (l: Spot[]) => pctOf(l.filter((s) => s.move.loss >= ERR).length, l.length)
  const fast = tCrit.filter((s) => share(s) < avgRest)
  const slow = tCrit.filter((s) => share(s) >= avgRest)
  return {
    total: crit.length, missed: crit.filter((s) => s.move.loss >= ERR), missRate: miss(crit), timed: tCrit.length,
    avgCrit: r1(avgCrit), avgRest: r1(avgRest), ratio: avgRest ? r1(avgCrit / avgRest) : 0,
    kinds: ([['Defender uma posição pior', (w: number) => w < 40], ['Decidir uma posição equilibrada', (w: number) => w >= 40 && w <= 65], ['Converter uma vantagem', (w: number) => w > 65]] as const).map(([label, f]) => {
      const l = crit.filter((s) => f(s.move.wp))
      return { label, n: l.length, miss: miss(l) }
    }),
    hits: crit.filter((s) => s.move.loss < 2),
    fast: { n: fast.length, miss: miss(fast) }, slow: { n: slow.length, miss: miss(slow) },
  }
}

/* ───────────── 8. métricas comparáveis ───────────── */
export const METRICS = [
  { id: 'abertura', label: 'Abertura', unit: 'pontos perdidos por lance', low: true },
  { id: 'meio', label: 'Meio-jogo', unit: 'pontos perdidos por lance', low: true },
  { id: 'final', label: 'Final', unit: 'pontos perdidos por lance', low: true },
  { id: 'erros', label: 'Erros', unit: 'erros a cada 100 lances', low: true },
  { id: 'soltas', label: 'Peças sem defesa', unit: 'a cada 100 lances', low: true },
  { id: 'ameacas', label: 'Ameaças resolvidas', unit: '% das ameaças', low: false },
  { id: 'criticas', label: 'Decisões críticas', unit: '% acertadas', low: false },
] as const
export type MetricId = (typeof METRICS)[number]['id']
export type Metrics = Record<MetricId, { v: number; n: number; lo?: number; hi?: number }>
/** Mínimo de observações para uma métrica valer. */
export const MIN_N: Record<MetricId, number> = { abertura: 80, meio: 80, final: 60, erros: 200, soltas: 200, ameacas: 15, criticas: 15 }
export function metrics(games: GameRecord[]): Metrics {
  const m = games.flatMap((g) => g.my)
  const phase = (p: string) => m.filter((x) => x.phase === p).map((x) => x.loss)
  const avg = (a: number[]) => ({ v: Math.round(mean(a) * 100) / 100, n: a.length })
  const rate = (l: MyMove[], f: (x: MyMove) => boolean) => ({ v: l.length ? r1((l.filter(f).length / l.length) * 100) : 0, n: l.length })
  return {
    abertura: avg(phase('abertura')), meio: avg(phase('meio-jogo')), final: avg(phase('final')),
    erros: rate(m, (x) => x.loss >= ERR),
    soltas: rate(m, (x) => !!x.err && patternOf(x.err, x.phase) === 'solta'),
    ameacas: rate(m.filter((x) => x.threat), (x) => x.threat!.o === 'ok'),
    criticas: rate(m.filter((x) => x.crit === 1), (x) => x.loss < ERR),
  }
}
export interface Band { min: number; max: number; games: number; m: Metrics }
/** A métrica melhora a cada faixa? Se não, ela não serve para dizer "joga como". */
export const separates = (bands: Band[], id: MetricId, low: boolean) => bands.length > 1 && bands.every((b, i) => !i || (low ? b.m[id].v <= bands[i - 1].m[id].v : b.m[id].v >= bands[i - 1].m[id].v))
/** Faixa cujo valor típico está mais perto do aluno. */
export const closest = (bands: Band[], id: MetricId, v: number): Band => bands.reduce((a, b) => (Math.abs(b.m[id].v - v) < Math.abs(a.m[id].v - v) ? b : a))

/* ───────────── 10. memória de aprendizado ───────────── */
export const NEED = 10
export type Learned = 'sem-treino' | 'aguardando' | 'caiu' | 'zerou' | 'igual' | 'subiu'
export interface Learning { status: Learned; since?: number; sessions: number; before: { games: number; n: number; rate: number }; after: { games: number; n: number; rate: number } }

/** P(X ≤ k) numa binomial(n, p). */
export function binomTail(k: number, n: number, p: number): number {
  let term = (1 - p) ** n
  let sum = term
  for (let i = 1; i <= k; i++) {
    term *= ((n - i + 1) / i) * (p / (1 - p))
    sum += term
  }
  return Math.min(1, sum)
}
/**
 * Compara a frequência do erro nas partidas de antes e de depois do primeiro treino.
 * Só diz que caiu ou subiu se o acaso explicaria a diferença em menos de 10% das vezes.
 */
export function learning(games: GameRecord[], logs: TrainLog[], id: string): Learning {
  const mine = logs.filter((l) => l.p === id)
  const side = (l: GameRecord[]) => {
    const moves = l.reduce((x, g) => x + g.my.length, 0)
    const n = l.reduce((x, g) => x + g.my.filter((m) => m.err && patternOf(m.err, m.phase) === id).length, 0)
    return { games: l.length, moves, n, rate: moves ? r1((n / moves) * 100) : 0 }
  }
  if (!mine.length) {
    const b = side(games)
    return { status: 'sem-treino', sessions: 0, before: b, after: side([]) }
  }
  const since = Math.min(...mine.map((l) => l.at))
  const before = side(games.filter((g) => g.date < since))
  const after = side(games.filter((g) => g.date >= since))
  const out = { since, sessions: mine.length, before, after }
  if (after.games < NEED || !before.moves) return { ...out, status: 'aguardando' }
  const total = before.n + after.n
  const p = after.moves / (before.moves + after.moves)
  if (total && binomTail(after.n, total, p) < 0.1) return { ...out, status: after.n === 0 ? 'zerou' : 'caiu' }
  if (total && binomTail(before.n, total, 1 - p) < 0.1) return { ...out, status: 'subiu' }
  return { ...out, status: 'igual' }
}
