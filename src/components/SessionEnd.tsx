/** Fim de sessão: o que saiu sozinho, o que precisou de ajuda e o botão para voltar a esses. */
import { useEffect, useRef, type ReactNode } from 'react'
import Learned from './Learned'
import NextSteps, { type Step } from './NextSteps'
import { helped, tally, type Outcome } from '../lib/aprendizado'

export default function SessionEnd({ list, review, onReview, steps, note }: { list: Outcome[]; /** esta sessão já era a revisão */ review?: boolean; onReview: () => void; steps: (Step | false | null | undefined)[]; note?: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  const n = list.filter(helped).length
  return (
    <section className="card col session-end" aria-label="Resumo da sessão">
      <h2 ref={h} tabIndex={-1} style={{ margin: 0 }}>{review ? 'Revisão concluída' : 'Fim da sessão'}</h2>
      <p style={{ margin: 0 }}>{n === 0 ? `${list.length === 1 ? 'Você resolveu sozinho' : `Você resolveu os ${list.length} sozinho`}, sem dica.` : `${list.length} ${list.length === 1 ? 'exercício' : 'exercícios'}. ${n === 1 ? 'Um precisou' : `${n} precisaram`} de ajuda${review ? ' de novo' : ''}: vale refazer agora, com a ideia fresca.`}</p>
      <Learned c={tally(list)} />
      <NextSteps steps={[n > 0 && { onClick: onReview, label: 'Revisar os que precisei de ajuda', icon: 'revisao' }, ...steps]} />
      {note && <p className="small muted" style={{ margin: 0 }}>{note}</p>}
    </section>
  )
}
