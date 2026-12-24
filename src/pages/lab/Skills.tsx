/** Competências: prova de entrada, nível por assunto e prova para subir. */
import { useRef, useState } from 'react'
import Coach from '../../components/Coach'
import PuzzleRound from '../../components/PuzzleRound'
import { useBank, type BankPuzzle } from '../../lib/bank'
import { SKILLS, EXAM_EACH, UP_N, UP_NEED, LEVEL_TOP, bandName, bandOf, draw, placed } from '../../lib/skills'
import { getState, setState, useStore } from '../../lib/store'
import { shuffle } from './util'

type Run = { kind: 'prova' } | { kind: 'subir'; id: string }
export default function Skills() {
  const bank = useBank()
  const skills = useStore((s) => s.skills)
  const [run, setRun] = useState<Run | null>(null)
  const [msg, setMsg] = useState('')
  if (!bank) return <p className="muted">Carregando posições…</p>
  const end = (m: string) => { setMsg(m); setRun(null) }
  if (run?.kind === 'prova') return <Exam bank={bank} onEnd={end} />
  if (run?.kind === 'subir') return <Up key={run.id} id={run.id} bank={bank} onEnd={end} />
  const any = SKILLS.some((k) => skills[k.id])
  const weak = SKILLS.filter((k) => skills[k.id]).sort((a, b) => skills[a.id].level - skills[b.id].level)[0]
  return (
    <div className="col" style={{ gap: 18 }}>
      <Coach text={msg || (any ? `Comece por “${weak.name}”: é onde o seu nível está mais baixo.` : `São ${SKILLS.length * EXAM_EACH} posições, ${EXAM_EACH} de cada assunto. Ficam mais difíceis quando você acerta e mais fáceis quando erra.`)} />
      <div><button className={'btn' + (any ? '' : ' pri')} onClick={() => { setMsg(''); setRun({ kind: 'prova' }) }}>{any ? 'Refazer a prova de entrada' : 'Fazer a prova de entrada'}</button></div>
      <div className="grid g3">
        {SKILLS.map((k) => {
          const v = skills[k.id]
          return (
            <div key={k.id} className="card col">
              <h3 style={{ margin: 0 }}>{k.name}</h3>
              <p className="small muted" style={{ margin: 0 }}>{k.what}</p>
              <p className="small" style={{ margin: 0 }}>{v ? <>Nível <b>{v.level}</b> de {LEVEL_TOP} · posições de rating {bandName(v.level)}</> : 'Ainda sem nível'}</p>
              <div className="row" style={{ marginTop: 'auto' }}>
                {v && <button className="btn sm pri" onClick={() => { setMsg(''); setRun({ kind: 'subir', id: k.id }) }}>{v.level < LEVEL_TOP ? `Prova do nível ${v.level + 1}` : 'Manter o nível'}</button>}
                <a className="small" href={k.href}>Treinar antes</a>
              </div>
            </div>
          )
        })}
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>Com {EXAM_EACH} posições por assunto, a prova de entrada só dá um ponto de partida. A prova de nível, com {UP_NEED} de {UP_N}, vale mais. O rating é o das posições, não o seu.</p>
    </div>
  )
}

function Exam({ bank, onEnd }: { bank: BankPuzzle[]; onEnd: (m: string) => void }) {
  // assuntos embaralhados: saber o assunto já seria uma dica
  const [order] = useState(() => shuffle(SKILLS.flatMap((k) => Array<string>(EXAM_EACH).fill(k.id))))
  const [i, setI] = useState(0)
  const log = useRef<{ id: string; band: number; ok: boolean }[]>([])
  const used = useRef(new Set<string>())
  const make = (n: number) => {
    const k = SKILLS.find((x) => x.id === order[n])!
    const last = log.current.filter((x) => x.id === k.id).pop()
    const want = last ? Math.min(LEVEL_TOP, Math.max(1, last.band + (last.ok ? 1 : -1))) : Math.min(4, Math.max(2, bandOf(getState().puzzle.rating)))
    const p = draw(bank, k, want, 1, getState().puzzle.seen, used.current)[0]
    used.current.add(p.id)
    return { p, band: want, id: k.id }
  }
  const [cur, setCur] = useState(() => make(0))
  const next = () => {
    if (i + 1 < order.length) {
      setCur(make(i + 1))
      return setI(i + 1)
    }
    setState((s) => {
      for (const k of SKILLS) s.skills[k.id] = { level: placed(log.current.filter((x) => x.id === k.id)), at: Date.now() }
    })
    onEnd(`Prova concluída: ${log.current.filter((x) => x.ok).length} de ${order.length} certas. Abaixo está o ponto de partida de cada assunto.`)
  }
  return <Frame onStop={() => onEnd('Prova interrompida. Nada mudou nos seus níveis.')}><PuzzleRound p={cur.p} head={`Prova de entrada · ${i + 1} de ${order.length}`} onResult={(ok) => log.current.push({ id: cur.id, band: cur.band, ok })} onNext={next} /></Frame>
}
function Up({ id, bank, onEnd }: { id: string; bank: BankPuzzle[]; onEnd: (m: string) => void }) {
  const k = SKILLS.find((x) => x.id === id)!
  const [target] = useState(() => Math.min(LEVEL_TOP, (getState().skills[id]?.level ?? 0) + 1))
  const [list] = useState(() => draw(bank, k, target, UP_N, getState().puzzle.seen, new Set()))
  const [i, setI] = useState(0)
  const ok = useRef(0)
  const next = () => {
    if (i + 1 < list.length) return setI(i + 1)
    const pass = ok.current >= UP_NEED
    if (pass) setState((s) => { s.skills[id] = { level: target, at: Date.now() } })
    onEnd(pass ? `${k.name}: ${ok.current} de ${list.length}. Nível ${target} confirmado.` : `${k.name}: ${ok.current} de ${list.length}. São ${UP_NEED} para passar. Treine o assunto e tente de novo.`)
  }
  return <Frame onStop={() => onEnd('Prova interrompida.')}><PuzzleRound p={list[i]} head={`${k.name}, nível ${target} · ${i + 1} de ${list.length} · ${UP_NEED} para passar`} onResult={(r) => { if (r) ok.current++ }} onNext={next} /></Frame>
}
function Frame({ children, onStop }: { children: React.ReactNode; onStop: () => void }) {
  return <div className="col">{children}<div><button className="btn sm ghost" onClick={onStop}>Parar</button></div></div>
}
