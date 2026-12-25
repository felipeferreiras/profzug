/** O que o aluno já resolve sozinho, por curso, e o caminho para o resto do progresso. */
import { useState } from 'react'
import Learned from '../components/Learned'
import { PieceBadge } from '../components/Icon'
import { AREAS, learned, totalOf } from '../lib/aprendizado'
import { levelOf, liveStreak, today, useStore } from '../lib/store'
import { lastWeeks } from './Hoje'

const SPAN: [number, string][] = [[7, '7 dias'], [30, '30 dias'], [366, 'Um ano']]
/** Abaixo disso uma porcentagem engana. */
const MIN = 10
const LINKS: [string, string, string][] = [
  ['#/treinador/passaporte', 'Passaporte', 'O estado de cada competência, as provas e o próximo passo.'],
  ['#/treinador/relatorio', 'Relatório da semana', 'O que mudou nas suas partidas.'],
  ['#/treinador/comparar', 'Comparação', 'Antes e depois do treino, nas partidas.'],
  ['#/taticas/temas', 'Temas de tática', 'Onde você acerta mais e menos.'],
]
export default function Progresso() {
  const s = useStore((x) => x)
  const [days, setDays] = useState(30)
  const all = learned(s.learn, today(), days)
  const n = totalOf(all)
  const lvl = levelOf(s.xp)
  const streak = liveStreak(s)
  return (
    <div className="col" style={{ gap: 22 }}>
      <div className="page-head" style={{ margin: 0 }}>
        <div className="grow"><h1>Progresso</h1><p>O que você já resolve sozinho e o que ainda pede ajuda.</p></div>
        <div className="tabs" role="group" aria-label="Período">{SPAN.map(([d, t]) => <button key={d} className={days === d ? 'on' : ''} aria-pressed={days === d} onClick={() => setDays(d)}>{t}</button>)}</div>
      </div>
      <section className="card col" aria-label="O que aprendi">
        <h2 style={{ margin: 0 }}>O que você aprendeu</h2>
        {n ? <><Learned c={all} />
          <p className="small muted" style={{ margin: 0 }}>{n >= MIN ? `Você resolveu sozinho ${Math.round((all.primeira / n) * 100)}% dos ${n} exercícios do período.` : `${n} ${n === 1 ? 'exercício' : 'exercícios'} no período. Com ${MIN} ou mais, aparece a porcentagem.`} Contam táticas, finais e repertório. Refazer no fim da sessão não muda estes números.</p></>
          : <p style={{ margin: 0 }}>Ainda não há exercícios neste período. A conta começa no próximo que você fizer. <a href="#/hoje">Ir para Hoje</a></p>}
      </section>
      {n > 0 && <div className="grid g3">{AREAS.map(([a, t]) => { const c = learned(s.learn, today(), days, a); return <section key={a} className="card col" aria-label={t}><h3 style={{ margin: 0 }}>{t}</h3>{totalOf(c) ? <Learned c={c} /> : <p className="small muted" style={{ margin: 0 }}>Nada no período.</p>}</section> })}</div>}
      <div className="grid g4">
        <div className="card flat kpi"><b className="kpi-lvl"><PieceBadge code={lvl.icon} size={26} />{lvl.name}</b><span>{s.xp} XP{lvl.next ? ` · faltam ${lvl.next.xp - s.xp} para ${lvl.next.name}` : ''}</span></div>
        <div className="card flat kpi"><b>{streak}</b><span>{streak === 1 ? 'dia' : 'dias'} de ofensiva</span></div>
        <div className="card flat kpi"><b>{s.puzzle.rating}</b><span>rating de puzzles · {s.puzzle.solved} de {s.puzzle.attempts} resolvidos</span></div>
        <div className="card flat"><span className="small muted">Últimas 4 semanas</span><div className="heat mt" style={{ marginTop: 8 }}>{lastWeeks(s.activity).map((v, i) => <i key={i} title={`${v} XP`} style={{ background: v ? `rgba(95,191,127,${Math.min(1, 0.25 + v / 150)})` : undefined }} />)}</div></div>
      </div>
      <div className="grid g4">{LINKS.map(([href, t, d]) => <a key={href} className="card click" href={href}><h3 style={{ margin: '0 0 4px' }}>{t}</h3><p className="small muted" style={{ margin: 0 }}>{d}</p></a>)}</div>
    </div>
  )
}
