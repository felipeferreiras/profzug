/** Abertura dos três cursos: a cena do curso entra pela direita e some no fundo da tela. */
import type { ReactNode } from 'react'

export type Cena = 'taticas' | 'finais' | 'repertorio'
export default function CourseHead({ art, title, sub, children, slim }: { art: Cena; title: string; sub: string; children?: ReactNode; /** faixa baixa, para telas em que o tabuleiro vem logo depois */ slim?: boolean }) {
  return (
    <header className={'curso-topo' + (slim ? ' slim' : '')}>
      <img src={`arte/${art}.webp`} alt="" width={1200} height={800} />
      <div><h1>{title}</h1><p>{sub}</p></div>
      {children}
    </header>
  )
}
