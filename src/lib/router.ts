import { useMemo, useSyncExternalStore } from 'react'

const onHash = (f: () => void) => {
  const g = () => { f(); window.scrollTo(0, 0) }
  window.addEventListener('hashchange', g)
  return () => window.removeEventListener('hashchange', g)
}
/** Lê o endereço de novo ao começar a escutar: uma troca durante a abertura do site não se perde. */
export function useRoute(): string[] {
  const hash = useSyncExternalStore(onHash, () => window.location.hash)
  return useMemo(() => (hash.replace(/^#\/?/, '').replace(/\?.*$/, '') || 'inicio').split('/'), [hash])
}
export function go(path: string) {
  window.location.hash = path.startsWith('#') ? path : '#/' + path.replace(/^\//, '')
}

/* toast simples */
type ToastFn = (msg: string) => void
// avisos disparados antes de a tela existir (volta do login) esperam aqui
let early: string[] = []
let toastFn: ToastFn = (m) => { early.push(m) }
export function setToastHandler(f: ToastFn) {
  toastFn = f
  early.forEach(f)
  early = []
}
export function toast(msg: string) {
  toastFn(msg)
}
