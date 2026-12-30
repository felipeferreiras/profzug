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
import { dueItems, liveStreak, setState, today, useDemo, useStore } from '../lib/store'
import { PlanList, usePlan } from './trainer/Today'

const MISSION_HREF: Record<string, string> = { puzzles: '#/taticas', review: '#/analise', endgame: '#/finais', lesson: '#/estrategia', study: '#/estudos' }
const weekday = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
const when = (at: number) => { const d = new Date(at).toDateString(); return d === new Date().toDateString() ? 'hoje' : d === new Date(Date.now() - 864e5).toDateString() ? 'ontem' : `em ${new Date(at).toLocaleDateString('pt-BR')}` }
const plays = (c: 'w' | 'b') => <span className="to-move"><span className={'side-dot ' + c} />{c === 'w' ? 'Brancas jogam' : 'Pretas jogam'}</span>

export default function Hoje() {
  const s = useStore((x) => x)
  const demo = useDemo()
  const report = s.profile.report as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []), [report, all])
  const { tasks, done, open } = usePlan(recs)
  const cic = s.ciclos.cur
  const rest = !!cic && restDays(cic).includes(today())
  const next = tasks.find((t) => t.id !== 'desc' && !done.includes(t.id))
  const last = s.last
  const daily = puzzles[new Date().getDate() % puzzles.length]
  const fresh = !demo && !report && !cic && s.xp === 0
  const dueTac = dueItems(s.srs).length
  const dueRep = dueItems(s.repertoire).length
  const streak = liveStreak(s)
  const ch = lastChannel()
  const study = ch?.featuredStudy ? STUDIES.find((x) => x.id === ch.featuredStudy) : undefined
  const week = weekFocus(report?.plan ?? [], today(), cic)
  const goOn = !!last && !last.done
  const side = daily.fen.split(' ')[1] as 'w' | 'b'
  return (
    <div className="hoje">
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
              <h1>{rest ? 'Hoje é dia de descanso' : !last ? 'Comece por uma posição' : next ? 'Seu próximo exercício' : last ? 'Treino de hoje aberto' : 'Comece por uma posição'}</h1>
              {rest ? <p style={{ margin: 0 }}>Entre um ciclo e outro, um dia inteiro sem xadrez. Volte amanhã.</p>
                : next && last ? <p style={{ margin: 0 }}><b>{next.title}</b><br /><span className="small muted">{next.why} · {next.min} min</span></p>
                  : !last ? <><span>{plays(side)}</span><p style={{ margin: 0 }}><b>{daily.title}</b><br /><span className="small muted">Puzzle do dia, para aquecer.</span></p></>
                    : <p style={{ margin: 0 }}>Você já abriu tudo o que estava no plano. Dá para seguir na trilha de táticas.</p>}
              {!rest && <div className="row">
                {last ? <a className="btn pri" href={next?.href ?? '#/taticas'} onClick={() => next && open(next)}><Icon n="play" />{next ? 'Começar' : 'Abrir a trilha'}</a> : <a className="btn pri" href={`#/taticas/p/${daily.id}`}><Icon n="play" />Resolver</a>}
              </div>}
              {last && <p className="small muted" style={{ margin: 0 }}>No tabuleiro, a última posição que você terminou: {last.title}, de {last.side === 'w' ? 'brancas' : 'pretas'}.</p>}
            </>
          )}
          {next && !rest && (goOn || !last) && <a className="now-next" href={next.href} onClick={() => open(next)}><span className="small muted">{last ? 'Próximo exercício' : 'Depois, no treino de hoje'}</span><b>{next.title}</b><span className="small muted">{next.why} · {next.min} min</span></a>}
        </div>
      </section>

      {fresh && (
        <section className="comeco" aria-label="Comece por aqui">
          <h2>Comece por aqui</h2>
          <p className="small muted" style={{ margin: 0 }}>Duas respostas bastam para montar o treino de hoje. Dá para mudar quando quiser.</p>
          <div className="row">
            <label className="small">Seu rating, mais ou menos <select className="input" value={s.finalsCourse.level ? LEVELS[levelIndex(s.finalsCourse.level)][0] : ''} onChange={(e) => setState((x) => { x.finalsCourse.level = +e.target.value || undefined })}><option value="">Não sei</option>{LEVELS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            <label className="small">Tempo por dia <select className="input" value={s.plan.minutes} onChange={(e) => setState((x) => { x.plan = { ...x.plan, minutes: +e.target.value } })}>{TIMES.map((t) => <option key={t} value={t}>{t} min</option>)}</select></label>
          </div>
          <p className="small" style={{ margin: 0 }}>Joga no Chess.com ou no Lichess? <a href="#/perfil">Faça o Raio-X</a>: o plano passa a mirar nos seus erros. Sem isso, ele segue o seu nível.</p>
        </section>
      )}
      <section className="dia" aria-label="Treino de hoje"><PlanList key={s.finalsCourse.level ?? 0} recs={recs} /></section>

      <section className="placar" aria-label="Seu ritmo">
        <div>
          <p className="placar-n"><b className={streak ? 'fogo' : ''}><Num v={streak} /></b><span>{streak === 1 ? 'dia' : 'dias'} de ofensiva<small>{rest ? 'Descanso: a ofensiva continua' : s.streak.last === today() ? 'Treinou hoje' : 'Falta treinar hoje'}</small></span></p>
          <Semana activity={s.activity} />
        </div>
        <a href={dueTac > 0 || dueRep === 0 ? '#/taticas/revisao' : '#/aberturas'}>
          <p className="placar-n"><b><Num v={dueTac + dueRep} /></b><span>{dueTac + dueRep === 1 ? 'revisão' : 'revisões'} para hoje<small>{dueTac + dueRep === 0 ? 'A memória está em dia' : `${dueTac} ${dueTac === 1 ? 'posição' : 'posições'}, ${dueRep} de repertório`}</small></span></p>
        </a>
      </section>

      <div className="hoje-duas">
        <section>
          <h2 className="sec">Missões de hoje</h2>
          <p className="sec-intro">{rest ? 'Em pausa: hoje é o descanso integral entre dois ciclos. A sua ofensiva não se perde.' : 'Opcionais. O que você faz no treino do dia já conta aqui, uma vez só.'}</p>
          {!rest && s.missions.list.map((m) => (
            <a className="mission" key={m.id} href={MISSION_HREF[m.kind]}>
              <div className={'chk' + (m.progress >= m.target ? ' done' : '')}>{m.progress >= m.target ? <Icon n="check" size={14} /> : ''}</div>
              <div className="grow">
                <div>{m.label}</div>
                <div className="bar"><i style={{ width: `${(m.progress / m.target) * 100}%` }} /></div>
              </div>
              <span className="meta">+{m.xp} XP</span>
            </a>
          ))}
        </section>
        {report?.plan?.length ? (
          <section>
            <h2 className="sec">Focos da semana{demo ? ' (demonstração)' : ''}</h2>
            <p className="sec-intro">Uma sugestão por dia. Ela entra no treino quando cabe no tempo que você escolheu. Revisões e ciclos vêm antes; o que ficar de fora é adiado, sem punição.</p>
            <ol className="plan">
              {week.map((w, i) => (
                <li key={w.day}>{w.focus ? <a href={w.focus.route}><span className="week-day">{i ? weekday(w.day) : 'Hoje'}</span><span className="grow"><b>{w.focus.title}</b>{i === 0 && <span className="small">{hasFocus(tasks, w.focus) ? 'Está no treino de hoje' : postponed(tasks, w.focus, s.plan.minutes, (m) => buildPlan(s, recs, m))}</span>}<span className="small muted">{w.focus.why.replace(/(\d)\.(\d)/g, '$1,$2')}</span></span></a>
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
/** A semana de segunda a domingo: cheio é dia com treino, aro dourado é hoje. */
function Semana({ activity }: { activity: Record<string, number> }) {
  const t = today()
  const from = addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7))
  return (
    <ol className="semana">{Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i), did = !!activity[d]
      return <li key={d} className={(did ? 'feito' : '') + (d === t ? ' agora' : '')} style={{ animationDelay: `${i * 45}ms` }}><i>{did && <Icon n="check" size={14} />}</i><span>{weekday(d)}</span><span className="sr-only">{did ? 'treinou' : d > t ? 'ainda não chegou' : 'sem treino'}</span></li> })}</ol>
  )
}
export const lastWeeks = (activity: Record<string, number>, n = 28) => Array.from({ length: n }, (_, i) => activity[addDays(today(), i - n + 1)] ?? 0)
