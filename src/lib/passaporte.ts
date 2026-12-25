/**
 * Passaporte de competências: o que cada uma já provou, de onde veio a prova e qual é o próximo passo.
 * Só reúne dados que já existem. Nada aqui é nota nem rating, e aula lida nunca vira domínio.
 */
import { METRICS, metrics, MIN_N, binomTail, br } from './coach'
import { advantageReport } from './advantage'
import { evidenceOf, type Evidence, type SkillName } from './evidencia'
import { GOALS } from './ciclos'
import { EXAM_NEED, levelGuess, levelIndex, masters, required, stageOf } from './finais'
import { STEPS, type Theme } from '../data/finais-temas'
import { SKILLS } from './skills'
import { repertoireLines } from './lines'
import type { GameRecord } from './record'
import type { Report, TimeClass } from './profile'
import type { State } from './store'

/** Mude a versão quando uma competência for criada, dividida ou retirada. */
export const TAXONOMIA = 1
export type Area = 'Tática' | 'Finais' | 'Jogo' | 'Aberturas'
export interface Comp { id: string; name: string; area: Area; what: string; /** competências que vêm antes */ req: string[]; train: string }
export const COMPS: Comp[] = [
  { id: 'tatica', name: 'Visão tática', area: 'Tática', what: 'Ver golpes de uma posição sem aviso.', req: [], train: '#/taticas' },
  { id: 'calculo', name: 'Cálculo', area: 'Tática', what: 'Seguir a linha até o fim e avaliar a posição que sobra.', req: ['tatica'], train: '#/treinador/calculo' },
  { id: 'defesa', name: 'Defesa e profilaxia', area: 'Tática', what: 'Perceber a ameaça e recusar o golpe que não funciona.', req: ['tatica'], train: '#/laboratorio/profilaxia' },
  { id: 'finais-mates', name: 'Mates básicos', area: 'Finais', what: 'Dar mate com vantagem decisiva sem afogar.', req: [], train: '#/finais' },
  { id: 'finais-peoes', name: 'Finais de peões', area: 'Finais', what: 'Oposição, casas-chave, corridas e passados.', req: ['finais-mates'], train: '#/finais' },
  { id: 'finais-torres', name: 'Finais de torres', area: 'Finais', what: 'Lucena, Philidor e as posições em volta delas.', req: ['finais-peoes'], train: '#/finais' },
  { id: 'finais-pecas', name: 'Finais com outras peças', area: 'Finais', what: 'Bispos, cavalos, damas e trocas para ganhar ou salvar.', req: ['finais-peoes'], train: '#/finais' },
  { id: 'estrategia', name: 'Estratégia e estrutura', area: 'Jogo', what: 'Escolher um plano quando não há golpe.', req: ['tatica'], train: '#/estrategia' },
  { id: 'conversao', name: 'Conversão de vantagem', area: 'Jogo', what: 'Ganhar as partidas ganhas.', req: ['tatica', 'finais-mates'], train: '#/treinador/vantagens' },
  { id: 'resiliencia', name: 'Resiliência', area: 'Jogo', what: 'Salvar posições ruins e jogar bem depois de perder.', req: ['defesa'], train: '#/treinador/vantagens/piores' },
  { id: 'tempo', name: 'Gestão do tempo', area: 'Jogo', what: 'Ter relógio para pensar quando importa.', req: [], train: '#/treinador/habitos' },
  { id: 'aberturas-brancas', name: 'Aberturas de brancas', area: 'Aberturas', what: 'Lembrar as suas linhas e sair bem delas.', req: [], train: '#/aberturas' },
  { id: 'aberturas-pretas', name: 'Aberturas de pretas', area: 'Aberturas', what: 'Lembrar as suas linhas e sair bem delas.', req: [], train: '#/aberturas' },
]

export type Level = 'sem' | 'diagnosticada' | 'compreendida' | 'praticada' | 'dominada' | 'consolidada' | 'reforco'
export const LEVELS: Record<Level, string> = { sem: 'Sem evidência', diagnosticada: 'Diagnosticada', compreendida: 'Compreendida', praticada: 'Praticada', dominada: 'Dominada', consolidada: 'Consolidada', reforco: 'Precisa de reforço' }
export const MEANS: Record<Level, string> = {
  sem: 'ainda não há nada observado.', diagnosticada: 'já há observações, mas nenhuma prova de que ela foi aprendida.', compreendida: 'a teoria foi vista. Isso não prova que você consegue usar.', praticada: 'os exercícios vão bem.',
  dominada: 'passou numa prova com posições que não estavam no treino.', consolidada: 'passou na prova e lembrou depois de um intervalo.', reforco: 'uma prova ou revisão recente falhou. Só ela volta a ser estudada.',
}
export const ORDER: Level[] = ['reforco', 'sem', 'diagnosticada', 'compreendida', 'praticada', 'dominada', 'consolidada']
export type Kind = 'partidas' | 'teoria' | 'pratica' | 'prova' | 'memoria'
export const KINDS: Record<Kind, string> = { partidas: 'Nas partidas', teoria: 'Teoria', pratica: 'Prática', prova: 'Prova', memoria: 'Memória' }
/** ok: null quando a observação existe mas ainda não basta para dizer sim ou não */
export interface Proof { kind: Kind; ok: boolean | null; text: string; n: number; small?: boolean; at?: number; href?: string }
export interface Entry { comp: Comp; level: Level; proofs: Proof[]; next: { href: string; label: string; why: string } }

const pct = (a: number, b: number) => (b ? (100 * a) / b : 0)
const many = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const dayMs = (d: string) => Date.parse(d + 'T12:00:00')

/** O degrau sai só das provas. Falha de memória ou de prova depois do último acerto pede reforço. */
export function levelOf(proofs: Proof[]): Level {
  const of = (k: Kind) => proofs.filter((p) => p.kind === k)
  const yes = (k: Kind) => of(k).some((p) => p.ok) && !of(k).some((p) => p.ok === false)
  if (of('memoria').some((p) => p.ok === false)) return 'reforco'
  if (yes('prova')) return yes('memoria') ? 'consolidada' : 'dominada'
  if (of('prova').some((p) => p.ok === false)) return 'reforco'
  if (yes('pratica')) return 'praticada'
  if (yes('teoria')) return 'compreendida'
  return proofs.some((p) => p.kind === 'partidas' && p.n > 0) || of('pratica').length || of('teoria').length ? 'diagnosticada' : 'sem'
}

type S = Pick<State, 'puzzle' | 'calc' | 'labs' | 'lessons' | 'repertoire' | 'studies' | 'finals' | 'finalsCourse' | 'ciclos' | 'skills' | 'profile'>
const FAMILY: Record<string, (t: Theme) => boolean> = {
  'finais-mates': (t) => t.kind === 'Mates', 'finais-peoes': (t) => t.kind === 'Peões', 'finais-torres': (t) => t.kind === 'Torres', 'finais-pecas': (t) => !['Mates', 'Peões', 'Torres'].includes(t.kind),
}
/** Temas da família até a etapa do nível do aluno. */
export function familyThemes(id: string, rating: number): Theme[] {
  const upto = STEPS.slice(0, levelIndex(rating) + 1).flatMap(required).filter(FAMILY[id])
  return upto.length ? upto : STEPS.flatMap(required).filter(FAMILY[id]).slice(0, 1)
}

export function passport(s: S, recs: GameRecord[], now = Date.now()): Entry[] {
  const report = s.profile.report as Report | undefined
  const ev = report ? evidenceOf(report) : undefined
  const m = recs.length ? metrics(recs) : undefined
  const radar = (name: SkillName): Proof[] => {
    const e: Evidence | undefined = ev?.[name]
    if (!e || e.v === undefined) return []
    return [{ kind: 'partidas', ok: null, n: e.n, small: e.conf === 'baixa', text: `Medida do Raio-X com ${e.n} ${e.unit}.`, href: e.href }]
  }
  const metric = (id: 'criticas' | 'ameacas'): Proof[] => {
    const x = m?.[id]
    if (!x || !x.n) return []
    const d = METRICS.find((y) => y.id === id)!
    return [{ kind: 'partidas', ok: null, n: x.n, small: x.n < MIN_N[id], text: `${d.label}: ${br(x.v)} ${d.unit}, em ${x.n}.`, href: id === 'ameacas' ? '#/treinador/ameacas' : '#/treinador/criticos' }]
  }
  const lab = (ids: string[], name: string, href: string): Proof[] => {
    const l = ids.map((i) => s.labs[i]).filter(Boolean)
    const ok = l.reduce((a, x) => a + x.ok, 0), n = l.reduce((a, x) => a + x.total, 0)
    return n ? [{ kind: 'pratica', ok: n < 10 ? null : pct(ok, n) >= 70, n, small: n < 20, text: `${name}: ${ok} de ${n}.`, href }] : []
  }
  const placed = (ids: string[]): Proof[] => ids.filter((i) => s.skills[i]).map((i) => ({ kind: 'pratica' as const, ok: null, n: 1, at: s.skills[i].at, text: `Prova de competências, “${SKILLS.find((x) => x.id === i)?.name}”: nível ${s.skills[i].level} de 5.`, href: '#/laboratorio/competencias' }))
  const c = s.ciclos.cur
  const tests = c?.tests ?? []

  const finals = (id: string): { proofs: Proof[]; next?: Entry['next'] } => {
    const l = familyThemes(id, levelGuess(s))
    const st = l.map((t) => ({ t, f: s.finals[t.id], g: stageOf(s.finals[t.id]) }))
    const seen = st.filter((x) => x.g !== 'novo')
    const passed = st.filter((x) => x.f?.passed)
    const own = st.filter((x) => masters(x.f))
    // errou na prova da etapa e ainda não refez o tema
    const miss = st.filter((x) => Object.values(s.finalsCourse.steps).some((y) => y.miss.includes(x.t.id)))
    const redo = st.filter((x) => x.g === 'rever')
    const kept = st.filter((x) => x.f?.srs?.kept && !x.f.reopen)
    const out: Proof[] = []
    const of = `${l.length} do seu nível`
    if (id === 'finais-mates' || id === 'finais-peoes') out.push(...radar('Finais'))
    if (seen.length) {
      const ok = seen.reduce((a, x) => a + x.f!.ok, 0), n = seen.reduce((a, x) => a + x.f!.total, 0)
      out.push({ kind: 'teoria', ok: seen.length === l.length ? true : null, n: seen.length, text: `${many(seen.length, 'tema aberto', 'temas abertos')} de ${of}.`, href: '#/finais' })
      if (n) out.push({ kind: 'pratica', ok: seen.length === l.length ? pct(ok, n) >= 70 : null, n, small: n < 20, text: `Exercícios: ${ok} de ${n}.`, href: '#/finais' })
    }
    if (passed.length) out.push({ kind: 'prova', ok: own.length === l.length ? true : null, n: passed.length, text: `Prova concluída em ${passed.length} de ${of}. Dominados, com prova alta e jogo sem ajuda: ${own.length}.`, href: '#/finais' })
    if (miss.length) out.push({ kind: 'prova', ok: false, n: miss.length, text: `Errou na prova da etapa: ${miss.map((x) => x.t.name).join(', ')}.`, href: `#/finais/tema/${miss[0].t.id}` })
    if (redo.length) out.push({ kind: 'memoria', ok: false, n: redo.length, at: Math.max(...redo.map((x) => x.f!.reopen!)), text: `Falhou na revisão: ${redo.map((x) => x.t.name).join(', ')}.`, href: `#/finais/tema/${redo[0].t.id}` })
    else if (kept.length) out.push({ kind: 'memoria', ok: kept.length === l.length ? true : null, n: kept.length, text: `Lembrados na revisão: ${kept.length} de ${of}.`, href: '#/finais' })
    const todo = redo[0] ?? miss[0] ?? st.find((x) => !x.f?.passed) ?? st.find((x) => !masters(x.f))
    return { proofs: out, next: todo && { href: `#/finais/tema/${todo.t.id}${todo.f?.passed && !redo.length && !miss.length ? '/jogar' : ''}`, label: todo.t.name, why: redo.length ? 'A última revisão deste tema falhou.' : miss.length ? 'Errou este tema na prova da etapa.' : todo.f?.passed ? 'Falta jogar posições até o fim sem ajuda.' : `Falta a prova deste tema: ${EXAM_NEED} acertos.` } }
  }

  const proofs = (id: string): { proofs: Proof[]; next?: Entry['next'] } => {
    switch (id) {
      case 'tatica': {
        const { solved, attempts } = s.puzzle
        const fresh = tests.filter((t) => t.kind === 'final' || t.kind === 'novo').pop()
        const keep = tests.filter((t) => t.kind === 'lembrar').pop()
        return { proofs: [
          ...radar('Tática'), ...placed(['mate', 'material', 'combinar', 'ataque']),
          ...(attempts ? [{ kind: 'pratica' as const, ok: attempts < 20 ? null : pct(solved, attempts) >= 60, n: attempts, small: attempts < 40, text: `Puzzles: ${solved} de ${attempts} resolvidos.`, href: '#/taticas' }] : []),
          ...(fresh ? [{ kind: 'prova' as const, ok: pct(fresh.ok, fresh.n) >= GOALS.fresh, n: fresh.n, at: dayMs(fresh.day), text: `Posições novas, depois dos ciclos: ${fresh.ok} de ${fresh.n}.`, href: '#/taticas/ciclos' }] : []),
          ...(keep ? [{ kind: 'memoria' as const, ok: pct(keep.ok, keep.n) >= GOALS.keep, n: keep.n, at: dayMs(keep.day), text: `Memória do conjunto: ${keep.ok} de ${keep.n}.`, href: '#/taticas/ciclos' }] : []),
        ], next: { href: '#/taticas/ciclos', label: c ? 'Continuar os ciclos' : 'Começar os ciclos', why: 'A prova com posições novas vem depois dos ciclos.' } }
      }
      case 'calculo': {
        const n = s.calc.reduce((a, x) => a + x.n, 0), ok = s.calc.reduce((a, x) => a + x.avaliar, 0)
        return { proofs: [...metric('criticas'), ...(n ? [{ kind: 'pratica' as const, ok: n < 10 ? null : pct(ok, n) >= 60, n, small: n < 20, at: Math.max(...s.calc.map((x) => x.at)), text: `Teste de cálculo: avaliou certo ${ok} de ${n} posições finais.`, href: '#/treinador/calculo' }] : [])] }
      }
      case 'defesa': {
        const tr = [...(s.ciclos.entry ? [s.ciclos.entry] : []), ...tests].filter((t) => t.traps[1]).pop()
        return { proofs: [...metric('ameacas'), ...placed(['defesa']), ...lab(['profilaxia'], 'O que ele quer?', '#/laboratorio/profilaxia'), ...(tr ? [{ kind: 'pratica' as const, ok: null, n: tr.traps[1], small: true, at: dayMs(tr.day), text: `Armadilhas evitadas na última prova: ${tr.traps[0]} de ${tr.traps[1]}.`, href: '#/taticas/ciclos' }] : [])] }
      }
      case 'estrategia': {
        const done = Object.values(s.lessons).filter((x) => x.done)
        return { proofs: [...radar('Meio-jogo'), ...(done.length ? [{ kind: 'teoria' as const, ok: done.length >= 3 ? true : null, n: done.length, text: `${many(done.length, 'lição concluída', 'lições concluídas')}.`, href: '#/estrategia' }] : []), ...lab(['trocas'], 'Trocar ou manter?', '#/laboratorio/trocas')] }
      }
      case 'conversao': {
        const a = advantageReport(recs)
        return { proofs: a.wins.length ? [{ kind: 'partidas', ok: null, n: a.wins.length, small: a.wins.length < 10, text: `Venceu ${a.converted} de ${a.wins.length} partidas em que teve vantagem clara.`, href: '#/treinador/vantagens' }] : [] }
      }
      case 'resiliencia': {
        const a = advantageReport(recs)
        return { proofs: [...radar('Resiliência'), ...(a.saves.length ? [{ kind: 'partidas' as const, ok: null, n: a.saves.length, small: a.saves.length < 10, text: `Salvou ${a.saved} de ${a.saves.length} posições claramente piores.`, href: '#/treinador/vantagens/piores' }] : [])] }
      }
      case 'tempo': return { proofs: radar('Relógio') }
      case 'aberturas-brancas':
      case 'aberturas-pretas': {
        const color = id === 'aberturas-brancas' ? 'w' : 'b'
        const lines = repertoireLines(s.studies).filter((l) => l.color === color)
        const it = lines.map((l) => s.repertoire[l.id]).filter(Boolean)
        const kept = it.filter((x) => x.kept).length
        const fail = it.filter((x) => !x.reps && x.lapses > 0).length
        const mv = recs.filter((g) => g.color === color).flatMap((g) => g.my.filter((x) => x.phase === 'abertura'))
        return { proofs: [
          ...(mv.length ? [{ kind: 'partidas' as const, ok: null, n: mv.length, small: mv.length < MIN_N.abertura, text: `Perda média de ${br(Math.round((10 * mv.reduce((a, x) => a + x.loss, 0)) / mv.length) / 10)} pontos por lance de abertura, em ${mv.length} lances.`, href: '#/treinador/repertorio' }] : []),
          ...(it.length ? [{ kind: 'pratica' as const, ok: it.some((x) => x.reps > 0) ? true : null, n: it.length, text: `${many(it.length, 'linha treinada', 'linhas treinadas')} de ${lines.length}.`, href: '#/aberturas' }] : []),
          ...(fail ? [{ kind: 'memoria' as const, ok: false, n: fail, text: `${many(fail, 'linha esquecida', 'linhas esquecidas')} na última revisão.`, href: '#/aberturas' }] : kept ? [{ kind: 'memoria' as const, ok: true, n: kept, text: `${many(kept, 'linha lembrada', 'linhas lembradas')} depois do intervalo.`, href: '#/aberturas' }] : []),
        ] }
      }
      default: return finals(id)
    }
  }

  const base = COMPS.map((comp) => { const x = proofs(comp.id); return { comp, proofs: x.proofs.filter((p) => !p.at || p.at <= now), next: x.next } }).map((x) => ({ ...x, level: levelOf(x.proofs) }))
  const rank = (l: Level) => ORDER.indexOf(l)
  return base.map(({ comp, proofs: l, level, next }) => {
    // travou numa prova e a base ainda não foi praticada: o passo é a base
    const weak = level === 'reforco' ? comp.req.map((r) => base.find((b) => b.comp.id === r)!).find((b) => b.level === 'reforco' || rank(b.level) < rank('praticada')) : undefined
    const bad = l.find((p) => p.ok === false)
    return {
      comp, level, proofs: l,
      next: weak ? { href: weak.next?.href ?? weak.comp.train, label: `Voltar à base: ${weak.comp.name}`, why: `${comp.name} depende dela, e ela ainda não foi praticada o bastante.` }
        : next ?? { href: bad?.href ?? comp.train, label: level === 'sem' && !report && comp.area === 'Jogo' ? 'Abrir o treino' : 'Treinar agora', why: bad ? bad.text : l.length ? 'Falta prova suficiente para subir de degrau.' : 'Ainda não há nenhum dado desta competência.' },
    }
  })
}

/* ---------- o treino chegou às partidas? ---------- */
export interface Side { games: number; n: number; errs: number; rate: number }
export interface Move { tc: TimeClass; before: Side; after: Side; status: 'poucas' | 'caiu' | 'subiu' | 'igual' }
/** Decisão que conta: a partida ainda estava em jogo antes do lance. */
export const inPlay = (wp: number) => wp >= 5 && wp <= 95
export const MOVE_NEED = 200
/** Erros por 100 decisões antes e depois do primeiro treino, um ritmo de cada vez e com o mesmo tempo de janela. */
export function effect(games: GameRecord[], since: number, loss = 10, now = Date.now()): Move[] {
  const span = now - since
  const by = new Map<TimeClass, GameRecord[]>()
  for (const g of games) by.set(g.tc, [...(by.get(g.tc) ?? []), g])
  const side = (l: GameRecord[]): Side => {
    const mv = l.flatMap((g) => g.my.filter((x) => inPlay(x.wp)))
    const errs = mv.filter((x) => x.loss >= loss).length
    return { games: l.length, n: mv.length, errs, rate: mv.length ? Math.round((1000 * errs) / mv.length) / 10 : 0 }
  }
  return [...by].map(([tc, l]) => {
    // janela anterior com o mesmo tamanho da posterior, e nunca menor que 30 dias
    const from = since - Math.max(span, 30 * 864e5)
    const before = side(l.filter((g) => g.date < since && g.date >= from))
    const after = side(l.filter((g) => g.date >= since))
    const total = before.errs + after.errs
    const p = after.n / Math.max(1, before.n + after.n)
    const status: Move['status'] = before.n < MOVE_NEED || after.n < MOVE_NEED ? 'poucas' : binomTail(after.errs, total, p) < 0.05 ? 'caiu' : binomTail(before.errs, total, 1 - p) < 0.05 ? 'subiu' : 'igual'
    return { tc, before, after, status }
  }).filter((x) => x.before.n + x.after.n > 0).sort((a, b) => b.before.n + b.after.n - a.before.n - a.after.n)
}
/** O primeiro treino registrado, de qualquer tipo que mira tática. */
export function firstTraining(s: Pick<State, 'training' | 'ciclos'>): number | undefined {
  const l = [...s.training.map((x) => x.at), ...(s.ciclos.cur ? [s.ciclos.cur.id] : []), ...s.ciclos.past.map((p) => p.id)].filter((x) => x > 0)
  return l.length ? Math.min(...l) : undefined
}
