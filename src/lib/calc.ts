/** Diagnóstico de cálculo: em que etapa a conta falha, da primeira ideia à avaliação do fim da linha. */
import { engine, winPct } from './engine'
import { safeChess, playUci, uciLineToSan, turnOf, moveToUci, type Color } from './chessutil'
import type { Analyse } from './review'
import type { CalcLog } from './store'

export const BANDS = ['Perdido para mim', 'Pior para mim', 'Equilibrado', 'Melhor para mim', 'Ganho para mim'] as const
export const bandOf = (wp: number) => (wp < 20 ? 0 : wp < 40 ? 1 : wp <= 60 ? 2 : wp <= 80 ? 3 : 4)
/** Perto da fronteira, as duas faixas vizinhas valem. */
export const bandsOk = (wp: number) => new Set([bandOf(wp - 6), bandOf(wp), bandOf(wp + 6)])
/** Diferença em pontos até a qual dois lances contam como igualmente bons. */
export const SAME = 4

export interface Seed { id: string; fen: string; line: string[]; from: string }
export interface Choice { options: string[]; answer: string }
export interface CalcItem extends Seed {
  me: Color
  /** a linha inteira, do primeiro lance ao fim */
  sans: string[]
  /** melhor resposta do adversário; ausente quando a resposta é forçada ou há várias iguais */
  reply?: Choice
  /** os lances seguintes do aluno: 1 no nível 1, até 2 nos outros */
  mine: Choice[]
  endFen: string
  wp: number
}

/** Monta a questão. Devolve null se a posição não tem uma resposta única. */
export async function buildItem(seed: Seed, level = 1, analyse: Analyse = (f, o) => engine.analyse(f, o), rnd = Math.random): Promise<CalcItem | null> {
  const me = turnOf(seed.fen)
  const mine = (x: number) => (me === 'w' ? x : 100 - x)
  const ch = safeChess(seed.fen)
  const first = playUci(ch, seed.line[0])
  if (!first || ch.isGameOver()) return null
  /** Três distrações plausíveis: xeques e capturas primeiro; nunca um lance tão bom quanto o certo. */
  const choice = (best: string, skip: Set<string>): Choice | null => {
    const legal = ch.moves({ verbose: true })
    const answer = legal.find((m) => moveToUci(m) === best)?.san
    const others = legal.filter((m) => !skip.has(moveToUci(m)) && moveToUci(m) !== best)
      .map((m) => ({ san: m.san, w: (m.captured ? 2 : 0) + (/[+#]/.test(m.san) ? 2 : 0) + rnd() }))
      .sort((a, b) => b.w - a.w).slice(0, 3).map((x) => x.san)
    return answer && others.length >= 2 ? { answer, options: [answer, ...others].map((s) => [rnd(), s] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]) } : null
  }
  const line = [seed.line[0]]
  // a resposta do adversário
  const r0 = (await analyse(ch.fen(), { depth: 12, multipv: 5 })).lines.filter(Boolean)
  if (!r0.length) return null
  const his = r0.map((l) => 100 - mine(winPct(l)))
  const equal = new Set(r0.filter((_, i) => his[0] - his[i] <= SAME).map((l) => l.pv[0]))
  const reply = seed.line[1] && equal.has(seed.line[1]) ? seed.line[1] : r0[0].pv[0]
  // com cinco lances iguais pode haver um sexto: a pergunta deixaria de ter resposta certa
  const asked = equal.size < 5 && ch.moves().length > 2 ? choice(reply, equal) : null
  if (!playUci(ch, reply) || ch.isGameOver()) return null
  line.push(reply)
  const own: Choice[] = []
  let wp = 0
  for (let k = 0; k < (level > 1 ? 2 : 1); k++) {
    if (ch.moves().length < 4) break
    const r = (await analyse(ch.fen(), { depth: 12, multipv: 2 })).lines
    if (!r[1] || mine(winPct(r[0])) - mine(winPct(r[1])) < 8) break
    const c = choice(r[0].pv[0], new Set())
    if (!c) break
    own.push(c)
    wp = mine(winPct(r[0]))
    playUci(ch, r[0].pv[0])
    line.push(r[0].pv[0])
    const back = r[0].pv[1]
    if (level < 2 || k || !back || ch.isGameOver()) break
    // só avança mais dois lances se houver outra pergunta de resposta única
    const peek = safeChess(ch.fen())
    if (!playUci(peek, back) || peek.isGameOver() || peek.moves().length < 4) break
    const p = (await analyse(peek.fen(), { depth: 12, multipv: 2 })).lines
    if (!p[1] || mine(winPct(p[0])) - mine(winPct(p[1])) < 8) break
    playUci(ch, back)
    line.push(back)
  }
  if (!own.length) return null
  return { ...seed, me, sans: uciLineToSan(seed.fen, line), ...(asked && { reply: asked }), mine: own, endFen: ch.fen(), wp }
}

export const STEPS = {
  ver: { label: 'Ver o lance', weak: 'O lance certo não aparece entre os seus candidatos.', tip: 'Treino: antes de cada lance, liste todos os xeques, capturas e ameaças. A trilha por tema ajuda a reconhecer os padrões.', route: '#/taticas/trilha' },
  escolher: { label: 'Escolher entre os candidatos', weak: 'Você vê o lance certo, mas joga outro.', tip: 'Treino: compare os dois melhores candidatos até a mesma profundidade antes de decidir.', route: '#/laboratorio/sacrificios' },
  resposta: { label: 'Prever a resposta', weak: 'Você calcula os seus lances, mas espera do adversário uma resposta pior do que a melhor.', tip: 'Treino: depois do seu lance, procure a resposta que mais incomoda você.', route: '#/laboratorio/profilaxia' },
  calcular: { label: 'Seguir a linha', weak: 'Você acha o lance certo, mas perde o fio nos lances seguintes.', tip: 'Treino: resolva puzzles longos sem mexer as peças e diga a linha inteira antes do primeiro lance.', route: '#/taticas/trilha' },
  avaliar: { label: 'Avaliar a posição final', weak: 'Você vê e calcula, mas julga mal quem ficou melhor.', tip: 'Treino: no fim de cada linha, conte o material, olhe a segurança dos reis e a peça mais ativa.', route: '#/estrategia' },
} as const
export type Step = keyof typeof STEPS
export const STEP_IDS = Object.keys(STEPS) as Step[]

/** Acertos e perguntas de uma etapa. Testes antigos não tinham todas: ficam de fora, não valem zero. */
export function stepOf(l: CalcLog, s: Step): [number, number] {
  if (s === 'escolher') return l.escolher === undefined ? [0, 0] : [l.escolher, l.ver]
  if (s === 'resposta') return l.resposta === undefined ? [0, 0] : [l.resposta, l.respostas ?? 0]
  if (s === 'calcular') return [l.calcular, l.linhas ?? l.n]
  return [l[s], l.n]
}
export interface Verdict { n: number; steps: Record<Step, { ok: number; n: number; pct: number }>; weak: Step | null; sure: { ok: number; n: number }; secs: number | null }
/** Soma os testes mais recentes. Só aponta uma etapa com 8 respostas ou mais e 20 pontos abaixo de todas as outras medidas. */
export function verdict(logs: CalcLog[]): Verdict {
  const l = logs.slice(-4)
  const steps = Object.fromEntries(STEP_IDS.map((k) => {
    const [ok, n] = l.map((x) => stepOf(x, k)).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0])
    return [k, { ok, n, pct: n ? Math.round((ok / n) * 100) : 0 }]
  })) as Verdict['steps']
  const known = STEP_IDS.filter((k) => steps[k].n >= 8).sort((a, b) => steps[a].pct - steps[b].pct)
  const n = l.reduce((x, y) => x + y.n, 0)
  const timed = l.filter((x) => x.secs !== undefined)
  return {
    n, steps, weak: n >= 10 && known.length > 1 && steps[known[1]].pct - steps[known[0]].pct >= 20 ? known[0] : null,
    sure: { ok: l.reduce((x, y) => x + (y.certoOk ?? 0), 0), n: l.reduce((x, y) => x + (y.certo ?? 0), 0) },
    secs: timed.length ? Math.round(timed.reduce((x, y) => x + y.secs! * y.n, 0) / timed.reduce((x, y) => x + y.n, 0)) : null,
  }
}
