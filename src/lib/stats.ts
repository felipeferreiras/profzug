/** Contas de incerteza usadas em todo diagnóstico. */
/** Intervalo de Wilson (95%) para k em n, em porcentagem. */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 100]
  const z = 1.96, p = k / n, d = 1 + (z * z) / n
  const mid = (p + (z * z) / (2 * n)) / d
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d
  return [Math.max(0, Math.round((mid - half) * 100)), Math.min(100, Math.round((mid + half) * 100))]
}
/** Confiança pelo número de partidas: lances da mesma partida não são independentes. */
export type Trust = 'baixa' | 'média' | 'alta'
export const trustOf = (games: number): Trust => (games >= 40 ? 'alta' : games >= 15 ? 'média' : 'baixa')
/** Intervalo de 80% por reamostragem de partidas inteiras (semente fixa: a tela não treme). */
export function bootstrap<T>(items: T[], f: (sample: T[]) => number, rounds = 200): [number, number] {
  if (items.length < 2) return [NaN, NaN]
  let seed = 12345
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const out: number[] = []
  for (let i = 0; i < rounds; i++) out.push(f(items.map(() => items[Math.min(items.length - 1, Math.floor(rnd() * items.length))])))
  out.sort((a, b) => a - b)
  return [out[Math.floor(rounds * 0.1)], out[Math.floor(rounds * 0.9)]]
}
