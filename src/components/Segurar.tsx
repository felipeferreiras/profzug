/** Botão para o que não tem volta: precisa ficar pressionado até encher. Pelo teclado ou leitor de tela, pergunta antes. */
import { useRef, useState, type ReactNode } from 'react'

const TIME = 1200
export default function Segurar({ children, ask, onDone }: { children: ReactNode; ask: string; onDone: () => void }) {
  const [on, setOn] = useState(false)
  const [tip, setTip] = useState(false)
  const t = useRef(0)
  const touched = useRef(false)
  const stop = () => { clearTimeout(t.current); setOn(false) }
  return (
    <span className="segurar">
      <button className={'btn sm hold' + (on ? ' on' : '')}
        onPointerDown={(e) => { if (e.button) return; touched.current = true; setTip(true); setOn(true); t.current = window.setTimeout(() => { setOn(false); setTip(false); onDone() }, TIME) }}
        onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (touched.current) { touched.current = false; return } if (confirm(ask)) onDone() }}><span>{children}</span></button>
      {tip && <span className="small muted">Segure o botão até encher.</span>}
    </span>
  )
}
