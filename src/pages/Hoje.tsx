/** Área do aluno: a última posição, quem joga e o próximo exercício. O resto do dia vem abaixo. */
import { useMemo } from 'react'
import Board from '../components/Board'
import { Icon } from '../components/Icon'
import Num from '../components/Num'
import puzzles from '../data/puzzles.json'
import { STUDIES } from '../data/studies'
import { addDays, restDays } from '../lib/ciclos'
import { lastChannel } from '../lib/channel'
import { LEVELS, levelIndex } from '../lib/finais'
import { useRecords } from '../lib/memory'
import { TIMES, buildPlan, hasFocus, postponed, weekFocus } from '../lib/plan'
import type { Report } from '../lib/profile'
import { recordsOf } from '../lib/scan'
import { dueItems, liveStreak, setState, today, useDemo, useStore, type State } from '../lib/store'
import { feito, totalBandeiras } from '../lib/missao'
import { Subiu } from '../components/Patente'
import { PlanList, usePlan } from './trainer/Today'

const weekday = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
const when = (at: number) => { const d = new Date(at).toDateString(); return d === new Date().toDateString() ? 'hoje' : d === new Date(Date.now() - 864e5).toDateString() ? 'ontem' : `em ${new Date(at).toLocaleDateString('pt-BR')}` }
const plays = (c: 'w' | 'b') => <span className="to-move"><span className={'side-dot ' + c} />{c === 'w' ? 'Brancas jogam' : 'Pretas jogam'}</span>

export default function Hoje() {
  const s = useStore((x) => x)
  const demo = useDemo()
  const report = s.profile.report as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []), [report, all])
  const plan = usePlan(recs, all !== undefined)
  const { tasks, missao, ganhou, open } = plan
  const cic = s.ciclos.cur
  const rest = !!cic && restDays(cic).includes(today())
  const next = missao.passos.find((p) => !feito(p))
  const last = s.last
  const daily = puzzles[new Date().getDate() % puzzles.length]
  const dueTac = dueItems(s.srs).length
  const dueRep = dueItems(s.repertoire).length
  const streak = liveStreak(s)
  const bandeiras = totalBandeiras(s)
  const fresh = !demo && !report && !cic && s.xp === 0 && !bandeiras
  const ch = lastChannel()
  const study = ch?.featuredStudy ? STUDIES.find((x) => x.id === ch.featuredStudy) : undefined
  const week = weekFocus(report?.plan ?? [], today(), cic)
  const goOn = !!last && !last.done
  const side = daily.fen.split(' ')[1] as 'w' | 'b'
  // primeira visita: uma tela, duas perguntas, um botão. O resto só faz sentido depois do primeiro exercício
  if (fresh && !last) return (
    <div className="primeira">
      <h1>Vamos montar o seu treino</h1>
      <p className="lead">Duas perguntas e você já está no tabuleiro.</p>
      <fieldset>
        <legend>1. Qual é o seu rating, mais ou menos?</legend>
        <div className="opcoes">{([[0, 'Não sei'], ...LEVELS] as [number, string][]).map(([v, t]) => <label key={v}><input type="radio" name="nivel" checked={(s.finalsCourse.level ? LEVELS[levelIndex(s.finalsCourse.level)][0] : 0) === v} onChange={() => setState((x) => { x.finalsCourse.level = v || undefined })} /><span>{t}</span></label>)}</div>
      </fieldset>
      <fieldset>
        <legend>2. Quanto tempo você tem por dia?</legend>
        <div className="opcoes">{TIMES.map((t) => <label key={t}><input type="radio" name="tempo" checked={s.plan.minutes === t} onChange={() => setState((x) => { x.plan = { ...x.plan, minutes: t } })} /><span>{t} minutos</span></label>)}</div>
      </fieldset>
      <div className="col" style={{ gap: 10, alignItems: 'flex-start' }}>
        <a className="btn pri big" href={next?.href ?? `#/taticas/p/${daily.id}`} onClick={() => next && open(next)}>Começar meu primeiro treino</a>
        {next && <p className="small muted" style={{ margin: 0 }}>{next.title}, {next.min} minutos.</p>}
      </div>
      <p className="outra">Joga no Chess.com ou no Lichess? <a href="#/perfil">Monte o treino com as suas partidas</a></p>
      {study && <p className="outra">Veio pelo vídeo? <a href={`#/estudos/${study.id}`}>Abra o estudo {study.title}</a></p>}
    </div>
  )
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
          {next && !rest && (goOn || !last) && <a className="now-next" href={next.href} onClick={() => open(next)}><span className="small muted">{last ? 'Próximo passo da missão' : 'Depois, na missão de hoje'}</span><b>{next.title}</b><span className="small muted">{next.why} · {next.min} min</span></a>}
        </div>
      </section>

      <section className="dia" aria-label="Missão de hoje"><PlanList plan={plan} /></section>

      {(s.xp > 0 || bandeiras > 0) && <section className="placar ritmo" aria-label="Seu ritmo">
        <div>
          <p className="placar-n"><b><Num v={bandeiras} /></b><span>{bandeiras === 1 ? 'bandeira' : 'bandeiras'}<small>{ganhou ? 'A de hoje já é sua' : 'Uma por missão cumprida'}</small></span></p>
          <Semana activity={s.activity} bandeiras={s.bandeiras} />
        </div>
        <div>
          <p className="placar-n"><b className={streak ? 'fogo' : ''}><Num v={streak} /></b><span>{streak === 1 ? 'dia' : 'dias'} de ofensiva<small>{rest ? 'Descanso: a ofensiva continua' : s.streak.last === today() ? 'Treinou hoje' : 'Falta treinar hoje'}</small></span></p>
        </div>
        <a href={dueTac > 0 || dueRep === 0 ? '#/taticas/revisao' : '#/aberturas'}>
          <p className="placar-n"><b><Num v={dueTac + dueRep} /></b><span>{dueTac + dueRep === 1 ? 'revisão' : 'revisões'} para hoje<small>{dueTac + dueRep === 0 ? 'A memória está em dia' : `${dueTac} ${dueTac === 1 ? 'posição' : 'posições'}, ${dueRep} de repertório`}</small></span></p>
        </a>
      </section>}

      <div className="hoje-semana">
        {report?.plan?.length ? (
          <section>
            <h2 className="sec">Focos da semana{demo ? ' (demonstração)' : ''}</h2>
            <p className="sec-intro">Uma sugestão por dia. Ela entra na missão ou nos extras quando cabe no tempo que você escolheu. Revisões e ciclos vêm antes; o que ficar de fora é adiado, sem punição.</p>
            <ol className="plan">
              {week.map((w, i) => (
                <li key={w.day}>{w.focus ? <a href={w.focus.route}><span className="week-day">{i ? weekday(w.day) : 'Hoje'}</span><span className="grow"><b>{w.focus.title}</b>{i === 0 && <span className="small">{hasFocus(missao.passos, w.focus) ? 'Está na missão de hoje' : hasFocus(missao.extras, w.focus) ? 'Está nos treinos extras de hoje' : postponed(tasks, w.focus, s.plan.minutes, (m) => buildPlan(s, recs, m))}</span>}<span className="small muted">{w.focus.why.replace(/(\d)\.(\d)/g, '$1,$2')}</span></span></a>
                  : <div className="week-off"><span className="week-day">{i ? weekday(w.day) : 'Hoje'}</span>Descanso dos ciclos, sem xadrez</div>}</li>
              ))}
            </ol>
          </section>
        ) : study ? (
          <section className="col">
            <h2 className="sec">Estudo do vídeo</h2>
            <p className="sec-intro">Você chegou pelo {ch!.name}. Este é o estudo que acompanha o vídeo.</p>
            <a className="feat-study" href={`#/estudos/${study.id}`}><b>{study.title}</b><span className="small muted">{study.subtitle}</span></a>
            {ch?.featuredVideo && <a className="btn ghost sm" href={ch.featuredVideo} target="_blank" rel="noreferrer"><Icon n="externo" />Ver o vídeo</a>}
          </section>
        ) : (
          <section>
            <h2 className="sec">Treine o que mais custa pontos</h2>
            <p className="sec-intro">Com o Raio-X, suas últimas partidas viram um plano de treino só seu.</p>
            <div><a className="btn" href="#/perfil"><Icon n="raiox" />Fazer meu Raio-X</a></div>
          </section>
        )}
      </div>
    </div>
  )
}
/** A semana de segunda a domingo: cheio é dia com treino, bandeira é missão cumprida, aro dourado é hoje. */
function Semana({ activity, bandeiras }: Pick<State, 'activity' | 'bandeiras'>) {
  const t = today()
  const from = addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7))
  return (
    <ol className="semana">{Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i), did = !!activity[d], flag = bandeiras[d] !== undefined
      return <li key={d} className={(did ? 'feito' : '') + (d === t ? ' agora' : '')} style={{ animationDelay: `${i * 45}ms` }}><i>{did && <Icon n={flag ? 'bandeira' : 'check'} size={14} />}</i><span>{weekday(d)}</span><span className="sr-only">{flag ? 'missão cumprida' : did ? 'treinou' : d > t ? 'ainda não chegou' : 'sem treino'}</span></li> })}</ol>
  )
}
export const lastWeeks = (activity: Record<string, number>, n = 28) => Array.from({ length: n }, (_, i) => activity[addDays(today(), i - n + 1)] ?? 0)
