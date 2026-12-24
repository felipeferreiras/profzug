import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { loadBank, type BankPuzzle } from '../../lib/bank'
import { makeQ, listPieces, nameOf, VISION, type VisionMode, type VisionQ } from '../../lib/vision'
import { useStore, setState, getState } from '../../lib/store'
import { sanPt, type Color } from '../../lib/chessutil'
import { sfx } from '../../lib/sound'
import { shuffle, logLab } from './util'

const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1'
const roundOf = (m: VisionMode) => (m === 'coordenadas' ? 12 : 6)
const OK = '#2f9e5b', BAD = '#d8443f', MARK = '#e0b04a'

export default function Vision({ mode }: { mode?: string }) {
  const labs = useStore((s) => s.labs)
  const cur = (mode && mode in VISION ? mode : 'xeques') as VisionMode
  const [bank, setBank] = useState<BankPuzzle[] | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => void loadBank().then(setBank, () => setErr(true)), [])
  return (
    <div className="col">
      <nav className="chips row" style={{ gap: 8 }} aria-label="Exercícios de visão">
        {(Object.keys(VISION) as VisionMode[]).map((m) => <a key={m} href={'#/laboratorio/visao/' + m} className={'theme-chip tab-link' + (m === cur ? ' on' : '')} aria-current={m === cur ? 'page' : undefined}>{VISION[m].label}</a>)}
      </nav>
      <p className="small muted" style={{ margin: 0 }}>{VISION[cur].what} Nível {labs[cur]?.level ?? 1} de 3.</p>
      {err ? <div className="notice err">Não consegui carregar as posições. Recarregue a página.</div> : !bank ? <p className="muted">Carregando posições…</p> : <Round key={cur} mode={cur} bank={bank} />}
    </div>
  )
}

function build(mode: VisionMode, bank: BankPuzzle[], level: number): VisionQ[] {
  const out: VisionQ[] = []
  for (const p of shuffle(bank)) {
    const q = makeQ(mode, p, level)
    if (q) out.push(q)
    if (out.length >= roundOf(mode)) break
  }
  return out
}

function Round({ mode, bank }: { mode: VisionMode; bank: BankPuzzle[] }) {
  const [n, setN] = useState(0)
  const list = useMemo(() => build(mode, bank, getState().labs[mode]?.level ?? 1), [mode, bank, n])
  const [i, setI] = useState(0)
  const [ok, setOk] = useState(0)
  const [note, setNote] = useState('')
  const start = useRef(Date.now())
  if (!list.length) return <p className="muted">Sem posições para este nível.</p>
  if (i >= list.length)
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone={ok >= list.length - 1 ? 'certo' : 'neutro'} text={`${ok} de ${list.length}${mode === 'coordenadas' ? ` em ${Math.round((Date.now() - start.current) / 1000)} segundos` : ''}. ${note}`} />
        <NextSteps steps={[{ onClick: () => { setN(n + 1); setI(0); setOk(0); setNote(''); start.current = Date.now() }, label: 'Outra rodada', icon: 'retry' }, { href: '#/laboratorio', label: 'Outros exercícios' }]} />
      </div>
    )
  const next = (good: boolean) => {
    const total = ok + (good ? 1 : 0)
    setOk(total)
    if (i + 1 >= list.length) {
      const lv = getState().labs[mode]?.level ?? 1
      const d = total >= list.length - 1 && lv < 3 ? 1 : total <= list.length / 3 && lv > 1 ? -1 : 0
      if (d) setState((s) => (s.labs[mode].level += d))
      setNote(d > 0 ? `Você subiu para o nível ${lv + 1}.` : d < 0 ? `A próxima rodada volta ao nível ${lv - 1}.` : '')
    }
    setI(i + 1)
  }
  return (
    <div className="col">
      <div className="small muted">{i + 1} de {list.length}</div>
      {mode === 'memoria' ? <Recall key={n + ':' + i} q={list[i]} onNext={next} /> : mode === 'cegas' ? <Blind key={n + ':' + i} q={list[i]} onNext={next} /> : mode === 'contar' ? <Count key={n + ':' + i} q={list[i]} onNext={next} /> : <Mark key={n + ':' + i} mode={mode} q={list[i]} onNext={next} />}
    </div>
  )
}
interface QP { q: VisionQ; onNext: (ok: boolean) => void }

function Mark({ q, mode, onNext }: QP & { mode: VisionMode }) {
  const [marks, setMarks] = useState<string[]>([])
  const [done, setDone] = useState(false)
  const want = q.squares!
  const one = mode === 'coordenadas'
  const right = want.length === marks.length && want.every((s) => marks.includes(s))
  const finish = (m: string[]) => {
    const good = want.length === m.length && want.every((s) => m.includes(s))
    setMarks(m)
    setDone(true)
    sfx(good ? 'ok' : 'fail')
    logLab(mode, good, one ? 1 : 5)
    // coordenada certa segue sozinha: o exercício é de velocidade
    if (one && good) setTimeout(() => onNext(true), 250)
  }
  const onSquare = (sq: string): string | void => {
    if (done) return
    if (one) return void finish([sq])
    const had = marks.includes(sq)
    setMarks(had ? marks.filter((x) => x !== sq) : [...marks, sq])
    return had ? 'desmarcada' : 'marcada'
  }
  const hl: Record<string, string> = Object.fromEntries(marks.map((s) => [s, !done ? MARK : want.includes(s) ? OK : BAD]))
  const missed = want.filter((s) => !marks.includes(s))
  const extra = marks.filter((s) => !want.includes(s))
  const msg: [string, Tone] = !done ? [q.ask, 'pensar'] : right ? ['Certo.', 'certo'] : [one ? `Essa é ${marks[0]}. ${want[0]} está em verde.` : [missed.length ? `Faltou: ${missed.join(', ')}.` : '', extra.length ? `Não era: ${extra.join(', ')}.` : ''].filter(Boolean).join(' '), 'atencao']
  return (
    <div className="study">
      <div className="board-col"><Board fen={q.fen} orientation={q.side} coords={!one} onSquare={onSquare} highlights={hl} autoShapes={done ? missed.map((s) => ({ orig: s, brush: 'G' as const })) : []} /></div>
      <div className="panel">
        <Coach text={msg[0]} tone={msg[1]} />
        <div className="row">
          {!done && !one && <button className="btn gold" disabled={!marks.length} onClick={() => finish(marks)}>Conferir {marks.length || ''}</button>}
          {done && !(one && right) && <button className="btn gold" onClick={() => onNext(right)}>Próxima →</button>}
        </div>
      </div>
    </div>
  )
}

function Count({ q, onNext }: QP) {
  const [a, setA] = useState<number | null>(null)
  const [d, setD] = useState<number | null>(null)
  const [done, setDone] = useState(false)
  const [x, y] = q.counts!
  const right = a === x && d === y
  const pick = (label: string, v: number | null, set: (n: number) => void) => (
    <div><div className="small" style={{ marginBottom: 6 }}>{label}</div><div className="row" role="group" aria-label={label} style={{ gap: 6 }}>{[0, 1, 2, 3, 4, 5].map((n) => <button key={n} className={'theme-chip' + (v === n ? ' on' : '')} aria-pressed={v === n} disabled={done} onClick={() => set(n)}>{n}</button>)}</div></div>
  )
  return (
    <div className="study">
      <div className="board-col"><Board fen={q.fen} orientation={q.side} movable="none" highlights={{ [q.focus!]: MARK }} /></div>
      <div className="panel">
        <Coach text={!done ? `${q.ask} Conte só quem alcança a casa agora.` : right ? 'Certo.' : `São ${x} atacando e ${y} defendendo.`} tone={!done ? 'pensar' : right ? 'certo' : 'atencao'} />
        {pick('Atacam', a, setA)}{pick('Defendem', d, setD)}
        <div className="row">{!done ? <button className="btn gold" disabled={a === null || d === null} onClick={() => { setDone(true); sfx(right ? 'ok' : 'fail'); logLab('contar', right) }}>Conferir</button> : <button className="btn gold" onClick={() => onNext(right)}>Próxima →</button>}</div>
      </div>
    </div>
  )
}

function Recall({ q, onNext }: QP) {
  const [left, setLeft] = useState(10)
  const [k, setK] = useState(0)
  const [hits, setHits] = useState<Record<string, boolean>>({})
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(t)
  }, [left])
  const list = q.recall!
  const show = left > 0
  const over = k >= list.length
  const good = list.every((p) => hits[p.p])
  const onSquare = (sq: string): string | void => {
    if (show || over) return
    const ok = list[k].sq === sq
    setHits({ ...hits, [list[k].p]: ok })
    setK(k + 1)
    if (k + 1 >= list.length) {
      const all = ok && list.slice(0, -1).every((p) => hits[p.p])
      sfx(all ? 'ok' : 'fail')
      logLab('memoria', all, 8)
    }
    return ok ? 'certa' : 'errada'
  }
  return (
    <div className="study">
      <div className="board-col"><Board key={show || over ? 'v' : 'e'} fen={show || over ? q.fen : EMPTY} orientation="w" movable="none" onSquare={show || over ? undefined : onSquare} highlights={over ? Object.fromEntries(list.map((p) => [p.sq, hits[p.p] ? OK : BAD])) : undefined} /></div>
      <div className="panel">
        <Coach text={show ? `Guarde a posição: ${left} s.` : !over ? `Onde estava: ${nameOf(list[k].p)}? Toque na casa.` : `${list.filter((p) => hits[p.p]).length} de ${list.length} lembradas. Agrupe as peças: rei e peões, depois quem ataca quem.`} tone={over ? (good ? 'certo' : 'neutro') : 'pensar'} />
        <div className="row">{show ? <button className="btn" onClick={() => setLeft(0)}>Já guardei</button> : over && <button className="btn gold" onClick={() => onNext(good)}>Próxima →</button>}</div>
      </div>
    </div>
  )
}

function Blind({ q, onNext }: QP) {
  const [ans, setAns] = useState<string | null>(null)
  const [w, b] = listPieces(q.fen)
  const right = ans === q.answer
  return (
    <div className="study">
      <div className="board-col"><Board fen={ans ? q.fen : EMPTY} orientation={q.side as Color} movable="none" /></div>
      <div className="panel">
        <Coach text={!ans ? q.ask : right ? `Certo: ${sanPt(q.answer!)}.` : `Era ${sanPt(q.answer!)}. Agora olhe a posição.`} tone={!ans ? 'pensar' : right ? 'certo' : 'atencao'} />
        <p style={{ margin: 0 }}><b>Brancas:</b> {w}</p>
        <p style={{ margin: 0 }}><b>Pretas:</b> {b}</p>
        <div className="row">{q.options!.map((o) => <button key={o} className={'btn' + (ans && o === q.answer ? ' gold' : '')} disabled={!!ans} onClick={() => { setAns(o); sfx(o === q.answer ? 'ok' : 'fail'); logLab('cegas', o === q.answer, 10) }}>{sanPt(o)}</button>)}</div>
        {ans && <button className="btn gold" style={{ alignSelf: 'flex-start' }} onClick={() => onNext(right)}>Próxima →</button>}
      </div>
    </div>
  )
}
