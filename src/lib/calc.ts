/** Diagnóstico de cálculo: separa ver o lance, calcular a sequência e avaliar o fim da linha. */
import { engine, winPct } from './engine'
import { safeChess, playUci, uciLineToSan, turnOf, moveToUci, type Color } from './chessutil'
import type { Analyse } from './review'
import type { CalcLog } from './store'

export const BANDS = ['Perdido para mim', 'Pior para mim', 'Equilibrado', 'Melhor para mim', 'Ganho para mim'] as const
export const bandOf = (wp: number) => (wp < 20 ? 0 : wp < 40 ? 1 : wp <= 60 ? 2 : wp <= 80 ? 3 : 4)
/** Perto da fronteira, as duas faixas vizinhas valem. */
export const bandsOk = (wp: number) => new Set([bandOf(wp - 6), bandOf(wp), bandOf(wp + 6)])

export interface Seed { id: string; fen: string; line: string[]; from: string }
export interface CalcItem extends Seed { me: Color; sans: string[]; options: string[]; answer: string; endFen: string; wp: number }

/** Monta a questão. Devolve null se a posição não tem uma resposta única. */
export async function buildItem(seed: Seed, analyse: Analyse = (f, o) => engine.analyse(f, o), rnd = Math.random): Promise<CalcItem | null> {
  const me = turnOf(seed.fen)
  const ch = safeChess(seed.fen)
  const first = playUci(ch, seed.line[0])
  const reply = first && seed.line[1] ? playUci(ch, seed.line[1]) : null
  if (!reply || ch.isGameOver()) return null
  const mid = ch.fen()
  const legal = ch.moves({ verbose: true })
  if (legal.length < 4) return null
  const r = await analyse(mid, { depth: 12, multipv: 2 })
  const pov = (x: number) => (me === 'w' ? x : 100 - x)
  const top = pov(winPct(r.lines[0]))
  if (!r.lines[1] || top - pov(winPct(r.lines[1])) < 8) return null
  const best = r.lines[0].pv[0]
  // distrações plausíveis: xeques e capturas primeiro
  const others = legal.filter((m) => moveToUci(m) !== best)
    .map((m) => ({ m, w: (m.captured ? 2 : 0) + (/[+#]/.test(m.san) ? 2 : 0) + rnd() }))
    .sort((a, b) => b.w - a.w).slice(0, 3).map((x) => x.m.san)
  const answer = playUci(ch, best)?.san
  if (!answer) return null
  return { ...seed, me, sans: uciLineToSan(seed.fen, [...seed.line.slice(0, 2), best]), options: [answer, ...others].sort(() => rnd() - 0.5), answer, endFen: ch.fen(), wp: top }
}

export const STEPS = {
  ver: { label: 'Ver o lance', weak: 'Você calcula e avalia bem quando sabe para onde olhar, mas o lance certo não aparece na sua lista.', tip: 'Treino: antes de cada lance, liste todos os xeques, capturas e ameaças. A trilha de táticas por tema ajuda a reconhecer os padrões.', route: '#/taticas/trilha' },
  calcular: { label: 'Calcular a sequência', weak: 'Você acha o lance certo, mas perde o fio dois lances depois.', tip: 'Treino: resolva puzzles longos sem mexer as peças e diga a linha inteira antes do primeiro lance.', route: '#/taticas/trilha' },
  avaliar: { label: 'Avaliar a posição final', weak: 'Você vê e calcula, mas julga mal quem ficou melhor.', tip: 'Treino: no fim de cada linha, conte o material, olhe a segurança dos reis e a peça mais ativa.', route: '#/estrategia' },
} as const
export type Step = keyof typeof STEPS

/** Soma os testes mais recentes. Só aponta uma etapa se ela ficar 20 pontos abaixo das outras duas. */
export function verdict(logs: CalcLog[]): { n: number; pct: Record<Step, number>; weak: Step | null } {
  const l = logs.slice(-4)
  const n = l.reduce((x, y) => x + y.n, 0)
  const pct = Object.fromEntries((Object.keys(STEPS) as Step[]).map((k) => [k, n ? Math.round((l.reduce((x, y) => x + y[k], 0) / n) * 100) : 0])) as Record<Step, number>
  const [a, b] = (Object.keys(pct) as Step[]).sort((x, y) => pct[x] - pct[y])
  return { n, pct, weak: n >= 10 && pct[b] - pct[a] >= 20 ? a : null }
}
