/** Fecho de cada etapa (resumo, prova misturada e o que fazer depois), fluxo de posições e finais por prazer. */
import { useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import TablePlay from '../../components/TablePlay'
import { Gate } from '../../components/LimitNote'
import Round, { type Mark } from './Round'
import SessionEnd from '../../components/SessionEnd'
import { helped } from '../../lib/aprendizado'
import { Loading, useDrills } from './Course'
import table from '../../data/finais-tabela.json'
import motor from '../../data/finais-motor.json'
import { FLOWS, FUN, STEPS } from '../../data/finais-temas'
import { EXEC, RESULT, STEP_MASTER, STEP_N, STEP_NEED, closeStep, masters, stepStage, levelGuess, nextFinal, record, required, stepItems, themeOf, addRun, closeExec, execLeft, execPosition, type Drill, type Drills, type ExecId } from '../../lib/finais'
import { turnOf } from '../../lib/chessutil'
import { beyond } from '../../lib/tablebase'
import { gainXp, getState, setState, useStore } from '../../lib/store'
import { left, spend } from '../../lib/usage'

const Head = ({ title, sub }: { title: string; sub: string }) => <div className="page-head"><div><a className="small" href="#/finais">← Finais</a><h1>{title}</h1><p>{sub}</p></div></div>
const known = (fen: string) => ((table as Record<string, Drill['r']>)[fen] ?? (motor as Record<string, Drill['r']>)[fen])

export function StepPage({ id }: { id: string }) {
  const st = STEPS.find((s) => s.id === id)!
  const { d, err } = useDrills()
  const [on, setOn] = useState(false)
  const log = useStore((s) => s.finalsCourse.steps[id])
  const fin = useStore((s) => s.finals)
  const course = useStore((s) => s.finalsCourse)
  const need = required(st)
  const mates = id === 'mates'
  const stage = stepStage(course, id, fin)
  if (on) return <div><Head title={`Prova da etapa: ${st.name}`} sub={`${STEP_N} posições misturadas, ${STEP_NEED} para fechar.`} />{d ? <Gate m="finals"><Test d={d} id={id} onExit={() => setOn(false)} /></Gate> : <Loading err={err} />}</div>
  return (
    <div>
      <Head title={st.name} sub={st.why} />
      <div className="col" style={{ maxWidth: 760, gap: 18 }}>
        {log?.passed && <Coach tone="certo" text={<><b>{stage === 'dominada' ? 'Etapa dominada.' : 'Etapa concluída.'}</b> {stage === 'dominada' ? '' : mates ? 'Para dominar, falta executar os mates abaixo sem ajuda. ' : ''}{st.after}</>} />}
        <div className="card">
          <h3>{log?.passed ? 'O que você já sabe' : 'O que esta etapa cobra'}</h3>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{need.map((t) => <li key={t.id} style={{ margin: '6px 0' }}><a href={`#/finais/tema/${t.id}`}>{t.name}</a>: {t.can}{log?.miss.includes(t.id) && <> <span className="tag">rever</span></>}</li>)}</ul>
        </div>
        <div className="card col">
          <h3 style={{ margin: 0 }}>O que é preciso</h3>
          <p className="small" style={{ margin: 0 }}><b>Para concluir:</b> {STEP_NEED} de {STEP_N} na prova.</p>
          <p className="small" style={{ margin: 0 }}><b>Para dominar:</b> {STEP_MASTER} de {STEP_N} na prova e {mates ? 'os quatro mates abaixo executados do começo ao fim, sem dica e sem voltar lance. Um afogamento não passa.' : `todos os temas dominados (${need.filter((t) => masters(fin[t.id])).length} de ${need.length} até aqui).`}</p>
        </div>
        <div className="card col">
          <h3 style={{ margin: 0 }}>1. Prova da etapa</h3>
          <p className="small" style={{ margin: 0 }}>{STEP_N} posições de todos os temas acima, sem dizer qual é. Se faltar algum tema, você estuda só ele e tenta de novo.</p>
          {!!log?.tries && <p className="small muted" style={{ margin: 0 }}>{log.tries === 1 ? '1 tentativa' : `${log.tries} tentativas`} · melhor: {log.best} de {STEP_N}</p>}
          <div className="row"><button className="btn pri" onClick={() => setOn(true)}>{log?.tries ? 'Refazer a prova' : 'Começar a prova'}</button></div>
        </div>
        {mates && (
          <div className="card col">
            <h3 style={{ margin: 0 }}>2. Executar os mates</h3>
            <p className="small" style={{ margin: 0 }}>A posição muda a cada tentativa. Errar um mate não apaga os que você já fez.</p>
            <ul className="plan">{EXEC.map((x) => { const e = course.exec?.[x]; return (
              <li key={x}><a href={`#/finais/etapa/mates/${x}`}>
                <Icon n={e?.ok ? 'check' : 'alvo'} />
                <span className="grow"><b>{themeOf(x)!.name}</b><span className="small muted">{e?.ok ? 'Executado sem ajuda' : e?.tries ? `${e.tries === 1 ? '1 tentativa' : `${e.tries} tentativas`}. ${e.why ?? ''}` : 'Ainda não executado'}</span></span>
                <span className="small">{e?.ok ? 'Repetir' : 'Executar'}</span>
              </a></li>) })}</ul>
          </div>
        )}
      </div>
    </div>
  )
}

/** Execução de um mate básico: uma tentativa por posição, sem dica e sem voltar lance. */
export function ExecPage({ id }: { id: ExecId }) {
  const { d, err } = useDrills()
  return <div><div className="page-head"><div><a className="small" href="#/finais/etapa/mates">← Etapa dos mates</a><h1>Executar: {themeOf(id)!.name}</h1><p>Leve até o xeque-mate, sem dica e sem voltar lance.</p></div></div>{d ? <Exec d={d} id={id} /> : <Loading err={err} />}</div>
}
function Exec({ d, id }: { d: Drills; id: ExecId }) {
  const t = themeOf(id)!
  const used = useRef<string[]>([])
  const draw = () => { const f = execPosition(d, id, used.current); used.current.push(f); return f }
  const [fen, setFen] = useState(draw)
  const [out, setOut] = useState<{ ok: boolean; why: string } | null>(null)
  const left = execLeft(useStore((s) => s.finalsCourse)).filter((x) => x !== id)
  const best = useStore((s) => s.finalsCourse.steps.mates?.best ?? 0)
  return (
    <div className="col">
      <TablePlay key={fen} fen={fen} known="vitória" mate strict onDone={() => gainXp(20, 'endgame')} onFirst={(ok, why) => {
        setState((s) => { s.finalsCourse = closeExec(s.finalsCourse, id, ok, why); s.finals[id] = addRun(s.finals[id], fen, ok) })
        setOut({ ok, why })
      }} />
      {out && (
        <>
          {!out.ok && <div className="card"><h3>O que rever antes da próxima</h3><p className="small" style={{ marginTop: 0 }}>{/fogamento/.test(out.why) ? 'Foi empate por afogamento. Antes de cada lance quieto, conte as casas que sobram para o rei adversário: se não houver nenhuma e não for xeque, é empate.' : out.why}</p><ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{t.rules.map((r) => <li key={r}>{r}</li>)}</ul></div>}
          {out.ok && !left.length && <Coach tone="certo" text={best >= STEP_MASTER ? 'Os quatro mates estão executados e a prova também passou da marca. Etapa dominada.' : `Os quatro mates estão executados. Para dominar a etapa falta a prova com ${STEP_MASTER} de ${STEP_N}.`} />}
          <NextSteps steps={[
            !out.ok && { onClick: () => { setOut(null); setFen(draw()) }, label: 'Tentar em outra posição', icon: 'retry' as const },
            !out.ok && { href: `#/finais/tema/${id}/${/fogamento/.test(out.why) ? 'detalhe' : 'treino'}`, label: /fogamento/.test(out.why) ? 'Mate ou afogamento? Ver os pares' : 'Treinar o tema' },
            out.ok && !!left[0] && { href: `#/finais/etapa/mates/${left[0]}`, label: `Próximo: ${themeOf(left[0])!.name}` },
            { href: '#/finais/etapa/mates', label: 'Voltar à etapa' },
          ]} />
        </>
      )}
    </div>
  )
}

function Test({ d, id, onExit }: { d: Drills; id: string; onExit: () => void }) {
  const st = STEPS.find((s) => s.id === id)!
  const make = () => stepItems(d, st, getState().finals)
  const [items, setItems] = useState(make)
  const [res, setRes] = useState<Mark[] | null>(null)
  const [stop, setStop] = useState(false)
  const [redo, setRedo] = useState<typeof items | null>(null)
  const [marks, setMarks] = useState<Mark[] | null>(null)
  if (stop) return <><Coach text="Prova interrompida. Nada foi registrado." /><NextSteps steps={[{ onClick: onExit, label: 'Voltar à etapa' }]} /></>
  if (res && redo) return <Round key="redo" review items={redo} title="Revisão do que precisou de ajuda" onStop={() => setRedo(null)} onEnd={(r) => { setMarks(r); setRedo(null) }} />
  if (!res) return <Round items={items} place={{ title: `Prova da etapa: ${st.name}`, href: `#/finais/etapa/${id}`, note: 'A prova recomeça, com posições sorteadas de novo.' }} title={`Prova da etapa, ${STEP_NEED} para fechar`} hide onStop={() => setStop(true)} onEnd={(r) => {
    const first = !getState().finalsCourse.steps[id]?.passed
    const good = r.filter((x) => x.ok).length
    setState((s) => {
      for (const x of r) s.finals[x.theme] = record(s.finals[x.theme], [x])
      s.finalsCourse = closeStep(s.finalsCourse, id, r)
    })
    spend('finals')
    gainXp(first && good >= STEP_NEED ? 80 : good * 3, 'endgame')
    setRes([...r])
  }} />
  const good = res.filter((x) => x.ok).length
  const pass = good >= STEP_NEED
  const miss = [...new Set(res.filter((x) => !x.ok).map((x) => x.theme))]
  const s = getState()
  const nx = nextFinal(s.finals, s.finalsCourse, levelGuess(s))
  return (
    <div className="col" style={{ maxWidth: 760 }}>
      <Coach tone={pass ? 'certo' : 'atencao'} text={`${good} de ${res.length}. ${pass ? 'Etapa concluída.' : `São ${STEP_NEED} para concluir.`}${pass && id === 'mates' && execLeft(s.finalsCourse).length ? ' Agora execute os mates sem ajuda para dominar.' : ''}${miss.length ? ` ${pass ? 'Ainda vale olhar' : 'Estude antes de repetir'}: ${miss.map((m) => themeOf(m)!.name).join(', ')}.` : ''}`} />
      {pass && <div className="card"><h3>E agora</h3><p style={{ margin: 0 }}>{nx.kind === 'pausa' ? st.after : nx.step.id === id ? st.after : `A sequência segue com a etapa “${nx.step.name}”.`}</p></div>}
      <SessionEnd list={(marks ?? res).map((x) => x.o)} review={!!marks} onReview={() => setRedo((marks ?? res).filter((x) => helped(x.o)).map((x) => items.find((y) => y.theme === x.theme && y.i === x.i)!))} steps={[
        !pass && !!miss[0] && { href: `#/finais/tema/${miss[0]}`, label: `Estudar: ${themeOf(miss[0])!.name}` },
        pass && nx.kind === 'pausa' && { href: '#/taticas', label: 'Treinar tática' },
        pass && id === 'mates' && !!execLeft(s.finalsCourse)[0] && { href: `#/finais/etapa/mates/${execLeft(s.finalsCourse)[0]}`, label: `Executar: ${themeOf(execLeft(s.finalsCourse)[0])!.name}` },
        pass && { href: '#/finais', label: nx.kind === 'pausa' ? 'Ver o curso' : 'Continuar o curso' },
        !pass && left('finals') > 0 && { onClick: () => { setItems(make()); setMarks(null); setRes(null) }, label: 'Refazer a prova', icon: 'retry' as const },
        { onClick: onExit, label: 'Voltar à etapa' },
      ]} />
    </div>
  )
}

const ASK: [Drill['r'], string][] = [['v', 'Brancas ganham'], ['e', 'Empate'], ['d', 'Pretas ganham']]
export function FlowPage({ id }: { id: string }) {
  const x = FLOWS.find((f) => f.id === id)!
  const [i, setI] = useState(0)
  const [ans, setAns] = useState<Drill['r'] | null>(null)
  const st = x.steps[i]
  const right = ans === known(st.fen)
  const next = FLOWS[(FLOWS.indexOf(x) + 1) % FLOWS.length]
  const msg: { t: string; e: Tone } = ans ? { t: `${right ? 'Isso' : 'Não'}. ${st.text}`, e: right ? 'certo' : 'atencao' } : { t: st.ask, e: 'pensar' }
  return (
    <div>
      <Head title={x.name} sub={x.intro} />
      <div className="study">
        <div className="board-col"><Board fen={st.fen} orientation="w" movable="none" /></div>
        <div className="panel">
          <span className="small muted">Posição {i + 1} de {x.steps.length} · {turnOf(st.fen) === 'w' ? 'brancas' : 'pretas'} jogam{beyond(st.fen) && ' · avaliação do motor'}</span>
          <Coach text={msg.t} tone={msg.e} />
          {!ans && <div className="row" role="group" aria-label="Avaliação da posição">{ASK.map(([r, t]) => <button key={r} className="btn" onClick={() => setAns(r)}>{t}</button>)}</div>}
          {ans && i + 1 < x.steps.length && <div className="row"><button className="btn pri" onClick={() => { setI(i + 1); setAns(null) }}>Acrescentar um detalhe</button></div>}
          {ans && i + 1 === x.steps.length && <NextSteps steps={[{ href: `#/finais/fluxo/${next.id}`, label: next.name }, { href: `#/finais/tema/${x.from}`, label: `Tema de base: ${themeOf(x.from)!.name}` }]} />}
        </div>
      </div>
    </div>
  )
}

export function FunPage({ id }: { id: string }) {
  const x = FUN.find((f) => f.id === id)!
  const [key, setKey] = useState(false)
  const next = FUN[(FUN.indexOf(x) + 1) % FUN.length]
  return (
    <div>
      <Head title={x.name} sub={x.text} />
      <div className="col">
        <TablePlay fen={x.fen} known={RESULT[known(x.fen)]} mate={false} onDone={() => setKey(true)} />
        {key ? <Coach text={x.key} /> : <div><button className="btn sm ghost" onClick={() => setKey(true)}>Ver a ideia</button></div>}
        <NextSteps title="Outro" steps={[{ href: `#/finais/prazer/${next.id}`, label: next.name }]} />
      </div>
    </div>
  )
}
