/** Os três cursos: onde cada um parou e o próximo passo. */
import { dayOf, phase, TEST_N } from '../lib/ciclos'
import { levelGuess, nextFinal } from '../lib/finais'
import { repertoireLines } from '../lib/lines'
import { Icon } from './Icon'
import { useStore, type State } from '../lib/store'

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

export function repertoireStep(s: Pick<State, 'studies' | 'repertoire'>, now = Date.now()): Step {
  const l = repertoireLines(s.studies)
  const seen = l.filter((x) => s.repertoire[x.id])
  const due = seen.filter((x) => s.repertoire[x.id].due <= now)
  const next = due[0] ?? l.find((x) => !s.repertoire[x.id])
  if (!next) return { state: 'Em dia', text: `${l.length} ${l.length === 1 ? 'linha treinada' : 'linhas treinadas'}. A próxima revisão chega no dia certo.`, href: '#/aberturas', go: 'Ver as linhas' }
  return { state: due.length ? `${due.length} ${due.length === 1 ? 'linha' : 'linhas'} para revisar` : seen.length ? `${seen.length} de ${l.length} linhas treinadas` : 'Ainda não começou', text: `${due.length ? 'Agora' : 'A próxima'}: ${next.title}.`, href: '#/aberturas/' + next.id, go: due.length ? 'Revisar a linha' : 'Treinar a linha' }
}

/** O curso aberto por último vem maior; os outros dois ficam ao lado, prontos para retomar. */
export default function Academies() {
  const s = useStore((x) => x)
  const l = [
    { t: 'Academia de Táticas', img: 'taticas', on: 'taticas', how: 'Um conjunto fixo, repetido em ciclos cada vez mais curtos, até você reconhecer a ideia na hora.', x: tacticsStep(s) },
    { t: 'Academia de Finais', img: 'finais', on: 'finais', how: 'Um tema por vez, da base até o seu nível. Fechou a etapa, para e joga.', x: finalsStep(s) },
    { t: 'Academia de Repertório', img: 'repertorio', on: 'aberturas', how: 'As suas aberturas lance a lance, com o motivo de cada um. O que falha volta antes.', x: repertoireStep(s) },
  ]
  const cur = l.find((c) => s.last?.href.startsWith('#/' + c.on))
  if (cur) l.sort((a, b) => +(b === cur) - +(a === cur))
  return (
    <div className="cursos">
      {l.map(({ t, img, how, x }) => (
        <section key={t} className="cena" aria-label={t}>
          <img src={`arte/${img}.webp`} alt="" width={1200} height={800} />
          <div className="cena-txt">
            <h2>{t}</h2>
            <p className="how-t">{how}</p>
            <p><b>{x.state}.</b> {x.text}</p>
            <a className="btn" href={x.href}>{x.go}<Icon n="prox" /></a>
          </div>
        </section>
      ))}
    </div>
  )
}
