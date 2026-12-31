/** Patentes: constância (bandeiras) e aprendizado (provas da semana vencidas). Patente ganha não se perde e não é rating. */
import type { State } from './store'

export interface Patente { nome: string; icon: string; /** bandeiras */ b: number; /** provas vencidas */ p: number }
export const PATENTES: Patente[] = [
  { nome: 'Peão', icon: 'wP', b: 0, p: 0 },
  { nome: 'Cavalo', icon: 'wN', b: 10, p: 1 },
  { nome: 'Bispo', icon: 'wB', b: 30, p: 3 },
  { nome: 'Torre', icon: 'wR', b: 70, p: 7 },
  { nome: 'Dama', icon: 'wQ', b: 130, p: 13 },
  { nome: 'Rei', icon: 'wK', b: 220, p: 20 },
]
/** Quem já tinha pontos antes das patentes entra na equivalente. */
export const pisoDoXp = (xp: number) => [500, 1200, 2500, 5000, 9000].filter((x) => xp >= x).length

type S = Pick<State, 'bandeiras' | 'selos' | 'patente'>
export function patenteDe(s: S) {
  const b = Object.keys(s.bandeiras).length, p = Object.keys(s.selos).length
  let i = Math.min(PATENTES.length - 1, s.patente.piso)
  while (PATENTES[i + 1] && b >= PATENTES[i + 1].b && p >= PATENTES[i + 1].p) i++
  const cur = PATENTES[i]
  const next = PATENTES[i + 1] as Patente | undefined
  const parte = (v: number, a: number, z: number) => Math.min(1, Math.max(0, (v - a) / (z - a)))
  return { i, ...cur, next, bandeiras: b, provas: p, progress: next ? (parte(b, cur.b, next.b) + parte(p, cur.p, next.p)) / 2 : 1 }
}

/** Cores do tabuleiro. As três primeiras são de todos; as outras chegam com a patente. */
export const TABULEIROS = {
  verde: { nome: 'Verde', cores: ['#EBECD0', '#779556'], patente: 0 },
  madeira: { nome: 'Madeira', cores: ['#F0D9B5', '#B58863'], patente: 0 },
  azul: { nome: 'Azul', cores: ['#DEE3E6', '#8CA2AD'], patente: 0 },
  grafite: { nome: 'Grafite', cores: ['#D9D9D4', '#8B8F92'], patente: 1 },
  violeta: { nome: 'Violeta', cores: ['#E9E1F2', '#9A83BD'], patente: 2 },
  rubi: { nome: 'Rubi', cores: ['#F3DFD8', '#B9736A'], patente: 3 },
  mar: { nome: 'Mar', cores: ['#DDEBE8', '#5F9A98'], patente: 4 },
  latao: { nome: 'Latão', cores: ['#F4E9CB', '#BD995B'], patente: 5 },
} as const
export type Tabuleiro = keyof typeof TABULEIROS
