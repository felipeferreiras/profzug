/** As duas academias na tela inicial: onde cada uma parou e o próximo passo. */
import { dayOf, phase, TEST_N } from '../lib/ciclos'
import { levelGuess, nextFinal } from '../lib/finais'
import { useStore, type State } from '../lib/store'
import { Icon } from './Icon'

interface Step { state: string; text: string; href: string; go: string }
const br = (d: string) => d.split('-').reverse().join('/')

export function tacticsStep(s: Pick<State, 'ciclos'>, day = dayOf()): Step {
  const c = s.ciclos.cur
  const B = '#/taticas/ciclos'
  if (!c) return s.ciclos.entry
    ? { state: 'Prova de entrada feita', text: 'Falta escolher o tempo por semana e montar o seu conjunto.', href: B, go: 'Montar o conjunto' }
    : { state: 'Ainda não começou', text: `Uma prova de ${TEST_N} posições mede o seu nível e monta o conjunto.`, href: B, go: 'Conhecer e começar' }
  const p = phase(c, day)
  switch (p.k) {
    case 'ativo': return { state: `Ciclo ${p.n}: ${p.done} de ${p.total}`, text: p.doneToday >= p.today ? 'Meta de hoje cumprida.' : `Hoje faltam ${p.today - p.doneToday}.`, href: B + '/treino', go: 'Continuar o ciclo' }
    case 'formar': return { state: 'Ciclo 1 completo', text: 'Feche o conjunto para começar o descanso.', href: B, go: 'Fechar o conjunto' }
    case 'descanso': return { state: `Descanso até ${br(p.until)}`, text: `O ciclo ${p.n} começa depois. A pausa faz parte do método.`, href: B, go: 'Ver o painel' }
    case 'pronto': return { state: 'Descanso cumprido', text: `O ciclo ${p.n} está liberado.`, href: B, go: `Começar o ciclo ${p.n}` }
    default: return { state: 'Ciclos concluídos', text: p.test ? 'Há uma prova esperando: ela mostra se o ganho vale para posições novas.' : 'Agora use nas partidas.', href: p.test ? `${B}/${p.test}` : B, go: p.test ? 'Fazer a prova' : 'Ver o resultado' }
  }
}
export function finalsStep(s: Pick<State, 'finals' | 'finalsCourse' | 'skills' | 'profile' | 'puzzle'>): Step {
  const n = nextFinal(s.finals, s.finalsCourse, levelGuess(s))
  if (n.kind === 'revisao') return { state: 'Revisão de hoje', text: n.theme.name, href: `#/finais/tema/${n.theme.id}/revisao`, go: 'Revisar agora' }
  if (n.kind === 'tema') return { state: Object.keys(s.finals).length ? 'Próximo tema' : 'Primeiro tema', text: `${n.theme.name}. ${n.theme.can}`, href: `#/finais/tema/${n.theme.id}`, go: Object.keys(s.finals).length ? 'Continuar o curso' : 'Começar o curso' }
  if (n.kind === 'pausa') return { state: `Etapa fechada: ${n.step.name}`, text: 'Por enquanto, chega de finais novos. As revisões continuam.', href: '#/finais', go: 'Ver o curso' }
  return { state: 'Prova da etapa', text: n.step.name, href: `#/finais/etapa/${n.step.id}`, go: 'Fazer a prova' }
}

export default function Academies() {
  const s = useStore((x) => x)
  const l = [
    { t: 'Academia de Táticas', ic: 'taticas' as const, how: 'Um conjunto fixo, repetido em ciclos cada vez mais curtos, até você reconhecer a ideia na hora.', x: tacticsStep(s) },
    { t: 'Academia de Finais', ic: 'finais' as const, how: 'Um tema por vez, da base até o seu nível. Fechou a etapa, para e joga.', x: finalsStep(s) },
  ]
  return (
    <div className="grid g2">
      {l.map(({ t, ic, how, x }) => (
        <section key={t} className="card col" aria-label={t}>
          <h2 className="trail-t" style={{ margin: 0 }}><Icon n={ic} size={20} />{t}</h2>
          <p className="small muted" style={{ margin: 0 }}>{how}</p>
          <p style={{ margin: 0 }}><b>{x.state}.</b> {x.text}</p>
          <div style={{ marginTop: 'auto' }}><a className="btn pri" href={x.href}>{x.go}</a></div>
        </section>
      ))}
    </div>
  )
}
