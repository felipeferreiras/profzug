import { Icon, PieceBadge, type IconName } from '../components/Icon'
import { setState, useStore, levelOf, dueItems, liveStreak, today, useDemo } from '../lib/store'
import { addDays, restDays } from '../lib/ciclos'
import { weekFocus } from '../lib/plan'
import { lastChannel } from '../lib/channel'
import { BRAND } from '../config/brand'
import Board from '../components/Board'
import puzzles from '../data/puzzles.json'
import { STUDIES } from '../data/studies'
import { useMemo } from 'react'
import Academies from '../components/Academies'
import { LEVELS, levelIndex } from '../lib/finais'
import { TIMES } from '../lib/plan'
import { PlanList } from './trainer/Today'
import { useRecords } from '../lib/memory'
import { recordsOf } from '../lib/scan'
import type { Report } from '../lib/profile'

const TIPS = [
  'Antes de cada lance, pergunte: o que o meu adversário quer?',
  'Xeques, capturas e ameaças — nessa ordem — antes de qualquer lance.',
  'Peão passado deve andar. Peão do adversário deve ser bloqueado.',
  'No final, o rei vira peça de ataque. Centralize.',
  'Perdeu duas seguidas? Levante, beba água e volte em 10 minutos.',
  'Torres adoram colunas abertas e a 7ª fileira.',
  'Cavalo na borda é triste.',
]

const weekday = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
export default function Home() {
  const s = useStore((x) => x)
  const lvl = levelOf(s.xp)
  const dueTac = dueItems(s.srs).length
  const dueRep = dueItems(s.repertoire).length
  const due = dueTac + dueRep
  const MISSION_HREF: Record<string, string> = { puzzles: '#/taticas', review: '#/analise', endgame: '#/finais', lesson: '#/estrategia', study: '#/estudos' }
  const tip = TIPS[new Date().getDate() % TIPS.length]
  const daily = puzzles[new Date().getDate() % puzzles.length]
  const ch = lastChannel()
  const fromChannel = ch?.featuredStudy ? STUDIES.find((x) => x.id === ch.featuredStudy) : undefined
  const featured = fromChannel ?? STUDIES[0]
  const video = (fromChannel && ch?.featuredVideo) || featured.video
  void BRAND
  const days = Array.from({ length: 28 }, (_, i) => {
    return s.activity[addDays(today(), i - 27)] ?? 0
  })
  const report = s.profile.report as Report | undefined
  const streak = liveStreak(s)
  const demo = useDemo()
  const cic = s.ciclos.cur
  // ainda sem nada feito: duas perguntas antes de tudo
  const fresh = !demo && !report && !cic && s.xp === 0
  const rest = !!cic && restDays(cic).includes(today())
  const week = weekFocus(report?.plan ?? [], today(), cic)
  const all = useRecords()
  const recs = useMemo(() => recordsOf(s.profile.report as Report | undefined, all ?? []), [s.profile.report, all])
  return (
    <div className="col" style={{ gap: 22 }}>
      <section className="hero">
        <div>
          <h1>{s.name ? `Bora treinar, ${s.name}?` : 'Seu xadrez, lance a lance, com o motor do seu lado'}</h1>
          <p>
            Conecte seus perfis do Chess.com e do Lichess, descubra onde você perde pontos e treine exatamente isso: táticas, finais, estratégia dos clássicos e os estudos que acompanham os vídeos.
          </p>
          <div className="row">
            <a className="btn pri" href="#/perfil"><Icon n="raiox" />Fazer meu Raio-X</a>
            <a className="btn" href="#/taticas"><Icon n="taticas" />Treinar táticas</a>
          </div>
        </div>
        <a className="hero-board" href={`#/taticas/p/${daily.id}`} aria-label={`Puzzle do dia: ${daily.title}`}>
          <Board fen={daily.fen} orientation={daily.fen.split(' ')[1] as 'w' | 'b'} coords={false} />
          <span className="hero-cap"><b>Puzzle do dia</b> · {daily.title} · {daily.fen.split(' ')[1] === 'w' ? 'brancas' : 'pretas'} jogam</span>
        </a>
      </section>

      <div className="grid g4">
        <div className="card flat kpi"><b className="kpi-lvl"><PieceBadge code={lvl.icon} size={26} />{lvl.name}</b><span>{s.xp} XP{lvl.next ? ` · faltam ${lvl.next.xp - s.xp} para ${lvl.next.name}` : ''}</span></div>
        <div className="card flat kpi"><b>{streak}</b><span>{streak === 1 ? 'dia' : 'dias'} de ofensiva {rest ? '· descanso, a ofensiva continua' : s.streak.last === today() ? '· treinou hoje' : '· falta treinar hoje'}</span></div>
        <div className="card flat kpi"><b>{s.puzzle.rating}</b><span>rating de puzzles · {s.puzzle.solved}/{s.puzzle.attempts} resolvidos</span></div>
        <a className="card flat kpi kpi-link" href={dueTac > 0 || dueRep === 0 ? '#/taticas/revisao' : '#/aberturas'}><b>{due}</b><span>{due === 0 ? 'revisões para hoje' : `para revisar hoje · ${dueTac} ${dueTac === 1 ? 'posição' : 'posições'}, ${dueRep} de repertório`}</span></a>
      </div>

      {fresh && (
        <section className="card col" aria-label="Comece por aqui">
          <h2 style={{ margin: 0 }}>Comece por aqui</h2>
          <p className="small muted" style={{ margin: 0 }}>Duas respostas bastam para montar o treino de hoje. Dá para mudar quando quiser.</p>
          <div className="row">
            <label className="small">Seu rating, mais ou menos <select className="input" value={s.finalsCourse.level ? LEVELS[levelIndex(s.finalsCourse.level)][0] : ''} onChange={(e) => setState((x) => { x.finalsCourse.level = +e.target.value || undefined })}><option value="">Não sei</option>{LEVELS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            <label className="small">Tempo por dia <select className="input" value={s.plan.minutes} onChange={(e) => setState((x) => { x.plan = { ...x.plan, minutes: +e.target.value } })}>{TIMES.map((t) => <option key={t} value={t}>{t} min</option>)}</select></label>
          </div>
          <p className="small" style={{ margin: 0 }}>Joga no Chess.com ou no Lichess? <a href="#/perfil">Faça o Raio-X</a>: o plano passa a mirar nos seus erros. Sem isso, ele segue o seu nível.</p>
        </section>
      )}
      <div className="card"><PlanList key={s.finalsCourse.level ?? 0} recs={recs} /></div>
      <Academies />

      <div className="grid g2">
        <div className="card">
          <h3>Missões de hoje</h3>
          <p className="small muted" style={{ margin: 0 }}>{rest ? 'Em pausa: hoje é o descanso integral entre dois ciclos. A sua ofensiva não se perde.' : 'Opcionais. O que você faz no treino do dia já conta aqui, uma vez só.'}</p>
          {!rest && s.missions.list.map((m) => (
            <a className="mission" key={m.id} href={MISSION_HREF[m.kind]}>
              <div className={'chk' + (m.progress >= m.target ? ' done' : '')}>{m.progress >= m.target ? <Icon n="check" size={14} /> : ''}</div>
              <div className="grow">
                <div style={{ fontWeight: 500 }}>{m.label}</div>
                <div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${(m.progress / m.target) * 100}%` }} /></div>
              </div>
              <span className="meta">+{m.xp} XP</span>
            </a>
          ))}
          <div className="mt">
            <div className="meta" style={{ marginBottom: 8 }}>Últimas 4 semanas</div>
            <div className="heat">
              {days.map((v, i) => (
                <i key={i} title={`${v} XP`} style={{ background: v === 0 ? undefined : `rgba(189,153,91,${Math.min(1, 0.25 + v / 150)})` }} />
              ))}
            </div>
          </div>
        </div>
        <div className="card col">
          <h3>{fromChannel ? 'Estudo do vídeo' : 'Estudo em destaque'}</h3>
          {fromChannel && <p className="small muted" style={{ margin: 0 }}>Você chegou pelo {ch!.name}. Este é o estudo que acompanha o vídeo.</p>}
          <a className="feat-study" href={`#/estudos/${featured.id}`}>
            <b>{featured.title}</b>
            <span className="small muted">{featured.chapters.length} {featured.chapters.length === 1 ? 'capítulo' : 'capítulos'} · {featured.tags.join(' · ')}</span>
          </a>
          <p className="small muted" style={{ margin: 0 }}>{featured.subtitle}</p>
          <div className="row"><a className="btn sm" href={`#/estudos/${featured.id}`}>Abrir estudo</a>{video && <a className="btn ghost sm" href={video} target="_blank" rel="noreferrer"><Icon n="externo" />Ver o vídeo</a>}<a className="btn ghost sm" href="#/estudos">Ver todos</a></div>
          <p className="small quote" style={{ marginTop: 'auto', marginBottom: 0 }}>Dica do dia: {tip}</p>
        </div>
      </div>

      {report?.plan?.length ? (
        <div className="card hl">
          <h3>Focos da semana{demo ? ' (demonstração)' : ''}</h3>
          <p className="small muted" style={{ marginTop: 0 }}>Um por dia. O foco entra nos {s.plan.minutes} minutos do treino do dia, não soma tempo.</p>
          <ol className="plan">
            {week.map((w, i) => (
              <li key={w.day}>{w.focus ? <a href={w.focus.route}><span className="week-day">{i ? weekday(w.day) : 'Hoje'}</span><span className="grow"><b>{w.focus.title}</b><span className="small muted">{w.focus.why.replace(/(\d)\.(\d)/g, '$1,$2')}</span></span></a>
                : <div className="week-off"><span className="week-day">{i ? weekday(w.day) : 'Hoje'}</span>Descanso dos ciclos, sem xadrez</div>}</li>
            ))}
          </ol>
        </div>
      ) : fresh ? null : (
        <div className="card">
          <div className="row">
            <div className="grow">
              <h3>Nenhum diagnóstico ainda</h3>
              <p className="muted small">Faça o Raio-X: suas últimas partidas viram um plano de treino só seu.</p>
            </div>
            <a className="btn gold" href="#/perfil">Começar Raio-X</a>
          </div>
        </div>
      )}

      <div>
        <h2>Trilhas de treino</h2>
        <div className="grid g3">
          {[
            ['#/taticas', 'taticas', 'Táticas por tema', `Mais de 2.400 puzzles por tema e nível, o diário do Lichess, corrida contra o relógio e os erros das suas partidas.`],
            ['#/laboratorio', 'alvo', 'Laboratório', 'Treinos de visão, sacrifícios, trocas e posições misturadas, como numa partida real.'],
            ['#/estrategia', 'estrategia', 'Estratégia dos clássicos', 'Capablanca, Nimzowitsch e Lasker em lições de “encontre o plano”, com o motor conferindo.'],
            ['#/finais', 'finais', 'Finais', 'Curso por etapas: explicação, exercícios com resultado exato, jogo contra a tabela e prova.'],
            ['#/aberturas', 'repertorio', 'Repertório', 'Treine suas aberturas lance a lance, com repetição espaçada.'],
            ['#/estudos', 'estudos', 'Estudos', `${STUDIES.length} estudos interativos. Crie, compartilhe por link ou QR no vídeo e importe do Lichess.`],
            ['#/analise', 'analise', 'Análise de partidas', 'Cole um PGN, veja os lances classificados e a precisão de cada lado.'],
          ].map(([href, ic, t, d]) => (
            <a key={href} className="card click" href={href}>
              <h3 className="trail-t"><Icon n={ic as IconName} size={18} />{t}</h3>
              <p className="small muted" style={{ margin: 0 }}>{d}</p>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
