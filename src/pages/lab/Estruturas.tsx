/** Estruturas de peões: dar o nome e escolher o plano que ela pede, dos dois lados. */
import { useEffect, useMemo, useState } from 'react'
import Board from '../../components/Board'
import Coach from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { PLAN_Q, squares } from '../../data/estruturas'
import { loadBank } from '../../lib/bank'
import { turnOf } from '../../lib/chessutil'
import { FORMATIONS, structureQuiz, type StructureQ } from '../../lib/formations'
import { sfx } from '../../lib/sound'
import { loadPositions, logLab, shuffle, fresh } from './util'

const ROUND = 8
export default function Estruturas() {
  const [pool, setPool] = useState<StructureQ[] | null>(null)
  const [err, setErr] = useState(false)
  const [round, setRound] = useState(0)
  const [i, setI] = useState(0)
  const [res, setRes] = useState<[boolean, boolean][]>([])
  useEffect(() => {
    Promise.all([loadPositions(), loadBank()]).then(([a, b]) => setPool(structureQuiz([...a, ...b].map((x) => x.fen))), () => setErr(true))
  }, [])
  // uma de cada estrutura e lado antes de repetir
  const list = useMemo(() => {
    if (!pool) return []
    const by = new Map<string, StructureQ[]>()
    for (const q of pool) by.set(q.id + q.side, [...(by.get(q.id + q.side) ?? []), q])
    return shuffle([...by.values()]).slice(0, ROUND).map((l) => fresh(l, 1)[0])
  }, [pool, round])
  if (err) return <div className="notice err">Não consegui carregar as posições. Recarregue a página.</div>
  if (!pool) return <p className="muted">Carregando posições…</p>
  const again = () => { setI(0); setRes([]); setRound(round + 1) }
  if (i >= list.length) {
    const name = res.filter((r) => r[0]).length, plan = res.filter((r) => r[1]).length
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone="neutro" text={`Você reconheceu ${name} de ${res.length} estruturas e escolheu o plano certo em ${plan}. ${plan < name ? 'Reconhecer já ajuda; o próximo passo é ligar cada estrutura ao plano.' : name < plan ? 'Os planos você sente. Guardar os nomes ajuda a procurar partidas parecidas.' : 'Agora procure essas estruturas nas suas partidas.'}`} />
        <NextSteps steps={[{ onClick: again, label: 'Outra rodada', icon: 'retry' }, { href: '#/treinador/estruturas', label: 'Nas suas partidas', icon: 'alvo' }, { href: '#/laboratorio', label: 'Outros exercícios' }]} />
      </div>
    )
  }
  return (
    <div className="col">
      <div className="small muted">Posição {i + 1} de {list.length}</div>
      <One key={list[i].fen} q={list[i]} onDone={(r) => setRes((x) => [...x, r])} onNext={() => setI(i + 1)} />
    </div>
  )
}

function One({ q, onDone, onNext }: { q: StructureQ; onDone: (r: [boolean, boolean]) => void; onNext: () => void }) {
  const me = turnOf(q.fen)
  const f = FORMATIONS.find((x) => x.id === q.id)!
  const sq = (t: string) => squares(t, (me === 'w') === (q.side === 'a'))
  const plan = PLAN_Q[q.id + ':' + q.side]
  const names = useMemo(() => shuffle([f, ...shuffle(FORMATIONS.filter((x) => x.id !== f.id)).slice(0, 3)]), [f])
  const plans = useMemo(() => shuffle([[plan.ok, ''], ...plan.no]), [plan])
  const [name, setName] = useState<string | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const marks = Object.fromEntries(q.pawns.map((s) => [s, 'rgba(228,176,74,.55)']))
  const short = (l: string) => l.replace(/ \(.*/, '')
  const bad = plans.find((p) => p[0] === pick && p[1])
  const answer = (p: string) => {
    setPick(p)
    const ok = p === plan.ok
    sfx(ok ? 'ok' : 'fail')
    logLab('estruturas', ok && name === f.id)
    onDone([name === f.id, ok])
  }
  const text = !name ? 'Olhe só para os peões. Que estrutura é esta?'
    : !pick ? `${name === f.id ? 'Certo' : 'Não'}: é a ${short(f.label)}. Você joga de ${me === 'w' ? 'brancas' : 'pretas'}. Qual plano combina com os seus peões?`
      : `${bad ? `Não. ${sq(bad[1])} O plano aqui: ${sq(plan.ok).toLowerCase()}.` : `Isso: ${sq(plan.ok).toLowerCase()}.`}`
  return (
    <div className="study">
      <div className="board-col"><Board fen={q.fen} orientation={me} movable="none" highlights={name ? marks : undefined} /></div>
      <div className="panel">
        <Coach text={text} tone={!pick ? 'pensar' : bad ? 'atencao' : 'certo'} />
        {!name && <div className="col" role="group" aria-label="Que estrutura é esta?" style={{ gap: 8 }}>{names.map((x) => <button key={x.id} className="btn" onClick={() => setName(x.id)}>{short(x.label)}</button>)}</div>}
        {name && !pick && <div className="col" role="group" aria-label="Qual é o plano?" style={{ gap: 8 }}>{plans.map(([p]) => <button key={p} className="btn quebra" onClick={() => answer(p)}>{sq(p)}</button>)}</div>}
        {pick && <>
          <p className="small muted" style={{ margin: 0 }}>É o plano típico da estrutura. Nesta posição, a tática pode pedir outra coisa antes.</p>
          <div className="row"><button className="btn gold" onClick={onNext}>Próxima →</button><a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(q.fen)}`}>Analisar posição</a></div>
        </>}
      </div>
    </div>
  )
}
