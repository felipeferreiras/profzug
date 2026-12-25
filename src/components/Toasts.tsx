/** Avisos em pilha. O que dá para desfazer mostra quanto tempo falta, e a contagem para enquanto o ponteiro está em cima. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { setToastHandler, type ToastUndo } from '../lib/router'
import { Icon } from './Icon'

interface T { id: number; msg: string; undo?: ToastUndo; out?: boolean }
const LIFE = 2800, UNDO = 7000
let seq = 0

export default function Toasts() {
  const [list, setList] = useState<T[]>([])
  const close = useCallback((id: number) => {
    setList((l) => l.map((x) => (x.id === id ? { ...x, out: true } : x)))
    window.setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 220)
  }, [])
  useEffect(() => setToastHandler((msg, undo) => setList((l) => [...l.slice(-2), { id: ++seq, msg, undo }])), [])
  return <div className="toasts" role="status">{list.map((t, i) => <One key={t.id} t={t} depth={list.length - 1 - i} close={close} />)}</div>
}

function One({ t, depth, close }: { t: T; depth: number; close: (id: number) => void }) {
  const [hold, setHold] = useState(false)
  const left = useRef(t.undo ? UNDO : LIFE)
  useEffect(() => {
    if (hold || t.out) return
    const from = Date.now()
    const h = window.setTimeout(() => close(t.id), left.current)
    return () => { clearTimeout(h); left.current -= Date.now() - from }
  }, [hold, t.out, t.id, close])
  return (
    <div className={'toast' + (t.out ? ' out' : '')} data-depth={depth} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <span>{t.msg}</span>
      {t.undo && <button onClick={() => { t.undo!(); close(t.id) }}>
        <svg className={'ring' + (hold ? ' hold' : '')} viewBox="0 0 20 20" width={18} height={18} aria-hidden><circle cx={10} cy={10} r={8} pathLength={1} /></svg>Desfazer</button>}
      {!t.undo && depth === 0 && <button className="x" aria-label="Fechar aviso" onClick={() => close(t.id)}><Icon n="x" size={14} /></button>}
    </div>
  )
}
