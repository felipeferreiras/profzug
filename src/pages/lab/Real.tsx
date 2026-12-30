import { useCallback, useEffect, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { loadBank, pick, themeNames, type BankPuzzle } from '../../lib/bank'
import { engine, winPct } from '../../lib/engine'
import { safeChess, playUci, formatLine, uciLineToSan, turnOf, sanPt } from '../../lib/chessutil'
import { setState, srsReview, useStore } from '../../lib/store'
import { sfx, sfxForSan } from '../../lib/sound'
import { SURE } from '../../lib/calibra'
import Calibragem from '../../components/Calibragem'
import type { Shape } from '../../lib/pgn'
import { shuffle, fresh, loadPositions, logLab } from './util'

type Need = 'ganhar' | 'defender' | 'melhorar'
const NEEDS: Record<Need, string> = { ganhar: 'Há algo a ganhar', defender: 'Preciso me defender', melhorar: 'Nada forçado: melhorar' }
interface Item { fen: string; need: Need; p?: BankPuzzle }
interface Res { need: boolean; move: boolean; item: Item }
/** Perda aceita no lance, em pontos de chance de vitória. */
const SLACK = 4

export default function Real() {
  const [queue, setQueue] = useState<Item[] | null>(null)
  const [err, setErr] = useState(false)
  const [i, setI] = useState(0)
  const [res, setRes] = useState<Res[]>([])
  const alarm = useStore((s) => s.labs['real-calma'])
  const load = useCallback(async () => {
    try {
      const [bank, pos] = await Promise.all([loadBank(), loadPositions()])
      const def = (p: BankPuzzle) => p.themes.includes('defesa') || p.themes.includes('igualar')
      const win = pick(bank.filter((p) => !def(p)), 4), save = pick(bank.filter(def), 1)
      setI(0)
      setRes([])
      setQueue(shuffle([...win.map((p) => ({ fen: p.fen, need: 'ganhar' as const, p })), ...save.map((p) => ({ fen: p.fen, need: 'defender' as const, p })), ...fresh(pos.filter((p) => p.k === 'quieta'), 3).map((p) => ({ fen: p.fen, need: 'melhorar' as const }))]))
    } catch {
      setErr(true)
    }
  }, [])
  useEffect(() => void load(), [load])
  if (err) return <div className="notice err">Não consegui carregar as posições. Recarregue a página.</div>
  if (!queue) return <p className="muted">Misturando posições…</p>
  if (i >= queue.length) {
    const calm = res.filter((r) => r.item.need === 'melhorar')
    const tac = res.filter((r) => r.item.need !== 'melhorar')
    const seen = tac.filter((r) => r.need).length, solved = tac.filter((r) => r.move).length, ok = calm.filter((r) => r.need).length
    return (
      <div className="col" style={{ maxWidth: 760 }}>
        <Coach tone="neutro" text={seen < tac.length / 2 ? 'O que faltou foi perceber que havia algo. Antes de cada lance: xeques, capturas e ameaças, dos dois lados.' : solved < seen ? 'Você percebe que há algo, mas nem sempre acha o lance. Vale treinar cálculo.' : ok < calm.length / 2 ? 'Você vê tática onde não há. Confirme a resposta do adversário antes de forçar.' : 'Você reconheceu a hora de forçar e a hora de esperar.'} />
        <div className="grid g3 kpis">
          <div className="card flat kpi"><b>{seen} de {tac.length}</b><span>situações reconhecidas</span></div>
          <div className="card flat kpi"><b>{solved} de {tac.length}</b><span>lances certos nelas</span></div>
          <div className="card flat kpi"><b>{ok} de {calm.length}</b><span>posições calmas sem alarme falso{alarm && ` (no total, ${alarm.ok} de ${alarm.total})`}</span></div>
        </div>
        <Calibragem />
        <NextSteps steps={[{ onClick: () => void load(), label: 'Outra rodada', icon: 'retry' }, { href: '#/taticas/revisao', label: 'Rever as que errou', icon: 'revisao' }, { href: '#/treinador', label: 'Plano de hoje' }]} />
      </div>
    )
  }
  return (
    <div className="col">
      <div className="small muted">Posição {i + 1} de {queue.length}</div>
      <One key={i + queue[i].fen} item={queue[i]} onDone={(r) => setRes((x) => [...x, r])} onNext={() => setI(i + 1)} />
    </div>
  )
}

function One({ item, onDone, onNext }: { item: Item; onDone: (r: Res) => void; onNext: () => void }) {
  const me = turnOf(item.fen)
  const [need, setNeed] = useState<Need | null>(null)
  const [fen, setFen] = useState(item.fen)
  const [last, setLast] = useState<[string, string] | null>(null)
  const [st, setSt] = useState<'ask' | 'move' | 'sure' | 'busy' | 'done'>('ask')
  const [played, setPlayed] = useState('')
  const [arrows, setArrows] = useState<Shape[]>([])
  const [msg, setMsg] = useState<[string, Tone]>([`${me === 'w' ? 'Brancas' : 'Pretas'} jogam. O que a posição pede?`, 'pensar'])
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const onMove = (a: string, b: string, promo?: string) => {
    if (st !== 'move') return
    const uci = a + b + (promo ?? '')
    const ch = safeChess(item.fen)
    const m = playUci(ch, uci)
    if (!m) return
    sfxForSan(m.san)
    setFen(ch.fen())
    setLast([m.from, m.to])
    setPlayed(uci)
    setSt('sure')
    setMsg([`Você jogou ${sanPt(m.san)}. Antes de ver a resposta: o quanto você confia nele?`, 'pensar'])
  }
  const undo = () => { setFen(item.fen); setLast(null); setSt('move'); setMsg([`Você disse: ${NEEDS[need!].toLowerCase()}. Agora jogue.`, 'pensar']) }
  const judge = async (sure: 1 | 2 | 3) => {
    const uci = played
    const ch = safeChess(item.fen)
    const m = playUci(ch, uci)!
    setSt('busy')
    /** o que o adversário responde ao lance que não serve */
    let reply: string[] = []
    let ok = uci === item.p?.moves[0] || ch.isCheckmate()
    let line = item.p?.moves ?? []
    if (!ok || !line.length) {
      try {
        const [x, y] = await Promise.all([engine.analyse(item.fen, { depth: 14 }), engine.analyse(ch.fen(), { depth: 13 })])
        const pov = (v: number) => (me === 'w' ? v : 100 - v)
        ok = pov(winPct(x.lines[0])) - pov(winPct(y.lines[0])) <= SLACK
        if (!line.length) line = x.lines[0].pv
        if (!ok) reply = y.lines[0]?.pv ?? []
      } catch {
        if (live.current) {
          setFen(item.fen)
          setLast(null)
          setSt('move')
          setMsg(['O motor não respondeu. Jogue de novo.', 'atencao'])
        }
        return
      }
    }
    if (!live.current) return
    const right = need === item.need
    sfx(ok ? 'ok' : 'fail')
    logLab('real', ok && right, 10)
    logLab('certeza-' + sure, ok, 0)
    if (item.need === 'melhorar') logLab('real-calma', need !== 'ganhar', 0)
    const p = item.p
    if (p) setState((s) => {
      s.puzzle.seen[p.id] = Date.now()
      if (!ok || s.srs[p.id]) s.srs[p.id] = srsReview(s.srs[p.id], ok ? 2 : 0)
    })
    const what = item.need === 'melhorar' ? 'Não havia nada forçado: vários lances serviam.' : item.need === 'ganhar' ? `Havia algo a ganhar${p ? ` (${themeNames(p.themes.filter((t) => !['meioJogo', 'abertura', 'final'].includes(t)).slice(0, 2)).toLowerCase()})` : ''}.` : 'Era hora de se defender.'
    if (reply[0]) setArrows([{ orig: reply[0].slice(0, 2), dest: reply[0].slice(2, 4), brush: 'R' }])
    const no = reply.length ? ` A resposta: ${formatLine(ch.fen(), uciLineToSan(ch.fen(), reply, 4))}.` : ''
    setMsg([`${right ? 'Leitura certa.' : 'A leitura era outra.'} ${what} ${ok ? `${sanPt(m.san)} é bom.` : `${sanPt(m.san)} não basta.${no}`} ${item.need === 'melhorar' && ok ? '' : `${ok ? 'Linha' : 'Melhor era'}: ${formatLine(item.fen, uciLineToSan(item.fen, line, 5))}.`}`, ok && right ? 'certo' : 'atencao'])
    setSt('done')
    onDone({ need: item.need === 'melhorar' ? need !== 'ganhar' : right, move: ok, item })
  }
  return (
    <div className="study">
      <div className="board-col"><Board fen={fen} orientation={me} lastMove={last} autoShapes={arrows} movable={st === 'move' ? me : 'none'} onMove={st === 'move' ? onMove : undefined} /></div>
      <div className="panel">
        <Coach text={msg[0]} tone={msg[1]} />
        {st === 'ask' && <div className="col" role="group" aria-label="O que a posição pede?" style={{ gap: 8 }}>{(Object.keys(NEEDS) as Need[]).map((n) => <button key={n} className="btn" onClick={() => { setNeed(n); setSt('move'); setMsg([`Você disse: ${NEEDS[n].toLowerCase()}. Agora jogue.`, 'pensar']) }}>{NEEDS[n]}</button>)}</div>}
        {st === 'sure' && <div className="col" role="group" aria-label="O quanto você confia?" style={{ gap: 8 }}>{SURE.map(([n, t]) => <button key={n} className="btn" onClick={() => void judge(n)}>{t}</button>)}<button className="btn ghost sm" onClick={undo}>Trocar o lance</button></div>}
        {st === 'busy' && <div className="result-banner info">Conferindo com o Stockfish…</div>}
        {st === 'done' && <div className="row"><button className="btn gold" onClick={onNext}>Próxima →</button><a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(item.fen)}`}>Analisar posição</a></div>}
      </div>
    </div>
  )
}
