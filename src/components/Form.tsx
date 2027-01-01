/* eslint-disable react/only-export-components */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

/** Formulário com erro embaixo e botão que não aceita dois cliques. */
export default function Form({ botao, onSend, children, extra }: { botao: string; onSend: (f: FormData) => Promise<unknown>; children: ReactNode; extra?: ReactNode }) {
  const [err, setErr] = useState('')
  const [indo, setIndo] = useState(false)
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (indo) return
    setErr(''); setIndo(true)
    try { await onSend(new FormData(e.currentTarget)) } catch (x) { if (vivo.current) setErr((x as Error).message) }
    if (vivo.current) setIndo(false)
  }
  return (
    <form className="col" onSubmit={send}>
      {children}
      {err && <div className="notice err" role="alert">{err}</div>}
      <div className="row"><button className="btn pri" disabled={indo}>{indo ? 'Um instante…' : botao}</button>{extra}</div>
    </form>
  )
}
export const Campo = ({ n, t, ...p }: { n: string; t: string } & React.InputHTMLAttributes<HTMLInputElement>) => <div><label className="lbl" htmlFor={`c-${n}`}>{t}</label><input id={`c-${n}`} name={n} className="input" required {...p} /></div>
export const v = (f: FormData, k: string) => String(f.get(k) ?? '')
