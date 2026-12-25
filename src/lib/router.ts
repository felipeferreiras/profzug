import { useEffect, useState } from 'react'

export function useRoute(): string[] {
  const parse = () => (window.location.hash.replace(/^#\/?/, '').replace(/\?.*$/, '') || 'inicio').split('/')
  const [r, setR] = useState(parse)
  useEffect(() => {
    const f = () => {
      setR(parse())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return r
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
