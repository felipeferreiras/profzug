/** Curso de finais: etapas, página do tema, treino, jogo, prova, revisão e rodada misturada. */
import { useEffect, useState } from 'react'
import Board from '../../components/Board'
import Coach from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import TablePlay from '../../components/TablePlay'
import { Icon } from '../../components/Icon'
import Round from './Round'
import { STEPS } from '../../data/finais-temas'
import { EXAM_N, EXAM_NEED, REVIEW_N, REVIEW_NEED, STAGE, TRAIN_N, blank, closeExam, dueFinals, levelGuess, loadDrills, nextTheme, pick, pickMixed, playList, record, shapesOf, stageOf, stepFor, stepOf, themeOf, type Drills, type Item } from '../../lib/finais'
import { turnOf } from '../../lib/chessutil'
import { gainXp, getState, setState, useStore } from '../../lib/store'

const MIX_N = 8
const href = (id: string, m = '') => `#/finais/tema/${id}${m && '/' + m}`

export function Course() {
  const s = useStore((x) => x)
  const f = s.finals
  const rating = levelGuess(s)
  const here = stepFor(rating)
  const next = nextTheme(f, rating)
  const due = dueFinals(f)
  const passed = Object.values(f).filter((x) => x.passed).length
  const all = STEPS.reduce((n, x) => n + x.themes.length, 0)
  return (
    <div className="col" style={{ gap: 22 }}>
      <div className="card col">
        {next ? (
          <>
            <span className="meta">{next.review ? 'Revisão de hoje' : passed ? 'Próximo tema' : 'Comece por aqui'}</span>
            <h2 style={{ margin: 0 }}>{next.theme.name}</h2>
            <p className="small" style={{ margin: 0 }}>{next.theme.can}</p>
            <div className="row">
              <a className="btn pri" href={href(next.theme.id, next.review ? 'revisao' : '')}>{next.review ? 'Revisar agora' : 'Estudar o tema'}</a>
              {!next.review && <a className="btn" href={href(next.theme.id, 'prova')}>Já sei: ir para a prova</a>}
              <a className="btn ghost" href="#/finais/misturado">Rodada misturada</a>
            </div>
          </>
        ) : <Coach text="Você passou em todos os temas. As revisões aparecem aqui quando vencerem." tone="certo" />}
        <p className="tiny muted" style={{ margin: 0 }}>
          {passed} de {all} temas com prova feita{due.length > 1 && ` · ${due.length} revisões para hoje`}. {rating ? `Etapa sugerida pelo seu rating aproximado (${Math.round(rating)}): ${here.name}.` : 'Sem rating conhecido, a sugestão começa do início. Escolha outra etapa se já souber o básico.'}
        </p>
      </div>
      {STEPS.map((st, n) => (
        <section key={st.id}>
          <h2 style={{ marginBottom: 2 }}>{n + 1}. {st.name}{st === here && rating > 0 && <> <span className="tag">sugerida</span></>}</h2>
          <p className="small muted" style={{ marginTop: 0 }}>{st.max > 3000 ? `Rating ${st.min} ou mais` : st.min ? `Rating ${st.min} a ${st.max}` : `Rating até ${st.max}`}, em média. {st.why}</p>
          <div className="grid g3">
            {st.themes.map((t) => {
              const g = stageOf(f[t.id])
              return (
                <a key={t.id} className={'card click' + (f[t.id]?.passed ? ' hl' : '')} href={href(t.id)}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="meta">{t.kind}</span>
                    {g !== 'novo' && <span className={'tag' + (f[t.id]?.passed ? ' ok' : '')}>{f[t.id]?.passed && <Icon n="check" size={14} />}{STAGE[g]}</span>}
                  </div>
                  <h3 style={{ margin: '10px 0 4px' }}>{t.name}</h3>
                  <p className="small muted" style={{ margin: 0 }}>{t.can}</p>
                </a>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

function useDrills() {
  const [d, setD] = useState<Drills | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    let on = true
    loadDrills().then((x) => on && setD(x), () => on && setErr(true))
    return () => { on = false }
  }, [])
  return { d, err }
}
const Loading = ({ err }: { err: boolean }) => (err ? <div className="notice err">Os exercícios não carregaram. Confira a conexão e recarregue a página.</div> : <p className="muted">Carregando exercícios…</p>)

export function ThemePage({ id, mode }: { id: string; mode?: string }) {
  const t = themeOf(id)!
  const { d, err } = useDrills()
  const f = useStore((s) => s.finals[id])
  const title = { treino: 'Treino', jogar: 'Jogar até o fim', prova: 'Prova', revisao: 'Revisão' }[mode ?? '']
  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href={title ? href(id) : '#/finais'}>← {title ? t.name : 'Finais'}</a>
          <h1>{title ? `${title} · ${t.name}` : t.name}</h1>
          <p>{t.can}</p>
        </div>
      </div>
      {!title ? <Idea id={id} /> : !d ? <Loading err={err} /> : mode === 'jogar' ? <Play id={id} d={d} /> : mode === 'revisao' && !f?.passed ? <Coach text={<>A revisão abre depois da prova. <a href={href(id, 'prova')}>Fazer a prova</a></>} /> : <Work key={mode} id={id} d={d} mode={mode as 'treino' | 'prova' | 'revisao'} />}
    </div>
  )
}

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
  const wait = due && due.getTime() > Date.now()
  return (
    <div className="study">
      <div className="board-col">
        <Board fen={t.ex.fen} orientation={id === 'philidor' || id === 'bispos-opostos' || id === 'bispos-iguais' || id === 'torre-peca' || id === 'bispo-errado' ? turnOf(t.ex.fen) : 'w'} movable="none" autoShapes={shapesOf(t.ex.marks)} />
        <p className="small">{turnOf(t.ex.fen) === 'w' ? 'Brancas' : 'Pretas'} jogam. {t.ex.text}</p>
      </div>
      <div className="panel">
        <div className="card flat">
          <h3>O que guardar</h3>
          <ol style={{ paddingLeft: 18, margin: 0 }}>{t.rules.map((r) => <li key={r} style={{ margin: '8px 0' }}>{r}</li>)}</ol>
        </div>
        <div className="card flat col" style={{ gap: 14 }}>
          {row('treino', '1. Treino', `${TRAIN_N} posições parecidas, com resultados diferentes`, f.total ? `${f.ok} de ${f.total} certas até aqui` : '', g === 'novo')}
          {row('jogar', '2. Jogar até o fim', 'Contra a melhor defesa', f.played ? 'feito sem deslizes' : '', g !== 'novo' && !f.played && !f.passed)}
          {row('prova', '3. Prova', `${EXAM_N} posições fora do treino, ${EXAM_NEED} para passar`, f.best ? `melhor: ${f.best} de ${EXAM_N}` : '', g === 'treinando' && !!f.played)}
          {f.passed && row('revisao', '4. Revisão', `${REVIEW_N} posições, ${REVIEW_NEED} para manter`, wait ? `marcada para ${due.toLocaleDateString('pt-BR')}` : 'para hoje', !wait)}
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>Etapa “{stepOf(id).name}”. O resultado dos exercícios vem de tabelas de finais, não de opinião. <a href="#/treinador/finais">Ver os finais das suas partidas</a></p>
      </div>
    </div>
  )
}

function Work({ id, d, mode }: { id: string; d: Drills; mode: 'treino' | 'prova' | 'revisao' }) {
  const exam = mode !== 'treino'
  const n = { treino: TRAIN_N, prova: EXAM_N, revisao: REVIEW_N }[mode]
  const make = () => pick(d, id, exam, n, getState().finals[id]?.seen ?? [])
  const [items, setItems] = useState<Item[]>(make)
  const [res, setRes] = useState<{ ok: number; was: boolean } | null>(null)
  const [stop, setStop] = useState(false)
  if (stop) return <><Coach text="Rodada interrompida. Nada foi registrado." /><NextSteps steps={[{ href: href(id), label: 'Voltar ao tema' }]} /></>
  if (!res) return <Round items={items} title={{ treino: 'Treino', prova: `Prova, ${EXAM_NEED} para passar`, revisao: `Revisão, ${REVIEW_NEED} para manter` }[mode]} onStop={() => setStop(true)} onEnd={(r) => {
    const ok = r.filter((x) => x.ok).length
    const was = !!getState().finals[id]?.passed
    setState((s) => {
      let x = record(s.finals[id], r)
      if (exam) x = closeExam(x, ok, mode === 'revisao')
      s.finals[id] = x
    })
    gainXp(mode === 'prova' && ok >= EXAM_NEED && !was ? 50 : ok * 3, 'endgame')
    setRes({ ok, was })
  }} />
  const need = mode === 'prova' ? EXAM_NEED : mode === 'revisao' ? REVIEW_NEED : 0
  const pass = res.ok >= need
  const due = getState().finals[id]?.srs?.due
  const again = () => { setItems(make()); setRes(null) }
  const nx = nextTheme(getState().finals, levelGuess(getState()))
  const text = mode === 'treino' ? `${res.ok} de ${items.length}. ${res.ok >= items.length - 1 ? 'Já dá para jogar uma posição inteira.' : 'Releia as regras do tema e faça outra rodada: as posições mudam.'}`
    : pass ? `${res.ok} de ${items.length}. ${mode === 'prova' ? 'Passou.' : 'Você ainda lembra.'}${due ? ` Próxima revisão em ${new Date(due).toLocaleDateString('pt-BR')}.` : ''}`
      : `${res.ok} de ${items.length}. São ${need} para passar. ${mode === 'prova' ? 'Treine mais uma rodada antes de tentar de novo.' : 'O tema volta para a fila de hoje.'}`
  return (
    <div className="col">
      <Coach text={text} tone={pass ? 'certo' : 'atencao'} />
      <NextSteps steps={[
        mode === 'treino' && res.ok >= items.length - 1 && { href: href(id, 'jogar'), label: 'Jogar até o fim' },
        exam && !pass && { href: href(id, 'treino'), label: 'Treinar o tema' },
        exam && pass && nx && { href: href(nx.theme.id, nx.review ? 'revisao' : ''), label: `${nx.review ? 'Revisar' : 'Próximo tema'}: ${nx.theme.name}` },
        { onClick: again, label: 'Outra rodada', icon: 'retry' },
        { href: href(id), label: 'Voltar ao tema' },
      ]} />
    </div>
  )
}

function Play({ id, d }: { id: string; d: Drills }) {
  const t = themeOf(id)!
  const [list] = useState(() => playList(d, t))
  const [i, setI] = useState(0)
  const [done, setDone] = useState<Record<number, boolean>>({})
  return (
    <div className="col">
      <div className="row" role="group" aria-label="Posições">{list.map((_, n) => <button key={n} className={'btn sm' + (n === i ? ' gold' : '')} aria-pressed={n === i} onClick={() => setI(n)}>{done[n] && <Icon n="check" size={14} />}Posição {n + 1}</button>)}</div>
      <TablePlay key={i} fen={list[i].fen} known={list[i].v} mate={t.kind === 'Mates'} onDone={(clean) => {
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
      {d ? <MixedRound d={d} /> : <Loading err={err} />}
    </div>
  )
}
function MixedRound({ d }: { d: Drills }) {
  const make = () => {
    const s = getState()
    const known = Object.keys(s.finals).filter((k) => themeOf(k) && stageOf(s.finals[k]) !== 'novo')
    // com poucos temas começados, entram os da etapa sugerida
    const ids = known.length >= 3 ? known : [...new Set([...known, ...stepFor(levelGuess(s)).themes.map((t) => t.id)])]
    return pickMixed(d, ids, MIX_N, s.finals)
  }
  const [items, setItems] = useState(make)
  const [res, setRes] = useState<{ theme: string; ok: boolean }[] | null>(null)
  const [stop, setStop] = useState(false)
  if (stop) return <><Coach text="Rodada interrompida. Nada foi registrado." /><NextSteps steps={[{ href: '#/finais', label: 'Voltar aos finais' }]} /></>
  if (!res) return <Round items={items} title="Rodada misturada" hide onStop={() => setStop(true)} onEnd={(r) => {
    setState((s) => { for (const x of r) s.finals[x.theme] = record(s.finals[x.theme], [x]) })
    gainXp(r.filter((x) => x.ok).length * 3, 'endgame')
    setRes([...r])
  }} />
  const miss = [...new Set(res.filter((x) => !x.ok).map((x) => x.theme))]
  return (
    <div className="col">
      <Coach text={`${res.filter((x) => x.ok).length} de ${res.length}.${miss.length ? ` Para rever: ${miss.map((m) => themeOf(m)!.name).join(', ')}.` : ' Nenhum tema para rever.'}`} tone={miss.length ? 'atencao' : 'certo'} />
      <NextSteps steps={[!!miss[0] && { href: href(miss[0]), label: `Rever: ${themeOf(miss[0])!.name}` }, { onClick: () => { setItems(make()); setRes(null) }, label: 'Outra rodada', icon: 'retry' }, { href: '#/finais', label: 'Voltar aos finais' }]} />
    </div>
  )
}
