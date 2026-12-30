/**
 * De onde vem cada nota do radar: fonte, tamanho da amostra e confiança.
 * Sem observação suficiente não há nota: nada de valor neutro fingindo ser desempenho.
 */
import type { Report } from './profile'

export type Conf = 'baixa' | 'media' | 'boa'
export const CONF: Record<Conf, string> = { baixa: 'baixa', media: 'média', boa: 'boa' }
export interface Evidence {
  /** nota de 0 a 100; ausente quando falta amostra */
  v?: number
  /** oportunidades observadas e a unidade delas */
  n: number
  unit: string
  /** partidas em que essas oportunidades apareceram */
  games: number
  src: 'motor' | 'resultados' | 'relogio'
  conf: Conf
  /** o que falta para haver nota */
  miss?: string
  /** onde ver as partidas ou os lances */
  href?: string
}
export const SRC: Record<Evidence['src'], string> = { motor: 'lances conferidos pelo Stockfish', resultados: 'resultado das partidas', relogio: 'relógio das partidas' }
export const SKILL_NAMES = ['Abertura', 'Tática', 'Meio-jogo', 'Finais', 'Relógio', 'Resiliência'] as const
export type SkillName = (typeof SKILL_NAMES)[number]

const clamp = (v: number) => Math.max(5, Math.min(98, Math.round(v)))
/** Final elegível: o aluno fez pelo menos três lances nele. */
export const PHASE_MOVES = 3
export const NEED = { fase: 20, tatica: 60, derrotas: 10, relogio: 10, resiliencia: 5 } as const
const conf = (n: number, mid: number, good: number): Conf => (n >= good ? 'boa' : n >= mid ? 'media' : 'baixa')

export function evidenceOf(r: Pick<Report, 'deep' | 'wdl' | 'shortLosses' | 'timeTrouble' | 'afterLoss' | 'vsStrength' | 'score' | 'total'>): Record<SkillName, Evidence> {
  const d = r.deep
  const losses = r.wdl.l
  const phase = (key: string, href: string, name: string): Evidence => {
    const n = d?.phaseMoves?.[key] ?? 0
    const g = d?.phaseGames?.[key] ?? 0
    const base = { n, unit: n === 1 ? 'lance' : 'lances', games: g, src: 'motor' as const, href }
    if (!d) return { ...base, conf: 'baixa', miss: 'Falta a análise lance a lance.' }
    if (!g || n < NEED.fase) return { ...base, conf: 'baixa', miss: `Ainda sem ${name} suficientes: ${g ? `${n} lances em ${g} ${g === 1 ? 'partida' : 'partidas'}` : `nenhuma das ${d.games} partidas analisadas chegou lá`}.` }
    return { ...base, v: clamp(d.phaseAcc[key]), conf: conf(n, 100, 300) }
  }
  let ab = phase('abertura', '#/treinador/repertorio', 'lances de abertura')
  if (ab.v === undefined && losses >= NEED.derrotas) {
    const pct = (100 * r.shortLosses) / losses
    ab = { v: clamp(90 - pct * 0.6), n: losses, unit: 'derrotas', games: losses, src: 'resultados', conf: 'baixa', href: '#/perfil/partidas' }
  }
  const tat: Evidence = d && d.moves >= NEED.tatica
    ? { v: clamp(100 - d.blundersPerGame * 22), n: d.moves, unit: 'lances', games: d.games, src: 'motor', conf: conf(d.moves, 300, 1000), href: '#/treinador/erros' }
    : { n: d?.moves ?? 0, unit: 'lances', games: d?.games ?? 0, src: 'motor', conf: 'baixa', miss: d ? `Só ${d.moves} lances analisados. São precisos ${NEED.tatica}.` : 'Falta a análise lance a lance.', href: '#/treinador/erros' }
  const clk = r.timeTrouble.gamesWithClock
  const rel: Evidence = clk >= NEED.relogio
    ? { v: clamp(100 - r.timeTrouble.pctLossesOnTime * 1.6 - (losses ? (100 * r.timeTrouble.lowClockLosses) / losses : 0) * 0.4), n: clk, unit: 'partidas com relógio', games: clk, src: 'relogio', conf: conf(clk, 30, 80), href: '#/treinador/habitos' }
    : { n: clk, unit: 'partidas com relógio', games: clk, src: 'relogio', conf: 'baixa', miss: clk ? `Só ${clk} ${clk === 1 ? 'partida traz' : 'partidas trazem'} o tempo dos lances.` : 'As partidas vieram sem o tempo dos lances.' }
  const al = r.afterLoss
  const strong = r.vsStrength.slice(0, 2).reduce((a, x) => ({ n: a.n + x.n, p: a.p + x.n * x.score }), { n: 0, p: 0 })
  const res: Evidence = al.n >= NEED.resiliencia
    ? { v: clamp(50 + (al.score - r.score) * 1.5 + (strong.n ? (strong.p / strong.n - 30) / 2 : 0)), n: al.n, unit: 'partidas logo após uma derrota', games: al.n, src: 'resultados', conf: conf(al.n, 20, 50), href: '#/perfil/partidas' }
    : { n: al.n, unit: 'partidas logo após uma derrota', games: al.n, src: 'resultados', conf: 'baixa', miss: al.n ? `Só ${al.n} ${al.n === 1 ? 'partida' : 'partidas'} logo após uma derrota.` : 'Nenhuma partida logo após uma derrota.' }
  return { Abertura: ab, Tática: tat, 'Meio-jogo': phase('meio-jogo', '#/treinador/erros', 'lances de meio-jogo'), Finais: phase('final', '#/treinador/finais', 'finais'), Relógio: rel, Resiliência: res }
}
/** Faltam quantas observações para a nota sair da confiança baixa. Zero quando já saiu. */
const MID: Record<string, number> = { Abertura: 100, 'Meio-jogo': 100, Finais: 100, Tática: 300, Relógio: 30, Resiliência: 20 }
export const lack = (k: string, e: Evidence) => (e.conf !== 'baixa' || (k === 'Abertura' && e.src === 'resultados') ? 0 : Math.max(0, MID[k] - e.n))
/** Da mais baixa para a mais alta, só o que tem nota. */
export const ranked = (e: Record<string, Evidence>) => Object.entries(e).filter((x): x is [string, Evidence & { v: number }] => x[1].v !== undefined).sort((a, b) => a[1].v - b[1].v)
/** "48 lances em 6 partidas, confiança baixa" */
export const basis = (e: Evidence) => `${e.n} ${e.unit}${e.src === 'motor' ? ` em ${e.games} ${e.games === 1 ? 'partida' : 'partidas'}` : ''}, confiança ${CONF[e.conf]}`
