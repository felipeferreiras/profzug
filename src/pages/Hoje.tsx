/** Área do aluno: a última posição, quem joga e o próximo exercício. O resto do dia vem abaixo. */
import { useMemo, useState } from 'react'
import Board from '../components/Board'
import { Icon } from '../components/Icon'
import puzzles from '../data/puzzles.json'
import { STUDIES } from '../data/studies'
import { addDays, restDays } from '../lib/ciclos'
import { lastChannel } from '../lib/channel'
import { useRecords } from '../lib/memory'
import type { Report } from '../lib/profile'
import { recordsOf } from '../lib/scan'
import { today, useDemo, useStore, type State } from '../lib/store'
import { feito, totalBandeiras } from '../lib/missao'
import { comecar, INTERESSES, NIVEIS } from '../lib/trilha'
import { Subiu } from '../components/Patente'
import { PlanList, usePlan } from './trainer/Today'

const weekday = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
const when = (at: number) => { const d = new Date(at).toDateString(); return d === new Date().toDateString() ? 'hoje' : d === new Date(Date.now() - 864e5).toDateString() ? 'ontem' : `em ${new Date(at).toLocaleDateString('pt-BR')}` }
const plays = (c: 'w' | 'b') => <span className="to-move"><span className={'side-dot ' + c} />{c === 'w' ? 'Brancas jogam' : 'Pretas jogam'}</span>

/** Primeira visita: o que a pessoa quer, o nível e um botão. O resto só faz sentido depois do primeiro exercício. */
function Primeira({ study }: { study?: { id: string; title: string } }) {
  const [quer, setQuer] = useState('pecas')
  const [nivel, setNivel] = useState(1)
  const alvo = INTERESSES.find((x) => x.id === quer)!
  return (
    <div className="primeira">
      <h1>O que você quer melhorar primeiro?</h1>
      {study && <p className="outra">Veio pelo vídeo? <a href={`#/estudos/${study.id}`}>Abra o estudo {study.title}</a></p>}
      <fieldset>
        <legend className="sr-only">O que você quer melhorar primeiro?</legend>
        <div className="quer">{INTERESSES.map((x) => <label key={x.id}><input type="radio" name="quer" checked={quer === x.id} onChange={() => setQuer(x.id)} /><span><Icon n={x.ic} size={22} /><b>{x.t}</b><small>{x.d}</small></span></label>)}</div>
      </fieldset>
      <fieldset>
        <legend>Qual é o seu rating, mais ou menos?</legend>
        <div className="opcoes">{NIVEIS.map((x, i) => <label key={x.t}><input type="radio" name="nivel" checked={nivel === i} onChange={() => setNivel(i)} /><span>{x.t}</span></label>)}</div>
      </fieldset>
      <div><a className="btn pri big" href={alvo.href} onClick={() => comecar(nivel)}>Começar</a></div>
    </div>
  )
}

export default function Hoje() {
  const s = useStore((x) => x)
  const demo = useDemo()
  const report = s.profile.report as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []), [report, all])
  const plan = usePlan(recs, all !== undefined)
  const { missao, ganhou, open } = plan
  const cic = s.ciclos.cur
  const rest = !!cic && restDays(cic).includes(today())
  const next = missao.passos.find((p) => !feito(p))
  const last = s.last
  const daily = puzzles[new Date().getDate() % puzzles.length]
  const bandeiras = totalBandeiras(s)
  const fresh = !demo && !report && !cic && s.xp === 0 && !bandeiras
  const ch = lastChannel()
  const study = ch?.featuredStudy ? STUDIES.find((x) => x.id === ch.featuredStudy) : undefined
  const goOn = !!last && !last.done
  const side = daily.fen.split(' ')[1] as 'w' | 'b'
  if (fresh && !last) return <Primeira study={study} />
  return (
    <div className="hoje">
      <Subiu />
      <section className="now" aria-label="Continuar">
        <a className="now-board" href={goOn ? last.href : last ? `#/analise/fen/${encodeURIComponent(last.fen)}` : `#/taticas/p/${daily.id}`} aria-label={goOn ? `Continuar: ${last.title}` : last ? 'Abrir a última posição na análise' : `Puzzle do dia: ${daily.title}`}>
          <Board fen={last?.fen ?? daily.fen} orientation={last?.side ?? side} coords={false} movable="none" />
        </a>
        <div className="col now-text">
          {s.name && <span className="small muted">Bem-vindo de volta, {s.name}.</span>}
          {goOn ? (
            <>
              <h1>Continue de onde parou</h1>
              {plays(last.side)}
              <p style={{ margin: 0 }}><b>{last.title}</b><br /><span className="small muted">Aberta {when(last.at)}.{last.note && ` ${last.note}`}</span></p>
              <div className="row"><a className="btn pri" href={last.href}><Icon n="play" />Continuar</a></div>
            </>
          ) : (
            <>
              <h1>{rest ? 'Hoje é dia de descanso' : !last ? 'Comece por uma posição' : next ? ganhou || missao.passos.some(feito) ? 'Próximo passo da missão' : 'Sua missão de hoje' : 'Missão cumprida'}</h1>
              {rest ? <p style={{ margin: 0 }}>Entre um ciclo e outro, um dia inteiro sem xadrez. Volte amanhã.</p>
                : next && last ? <p style={{ margin: 0 }}><b>{next.title}</b><br /><span className="small muted">{next.why} · {next.min} min</span></p>
                  : !last ? <><span>{plays(side)}</span><p style={{ margin: 0 }}><b>{daily.title}</b><br /><span className="small muted">Puzzle do dia, para aquecer.</span></p></>
                    : <p style={{ margin: 0 }}>A bandeira de hoje é sua. Se quiser continuar, a trilha de táticas está aberta.</p>}
              {!rest && <div className="row">
                {last ? <a className="btn pri" href={next?.href ?? '#/taticas'} onClick={() => next && open(next)}><Icon n="play" />{next ? 'Começar' : 'Abrir a trilha'}</a> : <a className="btn pri" href={`#/taticas/p/${daily.id}`}><Icon n="play" />Resolver</a>}
              </div>}
              {last && <p className="small muted" style={{ margin: 0 }}>No tabuleiro, a última posição que você terminou: {last.title}, de {last.side === 'w' ? 'brancas' : 'pretas'}.</p>}
            </>
          )}
        </div>
      </section>

      <section className="dia" aria-label="Missão de hoje"><PlanList plan={plan} /></section>

      {study && <p className="outra">Veio pelo vídeo? <a href={`#/estudos/${study.id}`}>Abra o estudo {study.title}</a></p>}
    </div>
  )
}
/** A semana de segunda a domingo: cheio é dia com treino, bandeira é missão cumprida, aro dourado é hoje. */
export function Semana({ activity, bandeiras }: Pick<State, 'activity' | 'bandeiras'>) {
  const t = today()
  const from = addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7))
  return (
    <ol className="semana">{Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i), did = !!activity[d], flag = bandeiras[d] !== undefined
      return <li key={d} className={(did ? 'feito' : '') + (d === t ? ' agora' : '')} style={{ animationDelay: `${i * 45}ms` }}><i>{did && <Icon n={flag ? 'bandeira' : 'check'} size={14} />}</i><span>{weekday(d)}</span><span className="sr-only">{flag ? 'missão cumprida' : did ? 'treinou' : d > t ? 'ainda não chegou' : 'sem treino'}</span></li> })}</ol>
  )
}
export const lastWeeks = (activity: Record<string, number>, n = 28) => Array.from({ length: n }, (_, i) => activity[addDays(today(), i - n + 1)] ?? 0)
