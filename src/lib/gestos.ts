/** Movimento da interface: o marcador que desliza entre abas e a entrada de cada tela. */
import { calm } from './movimento'

/** Use como ref de um grupo com um item `.on`: o marcador vai até ele em vez de trocar de lugar num salto. */
export function glide(el: HTMLElement | null) {
  if (!el) return
  const put = () => {
    const on = el.querySelector<HTMLElement>('.on')
    if (!on?.offsetWidth) { delete el.dataset.gl; return }
    const v = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight }
    for (const [k, n] of Object.entries(v)) el.style.setProperty('--g' + k, n + 'px')
    // a primeira posição aparece pronta; só as seguintes deslizam
    if (!el.dataset.gl) { el.dataset.gl = 'posto'; requestAnimationFrame(() => requestAnimationFrame(() => { if (el.dataset.gl) el.dataset.gl = 'solto' })) }
  }
  put()
  const m = new MutationObserver(put)
  m.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
  const r = new ResizeObserver(put)
  r.observe(el)
  return () => { m.disconnect(); r.disconnect() }
}

export const EASE = 'cubic-bezier(.22, 1, .36, 1)'
/** Entrada curta de uma tela nova. Não remonta nada: o estado do treino continua. */
export function enter(el: HTMLElement | null) {
  if (!el || calm() || !el.animate) return
  el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE })
}
