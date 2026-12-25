/** Ritmo do tabuleiro, igual em todos os treinos: a peça desliza, o aluno vê o lance e só então o adversário responde. */
import { getState, useStore } from './store'

/** Quanto a peça leva para ir de uma casa à outra (ms). */
export const SLIDE = 280
/** Do lance do aluno à resposta: o deslize e um instante para olhar. */
export const PAUSE = 750
/** De um lance ao outro quando a sequência toca sozinha. */
export const BEAT = 1300

export const systemCalm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** Movimento reduzido: pela opção do aluno ou pela do aparelho. As marcas de origem e destino continuam. */
export const calm = () => !getState().settings.pieceAnim || systemCalm()
export const useCalm = () => useStore((s) => !s.settings.pieceAnim) || systemCalm()
/** Espera o que falta da pausa. Quando o motor já demorou mais que isso, não atrasa nada. */
export const rest = (since: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, PAUSE - (Date.now() - since))))
