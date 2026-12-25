/** Abertura dos três cursos, com a gravura de cada um. */
import type { ReactNode } from 'react'
import Gravura, { type Art } from './Gravura'

export default function CourseHead({ art, title, sub, children }: { art: Art; title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="page-head course-head">
      <Gravura n={art} />
      <div className="grow">
        <h1>{title}</h1>
        <p>{sub}</p>
        {children && <div className="mt">{children}</div>}
      </div>
    </div>
  )
}
