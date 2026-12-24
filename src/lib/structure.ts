/** Estruturas de peões reconhecidas numa posição, sempre do ponto de vista de um lado. */
import { piecesFromFen, FILES, type Color } from './chessutil'

export const STRUCTURES = [
  { id: 'iqp', label: 'Peão da dama isolado', tip: 'Jogue ativo: a casa à frente do peão e as colunas ao lado são suas. Evite trocar as peças leves.' },
  { id: 'isolado', label: 'Outro peão isolado', tip: 'Um peão sem vizinhos precisa de peças para defendê-lo. Troque-o ou avance antes que vire alvo.' },
  { id: 'dobrado', label: 'Peões dobrados', tip: 'Compense com a coluna aberta ou o par de bispos. No final simplificado eles pesam mais.' },
  { id: 'pendentes', label: 'Peões pendentes (c e d)', tip: 'Fortes enquanto ficam lado a lado. O adversário quer forçar um deles a avançar.' },
  { id: 'passado', label: 'Peão passado seu', tip: 'Apoie por trás com a torre e empurre quando a casa da frente estiver livre.' },
  { id: 'passado-adv', label: 'Peão passado do adversário', tip: 'Bloqueie cedo, de preferência com um cavalo, e só depois ataque.' },
  { id: 'ilhas', label: 'Três ou mais ilhas de peões', tip: 'Mais ilhas, mais alvos. Procure trocas de peões que juntem os que sobram.' },
  { id: 'fechado', label: 'Centro fechado', tip: 'O jogo vai para os flancos: ataque na direção em que a sua cadeia aponta.' },
] as const
export type StructureId = (typeof STRUCTURES)[number]['id']

/** Máscara de bits: o bit i liga STRUCTURES[i]. */
export function structureMask(fen: string, me: Color): number {
  // linhas de 1 a 8 vistas por cada lado, para a conta ser igual para as duas cores
  const files: Record<Color, number[][]> = { w: Array.from({ length: 8 }, () => []), b: Array.from({ length: 8 }, () => []) }
  for (const { sq, p } of piecesFromFen(fen)) if (p[1] === 'P') files[p[0] as Color][FILES.indexOf(sq[0])].push(Number(sq[1]))
  const mine = files[me]
  const opp = files[me === 'w' ? 'b' : 'w']
  const has = (f: number[][], i: number) => i >= 0 && i < 8 && f[i].length > 0
  const isolated = (i: number) => has(mine, i) && !has(mine, i - 1) && !has(mine, i + 1)
  const passed = (own: number[][], other: number[][], up: boolean) =>
    own.some((ranks, i) => ranks.some((r) => ![i - 1, i, i + 1].some((j) => has(other, j) && other[j].some((o) => (up ? o > r : o < r)))))
  let islands = 0
  for (let i = 0; i < 8; i++) if (has(mine, i) && !has(mine, i - 1)) islands++
  const at = (f: number[][], file: string, r: number) => f[FILES.indexOf(file)].includes(r)
  const w = files.w, b = files.b
  const closed = (at(w, 'd', 4) && at(w, 'e', 5) && at(b, 'd', 5) && at(b, 'e', 6)) || (at(w, 'e', 4) && at(w, 'd', 5) && at(b, 'e', 5) && at(b, 'd', 6))
  const on: Record<StructureId, boolean> = {
    iqp: isolated(3),
    isolado: mine.some((_, i) => i !== 3 && isolated(i)),
    dobrado: mine.some((r) => r.length > 1),
    pendentes: has(mine, 2) && has(mine, 3) && !has(mine, 1) && !has(mine, 4),
    passado: passed(mine, opp, me === 'w'),
    'passado-adv': passed(opp, mine, me !== 'w'),
    ilhas: islands >= 3,
    fechado: closed,
  }
  return STRUCTURES.reduce((m, s, i) => (on[s.id] ? m | (1 << i) : m), 0)
}
