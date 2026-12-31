/** O plano do dia: junta revisões, dificuldades, repertório e finais no tempo que o aluno tem. */
import { patterns, breaks, repertoire, PATTERNS, type RepGame } from './coach'
import { temaDe } from './semana'
import { masteryOf, nextAction } from './mastery'
import { dueItems, type State } from './store'
import { dueFinals, levelGuess, nextFinal, split, themeOf } from './finais'
import { addDays, dayOf, phase, restDays, type Campaign } from './ciclos'
import type { GameRecord } from './record'
import type { Report } from './profile'
import type { IconName } from '../components/Icon'

export interface Focus { title: string; why: string; route: string }
/** Os focos do Raio-X espalhados pelos próximos dias: um por dia, dentro do tempo do dia. No descanso integral dos ciclos, nenhum. */
export function weekFocus(plan: Focus[], day: string, c?: Campaign, n = 7): { day: string; focus: Focus | null; rest: boolean }[] {
  const rest = new Set(c ? restDays(c) : [])
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(day, i)
    const off = rest.has(d)
    return { day: d, rest: off, focus: off || !plan.length ? null : plan[Math.floor(Date.parse(d) / 864e5) % plan.length] }
  })
}
/** O foco do dia entrou mesmo no treino? O cartão da semana só promete o que a agenda tem. */
export const hasFocus = (tasks: Task[], f: Focus) => tasks.some((t) => t.href === f.route)
/** Foco que ficou de fora: o que ocupou o dia e, se houver, com quantos minutos ele entra. */
export function postponed(tasks: Task[], f: Focus, minutes: number, at: (min: number) => Task[]): string {
  const fit = TIMES.find((t) => t > minutes && hasFocus(at(t), f))
  const took = tasks.map((t) => t.title.toLowerCase()).slice(0, 3).join('; ')
  return `Adiado: os ${minutes} minutos de hoje foram para ${took}.${fit ? ` Com ${fit} minutos, ele entra.` : ''}`
}
export interface Task { id: string; min: number; title: string; why: string; href: string; icon: IconName; /** exercícios que fecham a tarefa, quando se sabe */ n?: number }
export const TIMES = [15, 20, 40] as const

export function buildPlan(s: Pick<State, 'srs' | 'repertoire' | 'training' | 'puzzle' | 'labs' | 'endgames'> & Partial<Pick<State, 'finals' | 'finalsCourse' | 'ciclos' | 'skills' | 'profile' | 'semana'>>, recs: GameRecord[], minutes: number, now = Date.now()): Task[] {
  const out: Task[] = []
  // ciclos em curso: são a tática do dia; no modo fiel, o dia de descanso é sem xadrez
  const cic = s.ciclos?.cur
  const ph = cic && phase(cic, dayOf(now))
  if (cic && restDays(cic).includes(dayOf(now))) return [{ id: 'desc', min: 5, title: 'Dia de descanso', why: 'Entre um ciclo e outro, um dia inteiro sem xadrez. Nada obrigatório hoje, e a ofensiva continua. Retome amanhã.', href: '#/taticas/ciclos', icon: 'check' }]
  const cycle: Task | null = !cic || !ph || ph.k === 'descanso' ? null
    : ph.k === 'ativo' ? (ph.doneToday >= ph.today ? null : { id: 'cic', min: 10, title: `Ciclo ${ph.n}: ${ph.today - ph.doneToday} posições`, why: `${ph.done} de ${ph.total} feitas. Mesmo conjunto, mesma ordem.`, href: '#/taticas/ciclos/treino', icon: 'taticas', n: ph.today - ph.doneToday })
      : ph.k === 'fim' && !ph.test && !ph.redo ? null : { id: 'cic', min: 10, title: ph.k === 'pronto' ? `Começar o ciclo ${ph.n}` : 'Próximo passo dos ciclos', why: 'O descanso acabou.', href: '#/taticas/ciclos', icon: 'taticas' }
  if (cycle?.why === 'O descanso acabou.' && ph?.k !== 'pronto') cycle.why = 'Há uma prova ou uma escolha esperando você.'
  // táticas e finais dividem o tempo dos dois cursos conforme o nível; sem final hoje, o tempo fica com a tática
  const level = levelGuess(s)
  const day = Math.floor(Date.parse(dayOf(now)) / 864e5)
  const share = split(minutes, level, day)
  const finals = s.finals ?? {}
  const dueFin = dueFinals(finals, now)
  const nx = dueFin.length || !share.finals ? null : nextFinal(finals, s.finalsCourse ?? { steps: {} }, level, now)
  const finMin = Math.max(5, share.finals)
  const fin: Task | null = dueFin.length ? { id: 'fin', min: finMin, title: `Revisar final: ${themeOf(dueFin[0])!.name}`, why: 'Você passou na prova. Hoje é dia de ver se ainda lembra.', href: `#/finais/tema/${dueFin[0]}/revisao`, icon: 'finais' }
    // finais novos na dose do nível: quem fechou a etapa treina outras coisas até subir
    : !nx || nx.kind === 'pausa' || nx.kind === 'revisao' ? null
      : nx.kind === 'tema' ? { id: 'fin', min: finMin, title: `Final: ${nx.theme.name}`, why: nx.theme.can, href: `#/finais/tema/${nx.theme.id}`, icon: 'finais' }
        : { id: 'fin', min: finMin, title: `Prova da etapa: ${nx.step.name}`, why: nx.kind === 'sondar' ? 'Mostre que já sabe e siga adiante.' : 'Você passou em todos os temas dela. Falta juntar tudo.', href: `#/finais/etapa/${nx.step.id}`, icon: 'finais' }
  const tacMin = Math.max(5, share.tactics + share.finals - (fin ? fin.min : 0))
  if (cycle) out.push({ ...cycle, min: tacMin })
  const due = dueItems(s.srs).length
  const dueRep = dueItems(s.repertoire).length
  if (due) out.push({ id: 'rev', min: 5, title: `Revisar ${Math.min(due, 10)} ${due === 1 ? 'posição' : 'posições'}`, why: 'Está na hora de provar que você lembra.', href: '#/taticas/revisao', icon: 'revisao', n: Math.min(due, 10) })
  const pats = patterns(recs).map((p) => ({ p, m: masteryOf(p, recs, s.training, s.srs, now) }))
  // impacto = frequência x custo; o que está em observação ou consolidado não ocupa o dia
  const open = pats.map((x) => ({ ...x, act: nextAction(x.p, x.m) })).filter((x) => x.act)
  // o tema do dia muda, para não repetir só o primeiro da lista
  const foco = weekFocus((s.profile?.report as Report | undefined)?.plan ?? [], dayOf(now), cic, 1)[0].focus
  const top = open.slice(0, 3)
  // o tema da semana manda; sem ele, as três maiores dificuldades se alternam
  const tema = s.semana?.tema ?? ''
  const main = open.find((x) => 'pad:' + x.p.id === tema) ?? (top.length ? top[day % top.length] : undefined)
  const livre = tema && !tema.startsWith('pad:') ? temaDe(tema) : undefined
  if (main) out.push({ id: 'pad:' + main.p.id, min: 5, title: PATTERNS[main.p.id].label, why: `Aconteceu em ${main.p.games} de ${recs.length} partidas. ${main.act!.label}.`, href: main.act!.href, icon: 'alvo' })
  else if (!cic || ph?.k === 'fim') out.push({ id: 'tat', min: tacMin, title: livre ? `Táticas: ${livre.nome.toLowerCase()}` : 'Táticas do seu nível', why: livre ? 'É o tema desta semana.' : recs.length ? 'Nenhuma dificuldade recorrente pendente hoje.' : 'Analise suas partidas para o plano mirar nos seus erros.', href: livre ? `#/taticas/tema/${tema}` : '#/taticas/trilha', icon: 'taticas' })
  if (fin) out.push(fin)
  if (foco && !out.some((t) => t.href === foco.route)) out.push({ id: 'foco:' + foco.route, min: 5, title: foco.title, why: foco.why, href: foco.route, icon: 'raiox' })
  if (dueRep) out.push({ id: 'rep', min: 5, title: `Revisar ${dueRep} ${dueRep === 1 ? 'linha' : 'linhas'} de abertura`, why: 'Linhas do seu repertório que venceram hoje.', href: '#/aberturas', icon: 'repertorio', n: Math.min(dueRep, 10) })
  out.push({ id: 'real', min: 5, title: 'Partida real', why: 'Posições misturadas, sem dizer o tema: é assim que a tática aparece no jogo.', href: '#/laboratorio/real', icon: 'taticas' })
  const alt: Task[] = [
    { id: 'visao', min: 5, title: 'Laboratório de visão', why: 'Xeques, capturas e casas de fuga em posições novas.', href: '#/laboratorio/visao', icon: 'raiox' },
    { id: 'sac', min: 5, title: 'Sacrifícios: funciona ou não?', why: 'Separar o sacrifício correto do bonito.', href: '#/laboratorio/sacrificios', icon: 'dica' },
    { id: 'prof', min: 5, title: 'O que ele quer?', why: 'Achar a ameaça antes de escolher o seu lance.', href: '#/laboratorio/profilaxia', icon: 'alerta' },
    { id: 'calc', min: 5, title: 'Teste de cálculo', why: 'Ver, calcular e avaliar em separado.', href: '#/treinador/calculo', icon: 'revisar' },
  ]
  const reps: RepGame[] = recs.map((r) => ({ color: r.color, result: r.result, moves: r.moves, url: r.url, family: r.family, losses: new Map(r.my.map((m) => [m.ply, m.loss])) }))
  const b = recs.length >= 10 ? [...breaks(repertoire(reps, 'w')), ...breaks(repertoire(reps, 'b'))].filter((x) => x.kind !== 'aposta').sort((x, y) => y.n - x.n)[0] : undefined
  if (b) alt.unshift({ id: 'abre', min: 5, title: `Abertura: ${b.family}`, why: `Você perde terreno aqui em ${b.n} partidas.`, href: '#/treinador/repertorio', icon: 'repertorio' })
  const outra = top.length > 1 ? [1, 2].map((i) => top[(day + i) % top.length]).find((x) => x.p.id !== main?.p.id) : undefined
  if (outra) alt.unshift({ id: 'pad2:' + outra.p.id, min: 5, title: PATTERNS[outra.p.id].label, why: 'Outra das suas dificuldades mais frequentes.', href: outra.act!.href, icon: 'alvo' })
  const free = alt.filter((t) => !out.some((x) => x.href === t.href))
  for (let i = 0; out.reduce((x, t) => x + t.min, 0) < minutes && i < free.length; i++) out.push(free[(i + (top.length > 1 ? 0 : day)) % free.length])
  const fit: Task[] = []
  let left = minutes
  // a mesma página não entra duas vezes: uma revisão que também é foco ou missão conta uma só
  for (const t of out) if (t.min <= left && !fit.some((x) => x.href === t.href)) {
    fit.push(t)
    left -= t.min
  }
  return fit
}
