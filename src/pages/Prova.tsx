/** A prova da semana: posições misturadas, sem dizer o tema. Vale a primeira resposta sem dica. */
import Coach from '../components/Coach'
import { Icon } from '../components/Icon'
import NextSteps from '../components/NextSteps'
import PuzzleRound from '../components/PuzzleRound'
import { useBank } from '../lib/bank'
import { acertos, comecar, DEPOIS, PASSA, passou, PROVA, responder, situacao, temaDe, type Prova as P } from '../lib/semana'
import { useStore, useToday } from '../lib/store'
import { useState } from 'react'

const missoes = (n: number) => `${n} ${n === 1 ? 'missão' : 'missões'}`

export default function Prova() {
  const s = useStore((x) => x)
  const day = useToday()
  const bank = useBank()
  // a correção da posição fica na tela até o aluno seguir adiante
  const [vista, setVista] = useState<number | null>(null)
  const sit = situacao(s, day)
  const nome = temaDe(s.semana.tema)?.nome ?? ''
  const p = sit.prova
  const n = vista ?? p?.r.length ?? 0
  if (p && n < p.ids.length) {
    if (!bank) return <p className="muted">Carregando posições…</p>
    const q = bank.find((x) => x.id === p.ids[n])
    if (!q) return <div className="notice">Esta posição saiu do banco. <button className="btn sm" onClick={() => responder(p.ids[n], true)}>Seguir para a próxima</button></div>
    return <PuzzleRound key={q.id} p={q} head={`Prova da semana · posição ${n + 1} de ${p.ids.length}`} onResult={(ok) => { setVista(n); responder(q.id, ok) }} onNext={() => setVista(null)} />
  }
  if (p && !sit.aberta && p.day === day) return <Fim p={p} nome={nome} />
  return (
    <div className="col" style={{ maxWidth: 680, gap: 16 }}>
      <h1>Prova da semana</h1>
      {sit.aberta ? <>
        <p style={{ margin: 0 }}>O tema foi <b>{nome}</b>. São {PROVA} posições: algumas são dele e outras não, e ninguém avisa qual é qual.</p>
        <p className="small muted" style={{ margin: 0 }}>Vale a primeira resposta, sem dica. Com {PASSA} certas, o selo é seu. Cada resposta fica guardada: se precisar sair, você continua de onde parou.</p>
        <div className="row"><button className="btn pri" disabled={!bank} onClick={() => bank && comecar(bank)}><Icon n="play" />{bank ? 'Começar a prova' : 'Carregando posições…'}</button></div>
      </> : <>
        <p style={{ margin: 0 }}>{sit.feitas < sit.total ? `${sit.total - sit.feitas === 1 ? 'Falta' : 'Faltam'} ${missoes(sit.total - sit.feitas)} para a prova abrir.` : 'A prova é a sua próxima missão. Ela abre amanhã.'}</p>
        <div className="row"><a className="btn pri" href="#/hoje">Voltar para a missão</a></div>
      </>}
    </div>
  )
}

function Fim({ p, nome }: { p: P; nome: string }) {
  const ok = acertos(p)
  const bom = passou(p)
  return (
    <div className="col" style={{ maxWidth: 680, gap: 16 }}>
      <h1>{bom ? `Selo conquistado: ${nome}` : 'Ainda não foi desta vez'}</h1>
      <ol className="prova-r" aria-label={`${ok} certas de ${p.ids.length}`}>{p.r.map((x, i) => <li key={i} className={x ? 'ok' : ''}><Icon n={x ? 'check' : 'x'} size={14} /></li>)}</ol>
      <Coach tone={bom ? 'certo' : 'pensar'} text={bom ? `${ok} de ${p.ids.length} certas de primeira, sem saber o tema. Na próxima missão começa um tema novo.` : `${ok} de ${p.ids.length} certas de primeira. O selo pede ${PASSA}. O tema continua: depois de mais ${DEPOIS} missões, há outra prova, com outras posições.`} />
      <NextSteps steps={[{ href: '#/hoje', label: 'Voltar para a missão' }, ok < p.ids.length && { href: '#/taticas/revisao', label: 'Abrir a revisão', icon: 'revisao' }]} />
    </div>
  )
}
