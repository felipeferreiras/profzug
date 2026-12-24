/** Competências com níveis, e o desafio semanal igual para todos. Tudo sai do banco de puzzles. */
import type { BankPuzzle } from './bank'

export interface Skill { id: string; name: string; what: string; themes: string[]; href: string }
export const SKILLS: Skill[] = [
  { id: 'mate', name: 'Dar mate', what: 'Mates em 1 a 3 lances, corredor e mate abafado.', themes: ['mateEm1', 'mateEm2', 'mateEm3', 'primeiraFileira', 'mateAbafado'], href: '#/taticas' },
  { id: 'material', name: 'Ganhar material', what: 'Garfos, cravadas, espetos, descobertos e peças presas.', themes: ['garfo', 'cravada', 'espeto', 'raioX', 'ataqueDescoberto', 'xequeDescoberto', 'pecaPresa', 'pecaSolta'], href: '#/laboratorio/visao' },
  { id: 'combinar', name: 'Combinar', what: 'Desvio, atração, interferência e sacrifícios.', themes: ['desvio', 'atracao', 'eliminacaoDefensor', 'interferencia', 'liberacao', 'intermediario', 'sacrificio'], href: '#/laboratorio/sacrificios' },
  { id: 'ataque', name: 'Atacar o rei', what: 'Rei exposto e ataque ao roque.', themes: ['ataqueRei', 'reiExposto', 'f2f7'], href: '#/laboratorio/real' },
  { id: 'defesa', name: 'Defender', what: 'Achar o único lance que segura ou iguala.', themes: ['defesa', 'igualar'], href: '#/laboratorio/profilaxia' },
  { id: 'finais', name: 'Jogar finais', what: 'Peões, torres, peças menores e damas.', themes: ['final', 'finalPeoes', 'finalTorres', 'finalBispos', 'finalCavalos', 'finalDamas', 'zugzwang'], href: '#/finais' },
]
/** Nível 1 abaixo de 1000; nível 5 a partir de 1900. */
const CUTS = [1000, 1300, 1600, 1900]
export const LEVEL_TOP = 5
export const bandOf = (rating: number) => 1 + CUTS.filter((c) => rating >= c).length
export const bandName = (b: number) => (b <= 1 ? 'até 1000' : b >= LEVEL_TOP ? '1900 ou mais' : `${CUTS[b - 2]} a ${CUTS[b - 1]}`)

export const EXAM_EACH = 4
export const UP_N = 8
export const UP_NEED = 6
export function draw(bank: BankPuzzle[], skill: Skill, band: number, n: number, seen: Record<string, number>, skip: Set<string>, rnd = Math.random): BankPuzzle[] {
  const pool = bank.filter((p) => bandOf(p.rating) === band && !skip.has(p.id) && p.themes.some((t) => skill.themes.includes(t)))
  const mix = (l: BankPuzzle[]) => l.map((p) => [rnd(), p] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  return [...mix(pool.filter((p) => !seen[p.id])), ...mix(pool.filter((p) => seen[p.id]))].slice(0, n)
}
/** Prova adaptativa: sobe quando acerta, desce quando erra. O nível é o mais alto que o aluno acertou mais do que errou. */
export function placed(log: { band: number; ok: boolean }[]): number {
  let best = 1
  for (let b = 1; b <= LEVEL_TOP; b++) {
    const at = log.filter((x) => x.band >= b)
    const ok = at.filter((x) => x.ok).length
    if (at.length && ok * 2 > at.length) best = b
  }
  return best
}

/* ---------- desafio da semana ---------- */
/** Semana ISO em UTC, para todo mundo trocar de desafio na mesma hora. */
export function weekId(t = Date.now()): string {
  const d = new Date(t)
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  const y = d.getUTCFullYear()
  return `${y}-${String(Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`
}
export const DIVISIONS: Record<string, { name: string; min: number; max: number }> = {
  a: { name: 'Até 1200', min: 0, max: 1200 }, b: { name: '1200 a 1700', min: 1200, max: 1700 }, c: { name: '1700 ou mais', min: 1700, max: 4000 },
}
export const CHALLENGE_N = 10
export function seeded(text: string): () => number {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function challenge(bank: BankPuzzle[], week: string, div: string): BankPuzzle[] {
  const { min, max } = DIVISIONS[div]
  const rnd = seeded(week + div)
  // só o banco do Lichess: as posições próprias têm título que entrega a ideia
  return bank.filter((p) => p.id.startsWith('lb:') && p.rating >= min && p.rating < max).sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((p) => [rnd(), p] as const).sort((a, b) => a[0] - b[0]).slice(0, CHALLENGE_N).map((x) => x[1]).sort((a, b) => a.rating - b.rating)
}
export const clock = (s: number) => `${Math.floor(s / 60)}min${String(Math.round(s % 60)).padStart(2, '0')}s`
/** Resultado que vem num link: "8-242" = 8 acertos em 242 segundos. */
export function rival(v?: string): { ok: number; secs: number } | null {
  const m = /^(\d{1,2})-(\d{1,5})$/.exec(v ?? '')
  return m && +m[1] <= CHALLENGE_N ? { ok: +m[1], secs: +m[2] } : null
}

/* ---------- torneio ---------- */
export interface Tour { at: number; level: number; games: { opp: number; r: 'win' | 'draw' | 'loss'; color: 'w' | 'b' }[] }
export const ROUNDS = 5
/** Vitória leva a um adversário mais forte; derrota, a um mais fraco. */
export function nextOpp(t: Tour, levels: readonly number[]): number {
  let i = levels.indexOf(t.level)
  for (const g of t.games) i = Math.min(levels.length - 1, Math.max(0, levels.indexOf(g.opp) + (g.r === 'win' ? 1 : g.r === 'loss' ? -1 : 0)))
  return levels[Math.max(0, i)]
}
export const tourPoints = (t: Tour) => t.games.reduce((a, g) => a + (g.r === 'win' ? 1 : g.r === 'draw' ? 0.5 : 0), 0)
