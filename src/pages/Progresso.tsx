/** O que o aluno já resolve sozinho, por curso, e o caminho para o resto do progresso. */
import { glide } from '../lib/gestos'
import { useState } from 'react'
import Learned, { Barra } from '../components/Learned'
import Num from '../components/Num'
import Calibragem from '../components/Calibragem'
import { clock, rhythm, RITMO_MIN } from '../lib/ritmo'
import { br } from '../lib/coach'
import { Icon } from '../components/Icon'
import { AREAS, learned, totalOf } from '../lib/aprendizado'
import Patente from '../components/Patente'
import { liveStreak, today, useStore } from '../lib/store'
import { totalBandeiras } from '../lib/missao'
import { lastWeeks, Semana } from './Hoje'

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
  const r = rhythm(s.time, today(), days)
  const streak = liveStreak(s)
  return (
    <div className="col" style={{ gap: 40 }}>
      <div className="page-head" style={{ margin: 0 }}>
        <div className="grow"><h1>Progresso</h1><p>O que você já resolve sozinho e o que ainda pede ajuda.</p></div>
        <div className="tabs" ref={glide} role="group" aria-label="Período">{SPAN.map(([d, t]) => <button key={d} className={days === d ? 'on' : ''} aria-pressed={days === d} onClick={() => setDays(d)}>{t}</button>)}</div>
      </div>
      <section className="aprendi" aria-label="O que aprendi">
        {n ? <>
          <p className="aprendi-n">{n >= MIN ? <><b><Num v={Math.round((all.primeira / n) * 100)} />%</b><span>dos {n} exercícios do período você resolveu sozinho, de primeira.</span></> : <><b><Num v={n} /></b><span>{n === 1 ? 'exercício' : 'exercícios'} no período. Com {MIN} ou mais, aparece a porcentagem.</span></>}</p>
          <div className="col"><Learned c={all} /><p className="small muted" style={{ margin: 0 }}>Contam táticas, finais e repertório. Refazer no fim da sessão não muda estes números.</p></div></>
          : <p style={{ margin: 0 }}>Ainda não há exercícios neste período. A conta começa no próximo que você fizer. <a href="#/hoje">Ir para Hoje</a></p>}
      </section>
      {n > 0 && <section><h2 className="sec">Por curso</h2><div className="areas">{AREAS.map(([a, t]) => { const c = learned(s.learn, today(), days, a), k = totalOf(c); return <section key={a} aria-label={t}><h3>{t}</h3>{k ? <><Barra c={c} /><p>{c.primeira} de {k} sozinho{c.dica + c.nova > 0 && `, ${c.dica + c.nova} com ajuda`}{c.solucao + c.erro > 0 && `, ${c.solucao + c.erro} com a solução ou sem resolver`}</p></> : <p className="muted">Nada no período.</p>}</section> })}</div></section>}
      {r.secs > 0 && <section aria-label="Rendimento do tempo"><h2 className="sec">Rendimento do tempo</h2>
        <p style={{ margin: 0 }}><b>{clock(r.secs)}</b> de treino ativo em {r.days} {r.days === 1 ? 'dia' : 'dias'}, com <b>{r.kept}</b> {r.kept === 1 ? 'revisão lembrada' : 'revisões lembradas'} depois de um dia ou mais.{r.perHour !== null && <> São <b>{br(r.perHour)} por hora</b>.</>}</p>
        <p className="small muted" style={{ margin: '4px 0 0' }}>{r.perHour === null ? `A conta por hora aparece com ${RITMO_MIN.hours} horas e ${RITMO_MIN.kept} revisões lembradas no período.` : 'Compare com os seus próprios períodos: posições mais difíceis rendem menos por hora.'} O relógio para quando a página está fora da tela ou parada.</p></section>}
      <Calibragem />
      <Patente />
      <section className="placar" aria-label="Seu ritmo">
        <div><p className="placar-n"><b><Num v={totalBandeiras(s)} /></b><span>{totalBandeiras(s) === 1 ? 'bandeira' : 'bandeiras'}<small>Uma por missão cumprida</small></span></p><Semana activity={s.activity} bandeiras={s.bandeiras} /></div>
        <div><p className="placar-n"><b><Num v={s.puzzle.rating} /></b><span>rating de puzzles<small>{s.puzzle.solved} de {s.puzzle.attempts} resolvidos</small></span></p></div>
        <div><p className="placar-n"><b className={streak ? 'fogo' : ''}><Num v={streak} /></b><span>{streak === 1 ? 'dia' : 'dias'} de ofensiva<small>Últimas quatro semanas</small></span></p><div className="heat">{lastWeeks(s.activity).map((v, i) => <i key={i} title={v ? 'Treinou' : 'Sem treino'} style={{ background: v ? `rgba(95,191,127,${Math.min(1, 0.25 + v / 150)})` : undefined }} />)}</div></div>
      </section>
      <section><h2 className="sec">Ver mais de perto</h2><div className="linhas duas">{LINKS.map(([href, t, d]) => <a key={href} href={href}><span><b>{t}</b><span>{d}</span></span><Icon n="prox" size={18} /></a>)}</div></section>
    </div>
  )
}
