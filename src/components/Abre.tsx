/** Sanfona que abre deslizando. O conteúdo fechado some também para o teclado e o leitor de tela. */
import { useState, type ReactNode } from 'react'

export default function Abre({ head, children, open: first = false, className = '' }: { head: ReactNode; children: ReactNode; open?: boolean; className?: string }) {
  const [open, setOpen] = useState(first)
  return (
    <div className={`abre ${className}${open ? ' aberta' : ''}`}>
      <button className="abre-h" aria-expanded={open} onClick={() => setOpen(!open)}><span className="grow">{head}</span><span className="abre-x" aria-hidden /></button>
      <div className="abre-c" inert={!open}><div>{children}</div></div>
    </div>
  )
}
