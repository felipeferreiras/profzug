/**
 * Perguntas ao treinador, respondidas só com o que foi medido nas partidas do aluno.
 * Não há modelo de linguagem: cada resposta é um cálculo, traz a amostra e as partidas de onde saiu.
 */
import { ERR, type GameRecord } from './record'
import { br, breaks, lineText, metrics, patterns, pctOf, repertoire, spots, PATTERNS, type RepGame, type Spot } from './coach'
import { clockReport } from './habits'
import { bootstrap } from './stats'
import { sanPt } from './chessutil'

export type Topic = 'fraqueza' | 'hoje' | 'abertura' | 'relogio' | 'evolucao' | 'vantagem' | 'derrotas'
export const QUESTIONS: Record<Topic, string> = {
  fraqueza: 'Qual é a minha maior fraqueza?',
  derrotas: 'Por que eu perco?',
  abertura: 'Como eu vou nesta abertura?',
  vantagem: 'Eu ganho as partidas ganhas?',
  relogio: 'O relógio me atrapalha?',
  evolucao: 'Estou melhorando?',
  hoje: 'O que eu treino hoje?',
}
export interface Answer { text: string[]; spots?: Spot[]; href?: string; label?: string; few?: boolean }

const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const WORDS: [Topic, RegExp][] = [
  ['evolucao', /melhor(ando|ei|a)|evolu|progred|progress|piorando/],
  ['hoje', /hoje|treinar|treino|estudar|praticar/],
  ['relogio', /relogio|tempo|apuro|pressa|rapido|segundos/],
  ['vantagem', /vantagem|ganha|convert|fechar|entreg/],
  ['fraqueza', /fraqueza|fraco|pior|dificuldade|erro|problema/],
  ['derrotas', /perco|perder|derrota|perdi/],
]
export const familiesOf = (recs: GameRecord[]) => {
  const m = new Map<string, number>()
  for (const g of recs) if (g.family) m.set(g.family, (m.get(g.family) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])
}
/** Liga o texto livre a uma pergunta conhecida; null quando não dá para saber. */
export function understand(text: string, recs: GameRecord[]): { topic: Topic; family?: string } | null {
  const t = plain(text)
  const generic = new Set(['defesa', 'abertura', 'gambito', 'ataque', 'jogo', 'partida', 'sistema', 'peao'])
  const fam = familiesOf(recs).find(([f]) => plain(f).split(/[^a-z]+/).some((w) => w.length > 3 && !generic.has(w) && t.includes(w)))
  if (fam) return { topic: 'abertura', family: fam[0] }
  const hit = WORDS.find(([, re]) => re.test(t))
  return hit ? { topic: hit[0] } : null
}

const LOW = 'São poucas partidas: use como pista, não como conclusão.'
const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const rep = (r: GameRecord): RepGame => ({ color: r.color, result: r.result, moves: r.moves, url: r.url, family: r.family, losses: new Map(r.my.map((m) => [m.ply, m.loss])) })
const pts = (l: GameRecord[]) => l.reduce((a, g) => a + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0)

export function answer(topic: Topic, recs: GameRecord[], family?: string): Answer {
  const n = recs.length
  const few = n < 15
  const done = (a: Answer): Answer => (few || a.few ? { ...a, few: true, text: [...a.text, LOW] } : a)
  if (!n) return { text: ['Ainda não analisei nenhuma partida sua.'], href: '#/treinador', label: 'Analisar partidas' }
  switch (topic) {
    case 'fraqueza': {
      const p = patterns(recs)[0]
      if (!p) return done({ text: [`Nenhum erro se repetiu em 3 partidas ou mais nas ${n} analisadas.`] })
      return done({ text: [`${PATTERNS[p.id].label}: apareceu em ${p.games} de ${n} partidas, ${s(p.spots.length, 'vez', 'vezes')}, e custou ${p.cost} pontos de chance de vitória no total.`, ...(p.when.length ? [`Acontece mais assim: ${p.when.join(' e ')}.`] : []), PATTERNS[p.id].tip], spots: p.spots, href: '#/treinador/treinar/' + p.id, label: 'Treinar isso' })
    }
    case 'derrotas': {
      const lost = recs.filter((g) => g.result === 'loss')
      if (!lost.length) return done({ text: ['Nenhuma derrota nas partidas analisadas.'] })
      // o lance que mais custou em cada derrota
      const worst = lost.flatMap((game) => { const move = [...game.my].sort((a, b) => b.loss - a.loss)[0]; return move && move.loss >= ERR ? [{ game, move }] : [] })
      const ph = (['abertura', 'meio-jogo', 'final'] as const).map((k) => [k, worst.filter((x) => x.move.phase === k).length] as const).sort((a, b) => b[1] - a[1])
      const ahead = lost.filter((g) => g.my.some((m) => m.wp >= 80)).length
      return done({ text: [`Olhei ${s(lost.length, 'derrota', 'derrotas')}. ${worst.length ? `O lance mais caro veio ${ph.filter((x) => x[1]).map(([k, c]) => `${c} vezes ${k === 'abertura' ? 'na abertura' : k === 'final' ? 'no final' : 'no meio-jogo'}`).join(', ').replace(/\b1 vezes/g, '1 vez')}.` : 'Nenhum lance isolado custou 10 pontos ou mais: a posição foi piorando aos poucos.'}`, ...(ahead ? [`Em ${ahead} delas você chegou a ter 80% ou mais de chance de vitória.`] : [])], spots: worst, href: ahead * 3 >= lost.length ? '#/treinador/vantagens' : '#/treinador/erros', label: ahead * 3 >= lost.length ? 'Ver vantagens perdidas' : 'Ver suas dificuldades', few: lost.length < 8 })
    }
    case 'abertura': {
      const f = family ?? familiesOf(recs)[0]?.[0]
      const list = recs.filter((g) => g.family === f)
      if (!list.length) return { text: ['Não encontrei essa abertura nas suas partidas analisadas.'] }
      const open = spots(list).filter((x) => x.move.phase === 'abertura')
      const avg = open.reduce((a, x) => a + x.move.loss, 0) / Math.max(1, open.length)
      const all = spots(recs).filter((x) => x.move.phase === 'abertura')
      const base = all.reduce((a, x) => a + x.move.loss, 0) / Math.max(1, all.length)
      const b = (['w', 'b'] as const).flatMap((c) => breaks(repertoire(list.map(rep), c))).filter((x) => x.kind !== 'aposta')[0]
      const other = recs.filter((g) => g.family !== f)
      return done({ text: [`${f}: ${s(list.length, 'partida', 'partidas')}, com ${pctOf(pts(list), list.length)}% dos pontos${other.length ? `; nas outras aberturas, ${pctOf(pts(other), other.length)}%` : ''}.`, `Na abertura você perde ${br(Math.round(avg * 10) / 10)} pontos de chance de vitória por lance aqui; no geral, ${br(Math.round(base * 10) / 10)}.`, ...(b ? [`O ponto fraco é ${lineText([...b.path, b.san])}: ${b.loss !== null ? `o seu lance ${sanPt(b.san)} custa ${br(b.loss)} pontos em média` : `${b.score}% dos pontos`} em ${b.n} partidas.`] : [])], spots: open.filter((x) => x.move.loss >= ERR), href: '#/treinador/repertorio', label: 'Ver o repertório', few: list.length < 10 })
    }
    case 'vantagem': {
      const won = recs.filter((g) => g.my.some((m) => m.wp >= 80))
      if (!won.length) return done({ text: ['Você não chegou a 80% de chance de vitória em nenhuma partida analisada.'] })
      const lost = won.filter((g) => g.result !== 'win')
      const drop = lost.flatMap((game) => { const move = [...game.my].filter((m) => m.wp >= 70).sort((a, b) => b.loss - a.loss)[0]; return move && move.loss >= ERR ? [{ game, move }] : [] })
      return done({ text: [`Você teve posição ganha (80% ou mais) em ${s(won.length, 'partida', 'partidas')} e venceu ${won.length - lost.length}: ${pctOf(won.length - lost.length, won.length)}%.`, ...(lost.length ? [`Escaparam ${lost.length}.${drop.length ? ' Abaixo, o lance que mais custou em cada uma.' : ''}`] : [])], spots: drop, href: '#/treinador/vantagens', label: 'Jogar essas posições de novo', few: won.length < 8 })
    }
    case 'relogio': {
      const c = clockReport(recs)
      if (c.n < 50) return { text: ['Quase nenhuma partida analisada tem o tempo de cada lance, então não dá para responder.'] }
      const head = c.low.n >= 30 ? `Com menos de 10% do relógio você erra em ${br(c.low.rate)}% dos lances; com tempo, em ${br(c.rest.rate)}%.` : `Você quase não joga com menos de 10% do relógio: foram só ${s(c.low.n, 'lance', 'lances')}.`
      return done({ text: [head, ...(c.rushed.length ? [`Em ${s(c.rushed.length, 'posição crítica', 'posições críticas')} você decidiu rápido demais e errou.`] : [])], spots: c.rushed, href: '#/treinador/habitos', label: 'Ver hábitos e relógio' })
    }
    case 'evolucao': {
      if (n < 20) return { text: [`Preciso de 20 partidas analisadas para comparar duas metades; tenho ${n}.`], href: '#/treinador', label: 'Analisar mais' }
      const by = [...recs].sort((a, b) => a.date - b.date)
      const [old, now] = [by.slice(0, n >> 1), by.slice(n >> 1)]
      const f = (g: GameRecord[]) => metrics(g).erros.v
      const [a, b] = [f(old), f(now)]
      const [ia, ib] = [bootstrap(old, f), bootstrap(now, f)]
      const clear = ia[1] < ib[0] || ib[1] < ia[0]
      return done({ text: [`Nas ${old.length} partidas mais antigas você errava ${br(a)} vezes a cada 100 lances; nas ${now.length} mais recentes, ${br(b)}.`, clear ? (b < a ? 'A diferença passa da margem de acaso: você está errando menos.' : 'A diferença passa da margem de acaso: você está errando mais.') : 'A diferença cabe no acaso: ainda não dá para dizer que mudou.'], href: '#/treinador/relatorio', label: 'Relatório da semana' })
    }
    default:
      return { text: [], href: '#/treinador', label: 'Abrir o plano de hoje' }
  }
}
