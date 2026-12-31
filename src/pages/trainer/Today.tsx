import { glide } from '../../lib/gestos'
import { useEffect, useMemo } from 'react'
import Abre from '../../components/Abre'
import { Icon } from '../../components/Icon'
import { buildPlan, TIMES, type Task } from '../../lib/plan'
import { finalsShare, levelGuess } from '../../lib/finais'
import { dayOf, phase } from '../../lib/ciclos'
import { ANTES, comProva, semanaDe, situacao, temaDe } from '../../lib/semana'
import { abrir, andamento, feito, montar, type Passo } from '../../lib/missao'
import { getState, useStore, useToday, setState } from '../../lib/store'
import type { GameRecord } from '../../lib/record'

/** O plano do dia já dividido em missão e extras. `ready` espera as partidas carregarem, para a missão nascer certa. */
export function usePlan(recs: GameRecord[], ready = true) {
  const s = useStore((x) => x)
  const day = useToday()
  const level = s.finalsCourse.level
  // montado uma vez por dia, nível e tempo escolhido: não muda enquanto o aluno treina
  const { semana, plan } = useMemo(() => {
    const semana = semanaDe(s, recs, day)
    const com = { ...s, semana }
    const plan = buildPlan(com, recs, s.plan.minutes)
    return { semana, plan: situacao(com, day).aberta ? comProva(plan, semana.tema, s.plan.minutes) : plan }
  }, [recs, s.plan.minutes, day, level]) // eslint-disable-line
  const missao = montar(s.missao, plan, day)
  useEffect(() => { if (ready && semana.ini !== getState().semana.ini || ready && semana.tema !== getState().semana.tema) setState((x) => { x.semana = semana }) }, [ready, semana])
  useEffect(() => { if (ready && missao !== getState().missao) setState((x) => { x.missao = missao }) }, [ready, plan, day]) // eslint-disable-line
  const rest = plan[0]?.id === 'desc'
  return { tasks: rest ? plan : [...missao.passos, ...missao.extras], missao, rest, ganhou: s.bandeiras[day] !== undefined, open: abrir, minutes: s.plan.minutes }
}

const quanto = (p: Passo) => (feito(p) ? 'feito' : andamento(p) ? `${Math.round(andamento(p) * 100)}%` : `${p.min} min`)
function Passos({ list, open }: { list: Passo[]; open: (t: Task) => void }) {
  return (
    <ol className="plan sumula-dia">
      {list.map((p) => (
        <li key={p.id}>
          <a href={p.href} onClick={() => open(p)} className={feito(p) ? 'did' : ''}>
            <Icon n={feito(p) ? 'check' : p.icon} />
            <span className="grow"><b>{p.title}</b><span className="small muted">{p.why}</span></span>
            <span className="plan-min">{quanto(p)}</span>
          </a>
        </li>
      ))}
    </ol>
  )
}

/** Quatro missões e a prova. O selo fica no fim. */
function Semana() {
  const s = useStore((x) => x)
  const day = useToday()
  const tema = temaDe(s.semana.tema)
  if (!tema) return null
  const { selo, refaz, feitas, total, aberta, meio } = situacao(s, day)
  const cheias = selo || meio ? ANTES : refaz ? ANTES - total + feitas : feitas
  const falta = total - feitas
  const diz = selo ? 'Prova vencida. O selo é seu, e na próxima missão começa um tema novo.'
    : meio ? 'A prova está no meio. Continue de onde parou.'
      : aberta ? 'A prova está aberta e é a missão de hoje.'
        : falta === 0 ? 'A prova é a sua próxima missão.'
          : `${refaz ? 'O selo ainda não veio. ' : ''}${falta === 1 ? 'Falta 1 missão' : `Faltam ${falta} missões`} para a ${refaz ? 'próxima ' : ''}prova. Dias de folga não tiram nada.`
  return (
    <section className="tema-semana" aria-label="Tema da semana">
      <div className="grow"><h3>Tema da semana: {tema.nome}</h3><p className="small muted" style={{ margin: 0 }}>{diz}</p></div>
      <ol className="etapas">{Array.from({ length: ANTES }, (_, i) => <li key={i} className={i < cheias ? 'feito' : ''}><i>{i < cheias ? <Icon n="bandeira" size={14} /> : i + 1}</i><span className="sr-only">Missão {i + 1}{i < cheias ? ', cumprida' : ''}</span></li>)}
        <li className={'prova' + (selo ? ' feito' : aberta ? ' agora' : '')}><i>{selo && <Icon n="check" size={14} />}<span>Prova</span></i>{selo && <span className="sr-only">vencida</span>}</li></ol>
    </section>
  )
}

export function PlanList({ plan }: { plan: ReturnType<typeof usePlan> }) {
  const { tasks, missao, rest, ganhou, open, minutes } = plan
  const cic = useStore((s) => s.ciclos.cur)
  const ph = cic && phase(cic, dayOf())
  const n = missao.passos.length
  const min = missao.passos.reduce((a, p) => a + p.min, 0)
  return (
    <>
      <div className="missao-topo">
        <div className="grow">
          <h2 className="sec">{rest ? 'Sem missão hoje' : 'Missão de hoje'}</h2>
          {!rest && <><p className="missao-nome">{missao.nome}</p><p className="small muted" style={{ margin: 0 }}>{n} {n === 1 ? 'passo' : 'passos'} · {min} min</p></>}
        </div>
        <div className="tabs" ref={glide} role="group" aria-label="Tempo disponível">
          {TIMES.map((t) => <button key={t} className={minutes === t ? 'on' : ''} aria-pressed={minutes === t} onClick={() => setState((s) => (s.plan = { ...s.plan, minutes: t }))}>{t} min</button>)}
        </div>
      </div>
      {ph?.k === 'descanso' && !rest && <p className="small muted">{cic!.mode === 'livre' ? `Ciclo ${ph.n - 1} concluído. O ciclo ${ph.n} abre amanhã. No modo flexível o resto do treino continua: é uma adaptação nossa, porque no método original há um dia inteiro sem xadrez.` : `Ciclo ${ph.n - 1} concluído. Amanhã é dia de descanso, sem xadrez. Retome em ${ph.until.split('-').reverse().join('/')}.`}</p>}
      {rest ? (
        <ol className="plan sumula-dia">{tasks.map((t) => <li key={t.id}><a href={t.href}><Icon n={t.icon} /><span className="grow"><b>{t.title}</b><span className="small muted">{t.why}</span></span></a></li>)}</ol>
      ) : <>
        <Passos list={missao.passos} open={open} />
        <p className={'missao-premio' + (ganhou ? ' ganha' : '')}><Icon n="bandeira" size={20} /><span>{ganhou ? <><b>Bandeira de hoje conquistada.</b> A próxima vem amanhã.</> : <><b>{n === 1 ? 'Cumpra o passo' : `Cumpra os ${n} passos`} e ganhe a bandeira de hoje.</b> Cada um se fecha com os exercícios ou com o tempo de treino, não só por abrir.</>}</span></p>
        <Semana />
        {missao.extras.length > 0 && <Abre className="solta" head={<b>Se quiser treinar mais</b>}><Passos list={missao.extras} open={open} /></Abre>}
      </>}
    </>
  )
}
export default function Today({ recs }: { recs: GameRecord[] }) {
  const share = useStore((s) => Math.round(finalsShare(levelGuess(s)) * 100))
  return (
    <div className="col" style={{ gap: 16, maxWidth: 820 }}>
      <PlanList plan={usePlan(recs)} />
      <p className="small muted">A missão junta o que venceu para revisão, o tema da semana e um treino misturado. O tema sai das dificuldades mais frequentes nas suas partidas que ainda não foram superadas. Sem partidas, sai dos temas em que você mais erra. No seu nível, táticas e finais dividem o tempo dos dois cursos em cerca de {100 - share}% e {share}%.</p>
    </div>
  )
}
