/** Curso de finais: etapas, página do tema, treino, jogo, prova, revisão e rodada misturada. */
import Abre from '../../components/Abre'
import Mini from '../../components/Mini'
import { useEffect, useState } from 'react'
import Coach from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import TablePlay from '../../components/TablePlay'
import { Icon } from '../../components/Icon'
import Round, { type Mark } from './Round'
import SessionEnd from '../../components/SessionEnd'
import { helped } from '../../lib/aprendizado'
import Pairs from './Pairs'
import { Gate } from '../../components/LimitNote'
import Decide from './Decide'
import Demo from './Demo'
import { FLOWS, FUN, IDEAS, STEPS, type Step } from '../../data/finais-temas'
import { EXAM_N, EXAM_NEED, LEVELS, REVIEW_N, REVIEW_NEED, STAGE, STEP_N, TRAIN_N, blank, clearMiss, closeExam, dueFinals, levelGuess, levelIndex, loadDrills, addRun, masters, ratingRef, ratingRefs, runsOf, stepStage, EXAM_MASTER, RUNS, RUNS_NEED, nextFinal, pick, pickMixed, playList, record, required, shapesOf, stageOf, stepFor, stepOf, themeOf, linksOf, type Drills, type Item, type Link, type Next } from '../../lib/finais'
import { turnOf } from '../../lib/chessutil'
import { left, spend } from '../../lib/usage'
import { gainXp, getState, isDemo, setState, useStore } from '../../lib/store'
import { TC_PT } from '../../lib/profile'

const MIX_N = 8
const href = (id: string, m = '') => `#/finais/tema/${id}${m && '/' + m}`

const refName = (r: { site: string; tc: string }) => `${r.site === 'chesscom' ? 'Chess.com' : 'Lichess'} ${TC_PT[r.tc] ?? r.tc}`
const range = (st: Step) => (st.max > 3000 ? `Rating ${st.min} ou mais` : st.min ? `Rating ${st.min} a ${st.max}` : `Rating até ${st.max}`)

function Now({ nx, passed }: { nx: Next; passed: number }) {
  const s = nx.step
  if (nx.kind === 'pausa') return (
    <>
      <span className="meta">Etapa fechada: {s.name}</span>
      <h2 style={{ margin: 0 }}>Por enquanto, chega de finais novos</h2>
      <p style={{ margin: 0 }}>{s.after}</p>
      <div className="row">
        <a className="btn pri" href="#/taticas">Treinar tática</a>
        <a className="btn" href="#/estrategia">Estratégia</a>
        <a className="btn" href="#/treinador/finais">Finais das suas partidas</a>
        {nx.up && <button className="btn ghost" onClick={() => setState((x) => { x.finalsCourse.ahead = nx.up!.id })}>Estudar só mais uma etapa: {nx.up.name}</button>}
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>As revisões continuam aparecendo aqui no dia certo. Quando o seu rating passar para outra faixa, a próxima etapa abre sozinha.</p>
    </>
  )
  if (nx.kind === 'sondar' || nx.kind === 'fechar') return (
    <>
      <span className="meta">{nx.kind === 'sondar' ? 'Antes do seu nível, a base' : 'Falta fechar a etapa'}</span>
      <h2 style={{ margin: 0 }}>Prova da etapa: {s.name}</h2>
      <p style={{ margin: 0 }}>{nx.kind === 'sondar' ? 'Cada etapa usa as anteriores. Se você já sabe esta, a prova leva poucos minutos. Se errar algo, estuda só o que faltou.' : 'Você já passou por todos os temas dela. Agora eles vêm misturados, sem nome, como numa partida.'}</p>
      <div className="row"><a className="btn pri" href={`#/finais/etapa/${s.id}`}>Fazer a prova</a>{nx.kind === 'sondar' && <a className="btn" href={href(s.themes[0].id)}>Prefiro estudar do começo</a>}</div>
    </>
  )
  return (
    <>
      <span className="meta">{nx.kind === 'revisao' ? 'Revisão de hoje' : passed ? 'Próximo tema' : 'Comece por aqui'}</span>
      <h2 style={{ margin: 0 }}>{nx.theme.name}</h2>
      <p style={{ margin: 0 }}>{nx.theme.can}</p>
      <div className="row">
        <a className="btn pri" href={href(nx.theme.id, nx.kind === 'revisao' ? 'revisao' : '')}>{nx.kind === 'revisao' ? 'Revisar agora' : 'Estudar o tema'}</a>
        <a className="btn ghost" href="#/finais/misturado">Rodada misturada</a>
      </div>
    </>
  )
}

export function Course() {
  const s = useStore((x) => x)
  const f = s.finals
  const c = s.finalsCourse
  const rating = levelGuess(s)
  const at = levelIndex(rating)
  const nx = nextFinal(f, c, rating)
  const due = dueFinals(f)
  const passed = Object.values(f).filter((x) => x.passed).length
  const shut = STEPS.filter((x) => c.steps[x.id]?.passed).length
  const refs = ratingRefs(s)
  const ref = ratingRef(s)
  const skill = !!s.skills.finais?.level
  const usesRef = !c.level && !skill && !!ref
  const setLevel = (v: string) => setState((x) => {
    x.finalsCourse.ahead = undefined
    x.finalsCourse.level = v.startsWith('ref:') ? undefined : +v || undefined
    if (v.startsWith('ref:')) x.finalsCourse.ref = v.slice(4)
  })
  return (
    <div className="col" style={{ gap: 40 }}>
      <div className="agora-final">
        {(nx.kind === 'tema' || nx.kind === 'revisao') && <Mini fen={nx.theme.ex.fen} />}
        <div className="col">
        <Now nx={nx} passed={passed} />
        <div className="row small" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <label>Seu nível <select className="input" value={c.level ? String(LEVELS[levelIndex(c.level)][0]) : usesRef ? 'ref:' + ref!.key : ''} onChange={(e) => setLevel(e.target.value)}>
            {!refs.length || skill ? <option value="">{skill && !c.level ? `Prova de competências (${Math.round(rating)})` : 'Automático'}</option> : null}
            {!skill && refs.map((r) => <option key={r.key} value={'ref:' + r.key}>{refName(r)}: {r.rating}</option>)}
            {LEVELS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select></label>
          <span className="muted">{shut} de {STEPS.length} etapas fechadas{due.length > 1 && ` · ${due.length} revisões para hoje`}</span>
        </div>
        {!rating && <p className="tiny muted" style={{ margin: 0 }}>Ainda não sei o seu rating, então a sequência começa do início. Informe o seu nível para ajustar.</p>}
        {usesRef && <p className="tiny muted" style={{ margin: 0 }}>Referência: {refName(ref!)}{s.profile.report && isDemo() ? ', do perfil de demonstração' : ''}{refs.length > 1 ? ', o ritmo em que você mais joga ou o que você escolheu. Cada site tem a sua escala, então os ratings não são somados.' : '.'}</p>}
        <p className="small" style={{ margin: 0 }}><b>Quanto finais pesam no seu treino:</b> {STEPS[at].dose}</p>
        </div>
      </div>
      <Abre className="solta" head={<b>Como este curso funciona</b>}>
        <ul className="small" style={{ paddingLeft: 18, marginBottom: 0 }}>
          <li>Você estuda os finais que aparecem no seu nível, e não todos os que existem.</li>
          <li>A ordem é de baixo para cima. Uma etapa só faz sentido com as anteriores bem sabidas.</li>
          <li>Vá até a etapa do seu rating ou, no máximo, uma acima.</li>
          <li>O objetivo é entender. Por isso há pares de posições quase iguais, em que um detalhe muda o resultado.</li>
          <li>Fechou a etapa, pare. O tempo rende mais em tática, estratégia e nas suas partidas até o rating subir.</li>
        </ul>
        <p className="tiny muted" style={{ marginBottom: 0 }}>A divisão por rating e esse jeito de estudar seguem a proposta de Jeremy Silman no Complete Endgame Course. Os textos e as posições de treino são nossos.</p>
      </Abre>
      <ol className="trilho">
      {STEPS.map((st, n) => {
        const done = c.steps[st.id]
        const later = n > at + 1
        const body = (
          <>
            <p className="sec-intro">{range(st)}, em média. {st.why}{later && ' Pode abrir, mas rende pouco antes de fechar as etapas de baixo.'}</p>
            <div className="temas">
              {st.themes.map((t) => {
                const g = stageOf(f[t.id])
                const miss = done?.miss.includes(t.id)
                return (
                  <a key={t.id} className={'tema' + (f[t.id]?.passed ? ' ok' : '')} href={href(t.id)}>
                    <Mini fen={t.ex.fen} />
                    <span>
                      <span className="meta">{t.kind}</span>
                      <b>{t.name}</b>
                      <span className="small">{t.can}</span>
                      {miss ? <span className="tag">Rever</span> : g !== 'novo' ? <span className={'tag' + (f[t.id]?.passed ? ' ok' : '')}>{f[t.id]?.passed && <Icon n="check" size={14} />}{STAGE[g]}</span> : t.optional ? <span className="tag">opcional</span> : done?.passed && t.since && t.since > done.passed ? <span className="tag">novo no curso</span> : null}
                    </span>
                  </a>
                )
              })}
            </div>
            <div className="row mt"><a className="btn sm" href={`#/finais/etapa/${st.id}`}>{done?.passed ? 'Ver resumo e refazer a prova' : 'Prova da etapa'}</a>{!!done?.tries && !done.passed && <span className="small muted">melhor: {done.best} de {STEP_N}</span>}</div>
          </>
        )
        const shutNow = !!done?.passed
        const here = n === at && rating > 0
        const head = <><h2>{st.name}</h2>{shutNow ? <span className="tag ok">{stepStage(c, st.id, f) === 'dominada' ? 'dominada' : 'concluída'}</span> : here ? <span className="tag">seu nível</span> : null}<span className="etapa-n">{st.themes.filter((t) => f[t.id]?.passed).length} de {st.themes.length}</span></>
        return (
          <li key={st.id} className={'etapa' + (shutNow ? ' ok' : '') + (here ? ' aqui' : '')}>
            <span className="etapa-no" aria-hidden>{shutNow ? <Icon n="check" size={18} /> : n + 1}</span>
            <Abre head={head} open={!later && !shutNow}>{body}</Abre>
          </li>
        )
      })}
      </ol>
      <section>
        <h2 className="sec">Fluxo: do conhecido ao complexo</h2>
        <p className="sec-intro">Uma posição que você domina ganha um detalhe a mais. Serve a quem já fechou as etapas de torres.</p>
        <div className="linhas duas">{FLOWS.map((x) => <a key={x.id} href={`#/finais/fluxo/${x.id}`}><span><b>{x.name}</b><span>{x.intro}</span></span><Icon n="prox" size={18} /></a>)}</div>
      </section>
      <section>
        <h2 className="sec">Ideias para finais complexos</h2>
        <p className="sec-intro">Para a partir de 1800. Leve uma pergunta de cada vez para as suas partidas.</p>
        <div className="grid dupla">{IDEAS.map((x) => <div key={x.name} className="card col"><h3 style={{ margin: 0 }}>{x.name}</h3><p className="small" style={{ margin: 0 }}>{x.text}</p><p className="small muted" style={{ margin: 0 }}>{x.ask}</p><Decide d={x.try} /></div>)}</div>
      </section>
      <section>
        <h2 className="sec">Por prazer</h2>
        <p className="sec-intro">Para qualquer nível, sem prova e sem cobrança.</p>
        <div className="linhas duas">{FUN.map((x) => <a key={x.id} href={`#/finais/prazer/${x.id}`}><span><b>{x.name}</b></span><Icon n="prox" size={18} /></a>)}</div>
      </section>
    </div>
  )
}

export function useDrills() {
  const [d, setD] = useState<Drills | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    let on = true
    loadDrills().then((x) => on && setD(x), () => on && setErr(true))
    return () => { on = false }
  }, [])
  return { d, err }
}
export const Loading = ({ err }: { err: boolean }) => (err ? <div className="notice err">Os exercícios não carregaram. Confira a conexão e recarregue a página.</div> : <p className="muted">Carregando exercícios…</p>)

export function ThemePage({ id, mode }: { id: string; mode?: string }) {
  const t = themeOf(id)!
  const { d, err } = useDrills()
  const f = useStore((s) => s.finals[id])
  const title = { treino: 'Treino', detalhe: 'O que mudou?', jogar: 'Jogar até o fim', prova: 'Prova', revisao: 'Revisão' }[mode ?? '']
  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href={title ? href(id) : '#/finais'}>← {title ? t.name : 'Finais'}</a>
          <h1>{title ? `${title} · ${t.name}` : t.name}</h1>
          <p>{t.can}</p>
        </div>
      </div>
      {!title ? <Idea id={id} /> : mode === 'detalhe' ? <Pairs id={id} /> : !d ? <Loading err={err} /> : mode === 'jogar' ? <Play id={id} d={d} /> : mode === 'revisao' && !f?.passed ? <Coach text={<>A revisão abre depois da prova. <a href={href(id, 'prova')}>Fazer a prova</a></>} /> : mode === 'revisao' ? <Work key={mode} id={id} d={d} mode="revisao" /> : <Gate key={mode} m="finals"><Work id={id} d={d} mode={mode as 'treino' | 'prova'} /></Gate>}
    </div>
  )
}

/** Temas em que se aprende a defender: o tabuleiro fica do lado de quem joga. */
const DEFENDS = ['philidor', 'bispos-opostos', 'bispos-iguais', 'torre-peca', 'bispo-errado', 'bispos-dois-peoes', 'vancura', 'philidor-imperfeita', 'fortalezas', 'torres-dois-um', 'torres-tres-dois', 'torres-quatro-tres']
const OUT = { b: 'as brancas ganham', e: 'é empate', p: 'as pretas ganham' }
/** Do tema para a posição conhecida: a linha é da tabela e pode ser percorrida nos dois sentidos. */
function Path({ x }: { x: Link }) {
  const to = themeOf(x.para)!
  return (
    <details className="card flat">
      <summary>Como isso vira “{to.name}”</summary>
      <div className="mt" style={{ maxWidth: 420 }}>
        <Demo fen={x.f} orientation={DEFENDS.includes(x.de) ? turnOf(x.f) : 'w'} moves={x.l.map((u, i) => [u, i === x.l.length - 1 ? `Chegou à posição conhecida, com o mesmo resultado: ${OUT[x.r]}.` : ''] as const)} intro={`${turnOf(x.f) === 'w' ? 'Brancas' : 'Pretas'} jogam e ${OUT[x.r]}. Tente prever a posição final antes de avançar.`} />
        <p className="small" style={{ marginBottom: 0 }}><a href={href(x.para)}>Abrir {to.name}</a></p>
      </div>
    </details>
  )
}
const Mark = ({ on }: { on: boolean }) => <><Icon n={on ? 'check' : 'alvo'} size={14} /><span className="sr-only">{on ? 'Feito. ' : 'Falta. '}</span></>
function Idea({ id }: { id: string }) {
  const t = themeOf(id)!
  const f = useStore((s) => s.finals[id]) ?? blank()
  const g = stageOf(f)
  const due = f.srs && new Date(f.srs.due)
  const row = (m: string, name: string, what: string, state: string, main = false) => (
    <div className="row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'nowrap', alignItems: 'center' }}>
      <span><b>{name}</b><br /><span className="small muted">{what}{state && ` · ${state}`}</span></span>
      <a className={'btn' + (main ? ' pri' : '')} href={href(id, m)} aria-label={`${name}: ${t.name}`}>Abrir</a>
    </div>
  )
  const pairs = true
  const run = runsOf(f)
  const wait = due && due.getTime() > Date.now()
  return (
    <div className="study">
      <div className="board-col">
        <Demo key={id} fen={t.ex.fen} orientation={DEFENDS.includes(id) ? turnOf(t.ex.fen) : 'w'} shapes={shapesOf(t.ex.marks)} moves={t.demo ?? []} intro={`${turnOf(t.ex.fen) === 'w' ? 'Brancas' : 'Pretas'} jogam. ${t.ex.text}`} legend />
      </div>
      <div className="panel">
        <div className="card flat">
          <h3>O que guardar</h3>
          <ol style={{ paddingLeft: 18, margin: 0 }}>{t.rules.map((r) => <li key={r} style={{ margin: '8px 0' }}>{r}</li>)}</ol>
        </div>
        <div className="card flat col" style={{ gap: 14 }}>
          {row('treino', '1. Treino', `${TRAIN_N} posições parecidas, com resultados diferentes`, f.total ? `${f.ok} de ${f.total} certas até aqui` : '', g === 'novo')}
          {pairs && row('detalhe', '2. O que mudou?', 'Posições quase iguais: o resultado muda ou não?', '')}
          {row('jogar', `${pairs ? 3 : 2}. Jogar até o fim`, 'Contra a melhor defesa', run.n ? `${run.ok} de ${run.n} sem ajuda` : '', g !== 'novo' && !f.played && !f.passed)}
          {row('prova', `${pairs ? 4 : 3}. Prova`, `${EXAM_N} posições fora do treino, ${EXAM_NEED} para passar`, f.best ? `melhor: ${f.best} de ${EXAM_N}` : '', g === 'treinando' && !!f.played)}
          {f.passed && row('revisao', `${pairs ? 5 : 4}. Revisão`, `${REVIEW_N} posições, ${REVIEW_NEED} para manter`, wait ? `marcada para ${due.toLocaleDateString('pt-BR')}` : 'para hoje', !wait)}
        </div>
        <div className="card flat">
          <h3>Concluir e dominar</h3>
          <ul className="plain small">
            <li><Mark on={!!f.passed} />Concluir: {EXAM_NEED} de {EXAM_N} na prova.</li>
            <li><Mark on={f.best >= EXAM_MASTER} />Dominar: {EXAM_MASTER} de {EXAM_N} na prova{f.best > 0 && ` (melhor: ${f.best})`}.</li>
            <li><Mark on={run.n >= RUNS && run.ok >= RUNS_NEED} />E jogar {RUNS} posições diferentes até o fim, {RUNS_NEED} delas sem ajuda ({run.ok} de {run.n} até aqui).</li>
            <li><Mark on={masters(f) && !!f.srs?.kept && !f.reopen} />Lembrar depois: {REVIEW_NEED} de {REVIEW_N} na revisão.</li>
          </ul>
          {f.reopen && <p className="small" style={{ marginBottom: 0 }}>Na última revisão este tema falhou. Só ele voltou a ser estudado; o resto continua valendo.</p>}
          <p className="tiny muted" style={{ marginBottom: 0 }}>Estes números são uma escolha nossa e podem ser ajustados com o uso.</p>
        </div>
        {linksOf(id).map((x) => <Path key={x.para} x={x} />)}
        {id === 'philidor' && <p className="small" style={{ margin: 0 }}>Não confunda com a Defesa Philidor, que é uma abertura (1.e4 e5 2.Cf3 d6). Aqui é a posição de defesa no final de torres.</p>}
        {t.motor && <p className="small" style={{ margin: 0 }}><b>De onde vem o resultado:</b> nenhuma tabela pública cobre posições com tantas peças. Aqui ele é a avaliação do Stockfish em profundidade, e só entraram posições em que todos os lances têm avaliação clara. Por isso o tema fica fora da prova da etapa.</p>}
        {t.optional && !t.motor && <p className="small" style={{ margin: 0 }}>Este mate é raro e leva horas para dominar. Deixe para quando tiver curiosidade.</p>}
        <p className="tiny muted" style={{ margin: 0 }}>Etapa “{stepOf(id).name}”. {t.motor ? 'Exercícios avaliados pelo motor.' : 'O resultado dos exercícios vem de tabelas de finais, não de opinião.'} <a href="#/treinador/finais">Ver os finais das suas partidas</a></p>
      </div>
    </div>
  )
}

function Work({ id, d, mode }: { id: string; d: Drills; mode: 'treino' | 'prova' | 'revisao' }) {
  const exam = mode !== 'treino'
  const n = { treino: TRAIN_N, prova: EXAM_N, revisao: REVIEW_N }[mode]
  const make = () => pick(d, id, exam, n, getState().finals[id]?.seen ?? [])
  const [items, setItems] = useState<Item[]>(make)
  const [res, setRes] = useState<{ ok: number; was: boolean; marks: Mark[] } | null>(null)
  const [stop, setStop] = useState(false)
  const [redo, setRedo] = useState<Item[] | null>(null)
  const [marks, setMarks] = useState<Mark[] | null>(null)
  if (stop) return <><Coach text="Rodada interrompida. Nada foi registrado." /><NextSteps steps={[{ href: href(id), label: 'Voltar ao tema' }]} /></>
  if (res && redo) return <Round key="redo" review items={redo} title="Revisão do que precisou de ajuda" onStop={() => setRedo(null)} onEnd={(r) => { setMarks(r); setRedo(null) }} />
  if (!res) return <Round items={items} place={{ title: `${{ treino: 'Treino', prova: 'Prova', revisao: 'Revisão' }[mode]} de final: ${themeOf(id)!.name}`, href: href(id, mode), note: 'A rodada recomeça, com posições sorteadas de novo.' }} title={{ treino: 'Treino', prova: `Prova, ${EXAM_NEED} para passar`, revisao: `Revisão, ${REVIEW_NEED} para manter` }[mode]} onStop={() => setStop(true)} onEnd={(r) => {
    const ok = r.filter((x) => x.ok).length
    const was = !!getState().finals[id]?.passed
    setState((s) => {
      let x = record(s.finals[id], r)
      if (exam) x = closeExam(x, ok, mode === 'revisao')
      s.finals[id] = x
      if (exam && ok >= (mode === 'prova' ? EXAM_NEED : REVIEW_NEED)) s.finalsCourse = clearMiss(s.finalsCourse, id)
    })
    if (mode !== 'revisao') spend('finals')
    gainXp(mode === 'prova' && ok >= EXAM_NEED && !was ? 50 : ok * 3, 'endgame')
    setMarks(null)
    setRes({ ok, was, marks: r })
  }} />
  const need = mode === 'prova' ? EXAM_NEED : mode === 'revisao' ? REVIEW_NEED : 0
  const pass = res.ok >= need
  const due = getState().finals[id]?.srs?.due
  const again = () => { setItems(make()); setRes(null) }
  const nx = nextFinal(getState().finals, getState().finalsCourse, levelGuess(getState()))
  const on = nx.kind === 'pausa' ? { href: '#/finais', label: 'Etapa fechada: ver o que fazer agora' } : nx.kind === 'sondar' || nx.kind === 'fechar' ? { href: `#/finais/etapa/${nx.step.id}`, label: `Prova da etapa: ${nx.step.name}` } : { href: href(nx.theme.id, nx.kind === 'revisao' ? 'revisao' : ''), label: `${nx.kind === 'revisao' ? 'Revisar' : 'Próximo tema'}: ${nx.theme.name}` }
  const text = mode === 'treino' ? `${res.ok} de ${items.length}. ${res.ok >= items.length - 1 ? 'Já dá para jogar uma posição inteira.' : 'Releia as regras do tema e faça outra rodada: as posições mudam.'}`
    : pass ? `${res.ok} de ${items.length}. ${mode === 'prova' ? (res.ok >= EXAM_MASTER ? 'Prova concluída com folga.' : `Prova concluída. Para dominar o tema são ${EXAM_MASTER}.`) : 'Você ainda lembra.'}${due ? ` Próxima revisão em ${new Date(due).toLocaleDateString('pt-BR')}.` : ''}`
      : `${res.ok} de ${items.length}. São ${need} para passar. ${mode === 'prova' ? 'Treine mais uma rodada antes de tentar de novo.' : 'Só este tema volta a ser estudado.'}`
  return (
    <div className="col">
      <Coach text={text} tone={pass ? 'certo' : 'atencao'} />
      <SessionEnd list={(marks ?? res.marks).map((x) => x.o)} review={!!marks} onReview={() => setRedo((marks ?? res.marks).filter((x) => helped(x.o)).map((x) => items.find((y) => y.theme === x.theme && y.i === x.i)!))} steps={[
        mode === 'treino' && res.ok >= items.length - 1 && { href: href(id, 'jogar'), label: 'Jogar até o fim' },
        exam && !pass && { href: href(id, 'treino'), label: 'Treinar o tema' },
        exam && pass && on,
        (mode === 'revisao' || left('finals') > 0) && { onClick: again, label: 'Outra rodada', icon: 'retry' },
        { href: href(id), label: 'Voltar ao tema' },
      ]} />
    </div>
  )
}

function Play({ id, d }: { id: string; d: Drills }) {
  const t = themeOf(id)!
  const [list] = useState(() => playList(d, t, getState().finals[id]))
  const [i, setI] = useState(0)
  const [done, setDone] = useState<Record<number, boolean>>({})
  return (
    <div className="col">
      <div className="row" role="group" aria-label="Posições">{list.map((_, n) => <button key={n} className={'btn sm' + (n === i ? ' gold' : '')} aria-pressed={n === i} onClick={() => setI(n)}>{done[n] && <Icon n="check" size={14} />}Posição {n + 1}</button>)}</div>
      <TablePlay key={i} place={{ title: `Jogar até o fim: ${t.name}`, href: href(id, 'jogar') }} fen={list[i].fen} known={list[i].v} mate={t.kind === 'Mates'} onFirst={(ok) => setState((s) => { s.finals[id] = addRun(s.finals[id], list[i].fen, ok) })} onDone={(clean) => {
        setDone((x) => ({ ...x, [i]: true }))
        if (clean) setState((s) => { s.finals[id] = { ...(s.finals[id] ?? blank()), played: Date.now() } })
        gainXp(clean ? 20 : 5, 'endgame')
      }} />
      {done[i] && <NextSteps steps={[i + 1 < list.length && { onClick: () => setI(i + 1), label: 'Próxima posição' }, { href: href(id, 'prova'), label: 'Fazer a prova' }, { href: href(id), label: 'Voltar ao tema' }]} />}
    </div>
  )
}

export function Mixed() {
  const { d, err } = useDrills()
  return (
    <div>
      <div className="page-head"><div><a className="small" href="#/finais">← Finais</a><h1>Rodada misturada</h1><p>{MIX_N} posições de temas diferentes, sem dizer qual. É assim que o final aparece na partida.</p></div></div>
      {d ? <Gate m="finals"><MixedRound d={d} /></Gate> : <Loading err={err} />}
    </div>
  )
}
function MixedRound({ d }: { d: Drills }) {
  const make = () => {
    const s = getState()
    const known = Object.keys(s.finals).filter((k) => themeOf(k) && stageOf(s.finals[k]) !== 'novo')
    // com poucos temas começados, entram os da etapa sugerida
    const ids = known.length >= 3 ? known : [...new Set([...known, ...required(stepFor(levelGuess(s))).map((t) => t.id)])]
    return pickMixed(d, ids, MIX_N, s.finals)
  }
  const [items, setItems] = useState(make)
  const [res, setRes] = useState<Mark[] | null>(null)
  const [stop, setStop] = useState(false)
  const [redo, setRedo] = useState<Item[] | null>(null)
  const [marks, setMarks] = useState<Mark[] | null>(null)
  if (stop) return <><Coach text="Rodada interrompida. Nada foi registrado." /><NextSteps steps={[{ href: '#/finais', label: 'Voltar aos finais' }]} /></>
  if (res && redo) return <Round key="redo" review items={redo} title="Revisão do que precisou de ajuda" onStop={() => setRedo(null)} onEnd={(r) => { setMarks(r); setRedo(null) }} />
  if (!res) return <Round items={items} place={{ title: 'Rodada misturada de finais', href: '#/finais/misturado', note: 'A rodada recomeça, com posições sorteadas de novo.' }} title="Rodada misturada" hide onStop={() => setStop(true)} onEnd={(r) => {
    setState((s) => { for (const x of r) s.finals[x.theme] = record(s.finals[x.theme], [x]) })
    spend('finals')
    gainXp(r.filter((x) => x.ok).length * 3, 'endgame')
    setMarks(null)
    setRes([...r])
  }} />
  const miss = [...new Set(res.filter((x) => !x.ok).map((x) => x.theme))]
  return (
    <div className="col">
      <Coach text={`${res.filter((x) => x.ok).length} de ${res.length}.${miss.length ? ` Para rever: ${miss.map((m) => themeOf(m)!.name).join(', ')}.` : ' Nenhum tema para rever.'}`} tone={miss.length ? 'atencao' : 'certo'} />
      <SessionEnd list={(marks ?? res).map((x) => x.o)} review={!!marks} onReview={() => setRedo((marks ?? res).filter((x) => helped(x.o)).map((x) => items.find((y) => y.theme === x.theme && y.i === x.i)!))} steps={[!!miss[0] && { href: href(miss[0]), label: `Rever: ${themeOf(miss[0])!.name}` }, left('finals') > 0 && { onClick: () => { setItems(make()); setRes(null) }, label: 'Outra rodada', icon: 'retry' }, { href: '#/finais', label: 'Voltar aos finais' }]} />
    </div>
  )
}
