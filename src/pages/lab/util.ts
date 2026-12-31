import { treinou } from '../../lib/missao'
import { setState, gainXp } from '../../lib/store'

export const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])
export function logLab(id: string, ok: boolean, xp = 5) {
  setState((s) => {
    const v = (s.labs[id] ??= { ok: 0, total: 0, level: 1 })
    v.total++
    if (ok) v.ok++
  })
  // xp zero é detalhe do mesmo exercício, contado em outra linha
  if (xp) treinou(1)
  if (ok) gainXp(xp)
}
export interface Position { k: 'quieta' | 'falso' | 'troca' | 'ameaca' | 'calma'; t?: string; fen: string; uci?: string; keep?: 1; loss?: number; line?: string[]; best?: string }
export const loadPositions = () => import('../../data/posicoes.json').then((m) => m.default as unknown as Position[])
/** Últimas posições vistas nesta sessão, para não repetir de uma rodada para a outra. */
const recent = new Set<string>()
export function fresh<T extends { fen: string }>(pool: T[], n: number): T[] {
  let l = pool.filter((p) => !recent.has(p.fen))
  if (l.length < n) l = pool
  const out = shuffle(l).slice(0, n)
  for (const p of out) recent.add(p.fen)
  return out
}
