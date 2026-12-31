/**
 * A missão do dia: até três passos tirados do plano. O passo fica feito com treino de verdade
 * (exercícios respondidos ou tempo ativo), não por ter sido aberto. Missão cumprida vale uma bandeira por dia.
 */
import { PATTERNS } from './coach'
import { patenteDe } from './patentes'
import type { Task } from './plan'
import { toast } from './router'
import { gainXp, getState, setState, today, type State } from './store'

export interface Passo extends Task { /** exercícios que bastam */ alvo: number; /** exercícios respondidos */ feitos: number; /** segundos de treino ativo */ secs: number }
export interface Missao { day: string; nome: string; por: string; passos: Passo[]; extras: Passo[]; /** último passo aberto */ cur: string }
export const PASSOS = 3
export const PREMIO = 100
/** Parte do tempo previsto que já fecha o passo: quem treina rápido não fica preso ao relógio. */
const PARTE = 0.6

export const semMissao = (): Missao => ({ day: '', nome: '', por: '', passos: [], extras: [], cur: '' })
export const andamento = (p: Passo) => Math.min(1, Math.max(p.feitos / p.alvo, p.secs / (p.min * 60 * PARTE)))
export const feito = (p: Passo) => andamento(p) >= 1
export const cumprida = (m: Missao) => m.passos.length > 0 && m.passos.every(feito)
const mexido = (p: Passo) => p.feitos > 0 || p.secs > 0

/** O nome vem do que mais importa no dia: a dificuldade das partidas, depois os cursos. */
export function nomear(l: Task[]): Pick<Missao, 'nome' | 'por'> {
  const t = ['prova', 'pad:', 'cic', 'foco:', 'fin', 'tat'].map((k) => l.find((x) => x.id.startsWith(k))).find(Boolean) ?? l[0]
  if (!t) return { nome: '', por: '' }
  const p = t.id.startsWith('pad:') ? PATTERNS[t.id.slice(4)]?.label : undefined
  const nome = !p ? t.title : p.startsWith('Não ') ? p[4].toUpperCase() + p.slice(5) : `Parar de ${p[0].toLowerCase()}${p.slice(1)}`
  return { nome, por: t.why }
}

/** Monta a missão a partir do plano. Depois do primeiro exercício ela não muda mais até o fim do dia. */
export function montar(cur: Missao, tasks: Task[], day: string): Missao {
  const hoje = cur.day === day ? cur : semMissao()
  const antes = [...hoje.passos, ...hoje.extras]
  const passo = (t: Task): Passo => antes.find((p) => p.id === t.id && mexido(p)) ?? { ...t, alvo: t.n ?? t.min * 2, feitos: 0, secs: 0 }
  const novos = tasks.filter((t) => t.id !== 'desc').map(passo)
  const presa = hoje.passos.some(mexido)
  const passos = presa ? hoje.passos : novos.slice(0, PASSOS)
  const extras = [...hoje.extras.filter(mexido), ...novos].filter((p, i, l) => !passos.some((x) => x.id === p.id || x.href === p.href) && l.findIndex((x) => x.id === p.id) === i)
  const m: Missao = { day, ...(presa ? { nome: hoje.nome, por: hoje.por } : nomear(passos)), passos, extras, cur: hoje.cur }
  return JSON.stringify(m) === JSON.stringify(cur) ? cur : m
}

/** De qual passo é esta página? O endereço mais específico ganha; sem ele, vale o último passo aberto na mesma área. */
export function passoDe(m: Missao, hash: string): Passo | undefined {
  const at = hash.replace(/\?.*$/, '')
  const all = [...m.passos, ...m.extras]
  const dono = all.filter((p) => at === p.href || at.startsWith(p.href + '/')).sort((a, b) => b.href.length - a.href.length)[0]
  if (dono) return dono
  const area = at.split('/')[1]
  return all.find((p) => p.id === m.cur && p.href.split('/')[1] === area)
}
export function somar(m: Missao, hash: string, exercicios: number, secs: number): Missao {
  const p = passoDe(m, hash)
  if (!p) return m
  const mais = (l: Passo[]) => l.map((x) => (x === p ? { ...x, feitos: x.feitos + exercicios, secs: x.secs + secs } : x))
  return { ...m, passos: mais(m.passos), extras: mais(m.extras) }
}

/** Avisa quando o que aconteceu dentro de `fn` subiu a patente. */
export function comPatente(fn: () => void) {
  const antes = patenteDe(getState()).i
  fn()
  const p = patenteDe(getState())
  if (p.i > antes) toast(`Nova patente: ${p.nome}.`)
}
/** Conta exercícios respondidos ou tempo ativo no passo da página aberta e entrega a bandeira quando a missão fecha. */
export function treinou(exercicios: number, secs = 0) {
  const d = today()
  const { missao } = getState()
  if (missao.day !== d) return
  const m = somar(missao, typeof window === 'undefined' ? '' : window.location.hash, exercicios, secs)
  if (m === missao) return
  setState((s) => { s.missao = m })
  if (cumprida(m) && !getState().bandeiras[d]) {
    comPatente(() => {
      setState((s) => { s.bandeiras = { ...s.bandeiras, [d]: m.nome } })
      gainXp(PREMIO)
      toast('Missão cumprida. A bandeira de hoje é sua.')
    })
  }
}
export const abrir = (t: Task) => setState((s) => { s.missao = { ...s.missao, cur: t.id } })
export const totalBandeiras = (s: Pick<State, 'bandeiras'>) => Object.keys(s.bandeiras).length
