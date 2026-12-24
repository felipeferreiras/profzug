import { useMemo, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { fenAt } from '../trainer/Spots'
import { useRecords } from '../../lib/memory'
import { recordsOf } from '../../lib/scan'
import { bestSan, type GameRecord, type MyMove } from '../../lib/record'
import { useStore } from '../../lib/store'
import { sanPt } from '../../lib/chessutil'
import type { Report } from '../../lib/profile'
import { sfx } from '../../lib/sound'
import { shuffle, logLab } from './util'

interface Seq { g: GameRecord; moves: MyMove[]; bad: MyMove }
const LEN = 4
/** Quatro lances seguidos do aluno em que só um custou caro. */
function sequences(recs: GameRecord[]): Seq[] {
  const all: Seq[] = []
  for (const g of recs) g.my.forEach((m, k) => {
    if (!m.err || m.loss < 15) return
    const at = Math.max(0, Math.min(g.my.length - LEN, k - (m.ply % LEN)))
    const moves = g.my.slice(at, at + LEN)
    if (moves.length === LEN && moves.includes(m) && moves.every((x) => x === m || x.loss < 4)) all.push({ g, moves, bad: m })
  })
  return shuffle(all).slice(0, 6)
}

export default function Intuition() {
  const report = useStore((s) => s.profile.report) as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []), [report, all])
  const [n, setN] = useState(0)
  const list = useMemo(() => sequences(recs), [recs, n]) // eslint-disable-line
  const [i, setI] = useState(0)
  const [k, setK] = useState(0)
  const [ans, setAns] = useState<number | null>(null)
  const [ok, setOk] = useState(0)
  if (!all) return <p className="muted">Abrindo suas partidas…</p>
  if (!list.length) return <div className="card" style={{ maxWidth: 680 }}><Coach text="Este exercício usa as suas partidas. Analise algumas no Treinador e volte aqui." /><a className="btn pri mt" href="#/treinador">Ir ao Treinador</a></div>
  const q = list[i]
  if (!q)
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone="neutro" text={`${ok} de ${list.length}. Reconhecer o próprio erro sem o motor é o que permite evitá-lo na próxima partida.`} />
        <NextSteps steps={[{ onClick: () => { setN(n + 1); setI(0); setK(0); setOk(0) }, label: 'Outra rodada', icon: 'retry' }, { href: '#/treinador/erros', label: 'Suas dificuldades', icon: 'alvo' }]} />
      </div>
    )
  const m = q.moves[k]
  const badAt = q.moves.indexOf(q.bad)
  const name = (x: MyMove) => `${Math.ceil(x.ply / 2)}${q.g.color === 'w' ? '.' : '...'} ${sanPt(x.san)}`
  const answer = () => {
    setAns(k)
    const good = k === badAt
    sfx(good ? 'ok' : 'fail')
    if (good) setOk(ok + 1)
    logLab('intuicao', good)
    setK(badAt)
  }
  const e = q.bad.err!
  const msg: [string, Tone] = ans === null ? ['Um destes quatro lances seus mudou a partida. Percorra as posições e escolha qual.', 'pensar'] : [`${ans === badAt ? 'Certo.' : `Não era ${name(q.moves[ans])}.`} ${name(q.bad)} custou ${Math.round(q.bad.loss)} pontos. ${e.why} Melhor era ${bestSan(e)}.`, ans === badAt ? 'certo' : 'atencao']
  return (
    <div className="col">
      <div className="small muted">Sequência {i + 1} de {list.length} · {q.g.family}</div>
      <div className="study">
        <div className="board-col"><Board fen={fenAt(q.g, m.ply)} orientation={q.g.color} movable="none" autoShapes={[{ orig: m.uci.slice(0, 2), dest: m.uci.slice(2, 4), brush: ans === null ? 'P' : 'R' }, ...(ans !== null && m === q.bad ? [{ orig: e.best.slice(0, 2), dest: e.best.slice(2, 4), brush: 'G' as const }] : [])]} /></div>
        <div className="panel">
          <Coach text={msg[0]} tone={msg[1]} />
          <div className="row" role="group" aria-label="Lances">{q.moves.map((x, j) => <button key={x.ply} className={'btn' + (j === k ? ' pri' : '')} aria-pressed={j === k} onClick={() => setK(j)}>{name(x)}</button>)}</div>
          {ans === null ? <button className="btn gold" style={{ alignSelf: 'flex-start' }} onClick={answer}>Foi {name(m)}</button> : <button className="btn gold" style={{ alignSelf: 'flex-start' }} onClick={() => { setAns(null); setI(i + 1); setK(0) }}>Próxima →</button>}
        </div>
      </div>
    </div>
  )
}
