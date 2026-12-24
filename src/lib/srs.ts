/** Repetição espaçada com FSRS (ts-fsrs, MIT). Itens do agendador antigo são convertidos na primeira revisão. */
import { fsrs, type Grade } from 'ts-fsrs'

export interface SrsItem {
  /** do agendador antigo; `ease` só serve para converter */
  ease: number
  interval: number // dias
  due: number // timestamp
  reps: number
  lapses: number
  /** FSRS: estabilidade (dias), dificuldade (1 a 10) e última revisão */
  s?: number
  d?: number
  last?: number
  /** acertos sem ajuda pelo menos um dia depois da revisão anterior: a prova de retenção */
  kept?: number
}
const F = fsrs({ request_retention: 0.9, enable_fuzz: false, maximum_interval: 365 })
const DAY = 864e5

/** Memória equivalente de um item antigo: o intervalo vira a estabilidade; a facilidade, a dificuldade. */
function memory(it: SrsItem): { stability: number; difficulty: number } | null {
  if (it.s && it.d) return { stability: it.s, difficulty: it.d }
  if (!it.reps && !it.lapses) return null
  return { stability: Math.max(0.2, it.interval), difficulty: Math.min(10, Math.max(1, 5 + (2.5 - it.ease) * 4)) }
}

/** quality: 0 = errou ou viu a resposta, 1 = acertou com dica, 2 = acertou sozinho, 3 = fácil */
export function srsReview(item: SrsItem | undefined, quality: 0 | 1 | 2 | 3, now = Date.now()): SrsItem {
  const it: SrsItem = item ? { ...item } : { ease: 2.5, interval: 0, due: 0, reps: 0, lapses: 0 }
  const last = it.last ?? (it.due ? it.due - it.interval * DAY : now)
  const gap = Math.max(0, (now - last) / DAY)
  const m = F.next_state(memory(it), gap, (quality + 1) as Grade)
  it.s = Math.round(m.stability * 1000) / 1000
  it.d = Math.round(m.difficulty * 1000) / 1000
  it.last = now
  if (quality === 0) {
    it.reps = 0
    it.lapses++
    it.interval = 0.0007 // ~1 min: volta ainda nesta sessão
  } else {
    it.reps++
    it.interval = F.next_interval(m.stability, gap)
    if (quality >= 2 && item && gap >= 0.8) it.kept = (it.kept ?? 0) + 1
  }
  it.due = now + it.interval * DAY
  return it
}
