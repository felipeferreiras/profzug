/** Confiança contra acerto: o que o aluno disse antes de ver a resposta e o que aconteceu. */
import type { State } from './store'

export const SURE = [[1, 'Chute'], [2, 'Acho que sim'], [3, 'Tenho certeza']] as const
/** Abaixo disso não há porcentagem nem conclusão. */
export const CALIB_MIN = 10
export interface Level { id: 1 | 2 | 3; t: string; ok: number; n: number; pct: number | null }
export interface Calib { rows: Level[]; n: number; /** posições calmas em que o aluno viu tática que não havia */ alarm: { n: number; of: number; pct: number | null }; text: string }

const pct = (ok: number, n: number) => (n >= CALIB_MIN ? Math.round((100 * ok) / n) : null)
export function calibration(labs: State['labs']): Calib {
  const rows = SURE.map(([id, t]): Level => {
    const v = labs['certeza-' + id] ?? { ok: 0, total: 0 }
    return { id, t, ok: v.ok, n: v.total, pct: pct(v.ok, v.total) }
  })
  const calm = labs['real-calma'] ?? { ok: 0, total: 0 }
  const alarm = { n: calm.total - calm.ok, of: calm.total, pct: pct(calm.total - calm.ok, calm.total) }
  const [low, , high] = rows
  const need = CALIB_MIN - high.n
  const text = high.pct === null ? `Faltam ${need} ${need === 1 ? 'resposta' : 'respostas'} com "tenho certeza" para comparar.`
    : high.pct < 70 ? `Quando você tem certeza, erra ${high.n - high.ok} de ${high.n}. Antes de jogar, procure a melhor resposta do adversário.`
      : low.pct !== null && low.pct >= 60 ? `Seus "chutes" acertam ${low.ok} de ${low.n}: você vê mais do que imagina.`
        : `Quando você tem certeza, acerta ${high.ok} de ${high.n}. A sua confiança é um bom sinal.`
  return { rows, n: rows.reduce((a, r) => a + r.n, 0), alarm, text }
}
