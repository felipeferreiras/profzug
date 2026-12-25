/** O plano do dia: junta revisões, dificuldades, repertório e finais no tempo que o aluno tem. */
import { patterns, breaks, repertoire, PATTERNS, type RepGame } from './coach'
import { masteryOf, nextAction } from './mastery'
import { dueItems, type State } from './store'
import { dueFinals, everyDays, levelGuess, nextFinal, themeOf } from './finais'
import { dayOf, phase } from './ciclos'
import type { GameRecord } from './record'
import type { IconName } from '../components/Icon'

export interface Task { id: string; min: number; title: string; why: string; href: string; icon: IconName }
export const TIMES = [15, 20, 40] as const

export function buildPlan(s: Pick<State, 'srs' | 'repertoire' | 'training' | 'puzzle' | 'labs' | 'endgames'> & Partial<Pick<State, 'finals' | 'finalsCourse' | 'ciclos' | 'skills' | 'profile'>>, recs: GameRecord[], minutes: number, now = Date.now()): Task[] {
  const out: Task[] = []
  // ciclos em curso: são a tática do dia; no modo fiel, o dia de descanso é sem xadrez
  const cic = s.ciclos?.cur
  const ph = cic && phase(cic, dayOf(now))
  if (cic && ph?.k === 'descanso' && cic.mode === 'fiel') return [{ id: 'desc', min: 5, title: 'Dia de descanso', why: 'Entre um ciclo e outro, um dia inteiro sem xadrez. Volte amanhã.', href: '#/taticas/ciclos', icon: 'check' }]
  const cycle: Task | null = !cic || !ph || ph.k === 'descanso' ? null
    : ph.k === 'ativo' ? (ph.doneToday >= ph.today ? null : { id: 'cic', min: 10, title: `Ciclo ${ph.n}: ${ph.today - ph.doneToday} posições`, why: `${ph.done} de ${ph.total} feitas. Mesmo conjunto, mesma ordem.`, href: '#/taticas/ciclos/treino', icon: 'taticas' })
      : ph.k === 'fim' && !ph.test && !ph.redo ? null : { id: 'cic', min: 10, title: ph.k === 'pronto' ? `Começar o ciclo ${ph.n}` : 'Próximo passo dos ciclos', why: 'O descanso acabou.', href: '#/taticas/ciclos', icon: 'taticas' }
  if (cycle?.why === 'O descanso acabou.' && ph?.k !== 'pronto') cycle.why = 'Há uma prova ou uma escolha esperando você.'
  if (cycle) out.push(cycle)
  const due = dueItems(s.srs).length
  const dueRep = dueItems(s.repertoire).length
  if (due) out.push({ id: 'rev', min: 5, title: `Revisar ${Math.min(due, 10)} ${due === 1 ? 'posição' : 'posições'}`, why: 'Está na hora de provar que você lembra.', href: '#/taticas/revisao', icon: 'revisao' })
  const pats = patterns(recs).map((p) => ({ p, m: masteryOf(p, recs, s.training, s.srs, now) }))
  // impacto = frequência x custo; o que está em observação ou consolidado não ocupa o dia
  const open = pats.map((x) => ({ ...x, act: nextAction(x.p, x.m) })).filter((x) => x.act)
  // o tema do dia muda, para não repetir só o primeiro da lista
  const day = Math.floor(now / 864e5)
  const top = open.slice(0, 3)
  const main = top.length ? top[day % top.length] : undefined
  if (main) out.push({ id: 'pad:' + main.p.id, min: 5, title: PATTERNS[main.p.id].label, why: `Aconteceu em ${main.p.games} de ${recs.length} partidas. ${main.act!.label}.`, href: main.act!.href, icon: 'alvo' })
  else if (!cic || ph?.k === 'fim') out.push({ id: 'tat', min: 5, title: 'Táticas do seu nível', why: recs.length ? 'Nenhuma dificuldade recorrente pendente hoje.' : 'Analise suas partidas para o plano mirar nos seus erros.', href: '#/taticas/trilha', icon: 'taticas' })
  if (dueRep) out.push({ id: 'rep', min: 5, title: `Revisar ${dueRep} ${dueRep === 1 ? 'linha' : 'linhas'} de abertura`, why: 'Linhas do seu repertório que venceram hoje.', href: '#/aberturas', icon: 'repertorio' })
  out.push({ id: 'real', min: 5, title: 'Partida real', why: 'Posições misturadas, sem dizer o tema: é assim que a tática aparece no jogo.', href: '#/laboratorio/real', icon: 'taticas' })
  const finals = s.finals ?? {}
  const dueFin = dueFinals(finals, now)
  if (dueFin.length) out.push({ id: 'fin', min: 5, title: `Revisar final: ${themeOf(dueFin[0])!.name}`, why: 'Você passou na prova. Hoje é dia de ver se ainda lembra.', href: `#/finais/tema/${dueFin[0]}/revisao`, icon: 'finais' })
  // finais novos na dose do nível: quem fechou a etapa treina outras coisas até subir
  const level = levelGuess(s)
  const nx = dueFin.length || day % everyDays(level) ? null : nextFinal(finals, s.finalsCourse ?? { steps: {} }, level, now)
  const fin: Task | null = !nx || nx.kind === 'pausa' || nx.kind === 'revisao' ? null
    : nx.kind === 'tema' ? { id: 'fin', min: 5, title: `Final: ${nx.theme.name}`, why: nx.theme.can, href: `#/finais/tema/${nx.theme.id}`, icon: 'finais' }
      : { id: 'fin', min: 5, title: `Prova da etapa: ${nx.step.name}`, why: nx.kind === 'sondar' ? 'Mostre que já sabe e siga adiante.' : 'Você passou em todos os temas dela. Falta juntar tudo.', href: `#/finais/etapa/${nx.step.id}`, icon: 'finais' }
  const alt: Task[] = [
    { id: 'visao', min: 5, title: 'Laboratório de visão', why: 'Xeques, capturas e casas de fuga em posições novas.', href: '#/laboratorio/visao', icon: 'raiox' },
    ...(fin ? [fin] : []),
    { id: 'sac', min: 5, title: 'Sacrifícios: funciona ou não?', why: 'Separar o sacrifício correto do bonito.', href: '#/laboratorio/sacrificios', icon: 'dica' },
    { id: 'prof', min: 5, title: 'O que ele quer?', why: 'Achar a ameaça antes de escolher o seu lance.', href: '#/laboratorio/profilaxia', icon: 'alerta' },
    { id: 'calc', min: 5, title: 'Teste de cálculo', why: 'Ver, calcular e avaliar em separado.', href: '#/treinador/calculo', icon: 'revisar' },
  ]
  const reps: RepGame[] = recs.map((r) => ({ color: r.color, result: r.result, moves: r.moves, url: r.url, family: r.family, losses: new Map(r.my.map((m) => [m.ply, m.loss])) }))
  const b = recs.length >= 10 ? [...breaks(repertoire(reps, 'w')), ...breaks(repertoire(reps, 'b'))].filter((x) => x.kind !== 'aposta').sort((x, y) => y.n - x.n)[0] : undefined
  if (b) alt.unshift({ id: 'abre', min: 5, title: `Abertura: ${b.family}`, why: `Você perde terreno aqui em ${b.n} partidas.`, href: '#/treinador/repertorio', icon: 'repertorio' })
  if (top.length > 1) alt.unshift({ id: 'pad2:' + top[(day + 1) % top.length].p.id, min: 5, title: PATTERNS[top[(day + 1) % top.length].p.id].label, why: 'Sua segunda prioridade.', href: top[(day + 1) % top.length].act!.href, icon: 'alvo' })
  for (let i = 0; out.reduce((x, t) => x + t.min, 0) < minutes && i < alt.length; i++) out.push(alt[(i + (top.length > 1 ? 0 : day)) % alt.length])
  const fit: Task[] = []
  let left = minutes
  for (const t of out) if (t.min <= left) {
    fit.push(t)
    left -= t.min
  }
  return fit
}
