/**
 * A semana: um tema, quatro missões e a prova. São cinco missões, não sete dias: folgar não tira nada.
 * Passar na prova dá o selo do tema. Quem não passa treina mais duas missões e faz outra prova, com outras posições.
 */
import { pick, type BankPuzzle } from './bank'
import { reserved } from './ciclos'
import { patterns } from './coach'
import { levelGuess } from './finais'
import { masteryOf, nextAction, PATTERN_THEMES } from './mastery'
import { comPatente } from './missao'
import type { Task } from './plan'
import type { GameRecord } from './record'
import { getState, setState, today, type State } from './store'
import { THEMES } from '../data/openings'

export interface Prova { day: string; ids: string[]; /** respostas: 1 é certo de primeira, sem dica */ r: number[] }
export interface Semana { /** dia em que começou */ ini: string; /** 'pad:solta' (das partidas) ou 'garfo' (tema do banco) */ tema: string; provas: Prova[] }
export const ANTES = 4
export const DEPOIS = 2
export const PROVA = 10
export const PASSA = 7
const DO_TEMA = 6
export const semSemana = (): Semana => ({ ini: '', tema: '', provas: [] })

const NOMES: Record<string, string> = {
  solta: 'Peça sem defesa', troca: 'Capturas por peça menor', garfo: 'Garfo', cravada: 'Cravada e espeto', 'mate-sofrido': 'Defesa contra o mate', 'mate-perdido': 'Achar o mate',
  chance: 'Punir o erro', material: 'Combinações', 'posicional-abertura': 'Armadilhas de abertura', 'posicional-meio-jogo': 'Lances de meio-jogo', 'posicional-final': 'Finais',
}
const TEMAS = ['garfo', 'pecaSolta', 'cravada', 'mateEm2', 'ataqueDescoberto', 'espeto', 'desvio', 'defesa', 'eliminacaoDefensor', 'sacrificio', 'atracao', 'intermediario']
export function temaDe(k: string): { nome: string; themes: string[] } | undefined {
  const pad = k.startsWith('pad:') ? k.slice(4) : ''
  if (pad) return NOMES[pad] ? { nome: NOMES[pad], themes: PATTERN_THEMES[pad] } : undefined
  return THEMES[k] ? { nome: THEMES[k], themes: [k] } : undefined
}

type S = Pick<State, 'semana' | 'selos' | 'bandeiras' | 'training' | 'srs' | 'puzzle'>
const ultimo = (selos: State['selos']) => selos[Object.keys(selos).sort().pop() ?? '']
/** A dificuldade das partidas vem antes; sem partidas, o tema com mais erros; depois, o que ainda não tem selo. */
function escolher(s: S, recs: GameRecord[]): string {
  const last = ultimo(s.selos)
  const pads = patterns(recs).filter((p) => NOMES[p.id] && nextAction(p, masteryOf(p, recs, s.training, s.srs))).slice(0, 3).map((p) => 'pad:' + p.id)
  if (pads.length) return pads.find((p) => p !== last) ?? pads[0]
  const taxa = (t: string) => { const v = s.puzzle.byTheme[t]; return v && v.total >= 5 ? v.ok / v.total : 1 }
  const fraco = TEMAS.filter((t) => t !== last && taxa(t) < 0.6).sort((a, b) => taxa(a) - taxa(b))[0]
  const tem = new Set(Object.values(s.selos))
  return fraco ?? TEMAS.find((t) => !tem.has(t)) ?? TEMAS[Object.keys(s.selos).length % TEMAS.length]
}
export function semanaDe(s: S, recs: GameRecord[], day: string): Semana {
  const c = s.semana
  const prova = c.provas[c.provas.length - 1]
  const nova = () => ({ ini: day, tema: escolher(s, recs), provas: [] })
  if (!c.ini || !temaDe(c.tema)) return nova()
  if (s.selos[c.ini]) return prova && prova.day >= day ? c : nova()
  // o Raio-X chegou antes da primeira bandeira: o tema passa a vir das partidas
  if (!c.provas.length && !c.tema.startsWith('pad:') && !Object.keys(s.bandeiras).some((d) => d >= c.ini)) {
    const n = nova()
    if (n.tema.startsWith('pad:')) return n
  }
  return c
}

const completa = (p: Prova) => p.ids.length > 0 && p.r.length >= p.ids.length
export const acertos = (p: Prova) => p.r.reduce((a, x) => a + x, 0)
export const passou = (p: Prova) => completa(p) && acertos(p) >= PASSA
/** Onde a semana está hoje: quantas missões faltam para a prova e se ela está aberta. */
export function situacao(s: Pick<State, 'semana' | 'selos' | 'bandeiras'>, day: string) {
  const { ini, provas } = s.semana
  const prova = provas[provas.length - 1] as Prova | undefined
  const refaz = !!prova && completa(prova)
  const desde = Object.keys(s.bandeiras).filter((d) => d >= ini && (!refaz || d > prova.day))
  const total = refaz ? DEPOIS : ANTES
  const selo = !!s.selos[ini]
  const meio = !!prova && !refaz
  const feitas = Math.min(total, desde.length)
  // a prova é a missão seguinte: a bandeira de hoje só conta amanhã
  const aberta = !selo && (meio || (prova?.day !== day && desde.filter((d) => d < day).length >= total))
  return { selo, prova, meio, refaz, feitas, total, aberta }
}
export const passoProva = (tema: string): Task => ({ id: 'prova', min: 10, n: 8, title: `Prova da semana: ${temaDe(tema)?.nome ?? ''}`, why: `${PROVA} posições sem dizer o tema de cada uma. Com ${PASSA} certas de primeira, o selo é seu.`, href: '#/hoje/prova', icon: 'alvo' })
/** No dia da prova ela vem primeiro e o resto do plano ocupa o tempo que sobra. */
export function comProva(plan: Task[], tema: string, minutes: number): Task[] {
  if (plan[0]?.id === 'desc') return plan
  const p = passoProva(tema)
  let left = minutes - p.min
  return [p, ...plan.filter((t) => t.min <= left && ((left -= t.min), true))]
}

/** Seis posições do tema e quatro de outros, misturadas. As reservadas para as provas dos ciclos ficam de fora. */
export function sortear(bank: BankPuzzle[], tema: string): string[] {
  const s = getState()
  const { themes } = temaDe(tema)!
  const usadas = new Set(s.semana.provas.flatMap((p) => p.ids))
  const livres = bank.filter((p) => p.id.startsWith('lb:') && !reserved(p.id) && !usadas.has(p.id))
  const delta = s.puzzle.attempts >= 20 ? 0 : levelGuess(s) - s.puzzle.rating
  const a = pick(livres, DO_TEMA, { themes, delta })
  const b = pick(livres.filter((p) => !p.themes.some((t) => themes.includes(t))), PROVA - a.length, { delta })
  return [...a, ...b].map((p) => [Math.random(), p.id] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])
}
export function comecar(bank: BankPuzzle[]) {
  if (!situacao(getState(), today()).aberta || situacao(getState(), today()).meio) return
  const ids = sortear(bank, getState().semana.tema)
  setState((s) => { s.semana.provas = [...s.semana.provas, { day: today(), ids, r: [] }] })
}
/** Guarda a resposta na hora: recarregar a página não dá outra chance. */
export function responder(id: string, ok: boolean) {
  comPatente(() => setState((s) => {
    const p = s.semana.provas[s.semana.provas.length - 1]
    if (!p || p.ids[p.r.length] !== id) return
    p.r.push(ok ? 1 : 0)
    if (completa(p)) p.day = today()
    if (passou(p)) s.selos[s.semana.ini] = s.semana.tema
  }))
}
