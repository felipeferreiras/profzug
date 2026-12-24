/** Diário de pensamento: o aluno escreve o que pensa de uma decisão sua antes de ver o motor. */
import { useMemo, useState } from 'react'
import Coach from '../../components/Coach'
import { useCands, CandBoard, CandList, type Cand } from '../../components/Candidates'
import { fenAt } from './Spots'
import { SURE } from './Calc'
import { BANDS, bandOf, bandsOk } from '../../lib/calc'
import { engine, winPct } from '../../lib/engine'
import { safeChess, playUci, sanPt, turnOf, uciLineToSan } from '../../lib/chessutil'
import { useStore, setState, gainXp, type DiaryEntry } from '../../lib/store'
import type { GameRecord, MyMove } from '../../lib/record'

interface Spot { g: GameRecord; m: MyMove }
export default function Diary({ recs }: { recs: GameRecord[] }) {
  const diary = useStore((s) => s.diary)
  const [skip, setSkip] = useState<string[]>([])
  const [open, setOpen] = useState<DiaryEntry | null>(null)
  const id = (s: Spot) => s.g.key + ':' + s.m.ply
  const spot = useMemo(() => {
    const done = new Set([...diary.map((d) => d.key + ':' + d.ply), ...skip])
    const l = recs.flatMap((g) => g.my.filter((m) => m.crit === 1 && m.phase !== 'abertura').map((m) => ({ g, m }))).filter((s) => !done.has(id(s)))
    return l.sort((a, b) => b.g.date - a.g.date || a.m.ply - b.m.ply)[0]
  }, [recs, diary, skip])
  const good = diary.filter((d) => d.loss < 5).length
  const judged = diary.filter((d) => bandsOk(d.wp).has(d.band)).length
  const sure = diary.filter((d) => d.sure === 3)
  return (
    <div className="col" style={{ gap: 18 }}>
      {open ? <div className="card"><Entry d={open} /><button className="btn gold mt" onClick={() => setOpen(null)}>Próxima decisão →</button></div>
        : spot ? <Form key={id(spot)} s={spot} onSkip={() => setSkip([...skip, id(spot)])} onDone={setOpen} />
          : <Coach text="Nenhuma decisão nova para anotar. Analise mais partidas no Treinador e volte aqui." />}
      {diary.length > 0 && (
        <div className="card">
          <h3>Suas anotações ({diary.length})</h3>
          <p className="small muted">{`Lance bom em ${good} de ${diary.length}. Avaliação certa em ${judged} de ${diary.length}.`}{sure.length > 0 && ` Quando teve certeza, acertou ${sure.filter((d) => d.loss < 5).length} de ${sure.length}.`}{diary.length < 10 && ' Ainda é pouco para tirar conclusão.'}</p>
          {[...diary].reverse().slice(0, 20).map((d) => <details key={d.at} className="diary"><summary>{new Date(d.at).toLocaleDateString('pt-BR')} · {sanPt(d.move)} · {d.loss < 5 ? 'lance bom' : `custou ${Math.round(d.loss)} pontos`}</summary><Entry d={d} /></details>)}
        </div>
      )}
    </div>
  )
}

function Entry({ d }: { d: DiaryEntry }) {
  return (
    <div className="col mt" style={{ gap: 6 }}>
      <p style={{ margin: 0 }}><b>Candidatos:</b> {d.cands.map(sanPt).join(', ')}. <b>Escolha:</b> {sanPt(d.move)} ({SURE[d.sure].toLowerCase()}).</p>
      {d.plan && <p style={{ margin: 0 }}><b>Plano:</b> {d.plan}</p>}
      <p style={{ margin: 0 }}><b>Sua avaliação:</b> {BANDS[d.band].toLowerCase()}. <b>Motor:</b> {BANDS[bandOf(d.wp)].toLowerCase()} ({Math.round(d.wp)}%).</p>
      <p style={{ margin: 0 }}>{d.loss < 5 ? (d.move === d.best ? 'O motor joga o mesmo.' : `O motor prefere ${sanPt(d.best)}, por pouco.`) : `${sanPt(d.move)} custa ${Math.round(d.loss)} pontos. Melhor era ${sanPt(d.best)}${d.cands.includes(d.best) ? ', que estava na sua lista' : ', que não estava na sua lista'}.`}</p>
      <a className="small" href={'#/analise/fen/' + encodeURIComponent(d.fen)}>Analisar posição</a>
    </div>
  )
}

function Form({ s, onSkip, onDone }: { s: Spot; onSkip: () => void; onDone: (d: DiaryEntry) => void }) {
  const fen = useMemo(() => fenAt(s.g, s.m.ply), [s])
  const me = turnOf(fen)
  const { cands, add, remove } = useCands(fen)
  const [move, setMove] = useState<Cand | null>(null)
  const [band, setBand] = useState(-1)
  const [sure, setSure] = useState<0 | 1 | 2 | 3>(0)
  const [plan, setPlan] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    if (!move || band < 0 || !sure) return
    setBusy(true)
    setErr('')
    try {
      const pov = (x: number) => (me === 'w' ? x : 100 - x)
      const root = (await engine.analyse(fen, { depth: 14 })).lines[0]
      const wp = pov(winPct(root))
      let got = wp
      if (move.uci !== root.pv[0]) {
        const ch = safeChess(fen)
        playUci(ch, move.uci)
        got = ch.isCheckmate() ? 100 : ch.isGameOver() ? 50 : pov(winPct((await engine.analyse(ch.fen(), { depth: 13 })).lines[0]))
      }
      const d: DiaryEntry = { at: Date.now(), key: s.g.key, ply: s.m.ply, fen, cands: cands.map((c) => c.san), move: move.san, band, sure, plan: plan.trim().slice(0, 600), best: uciLineToSan(fen, [root.pv[0]])[0] ?? '', loss: Math.round(Math.max(0, wp - got) * 10) / 10, wp: Math.round(wp) }
      setState((x) => (x.diary = [...x.diary, d].slice(-300)))
      gainXp(15, 'review')
      onDone(d)
    } catch {
      setErr('O motor não abriu neste navegador. Suas respostas continuam aqui; tente de novo.')
      setBusy(false)
    }
  }
  const chips = (label: string, opts: readonly string[], on: number, set: (n: number) => void, from = 0) => (
    <div><div className="small" style={{ marginBottom: 6 }}>{label}</div><div className="row" role="group" aria-label={label} style={{ gap: 6 }}>{opts.map((o, i) => i >= from && <button key={o} className={'theme-chip' + (on === i ? ' on' : '')} aria-pressed={on === i} onClick={() => set(i)}>{o}</button>)}</div></div>
  )
  const missing = !cands.length ? 'Marque um lance no tabuleiro.' : !move ? 'Escolha o lance que jogaria.' : band < 0 ? 'Avalie a posição.' : !sure ? 'Diga quanta certeza tem.' : ''
  return (
    <div className="study">
      <div className="board-col"><CandBoard fen={fen} cands={cands} add={add} off={busy} /></div>
      <div className="panel">
        <Coach tone="pensar" text={`Uma decisão importante de uma partida sua (${s.g.family}, lance ${Math.ceil(s.m.ply / 2)}). ${me === 'w' ? 'Brancas' : 'Pretas'} jogam. Marque até 3 lances e anote o que pensa; o motor só aparece depois.`} />
        <CandList cands={cands} remove={(u) => { remove(u); if (move?.uci === u) setMove(null) }} />
        {cands.length > 0 && chips('Qual você jogaria?', cands.map((c) => sanPt(c.san)), cands.findIndex((c) => c.uci === move?.uci), (n) => setMove(cands[n]))}
        {chips('Como está a posição?', BANDS, band, setBand)}
        {chips('Quanta certeza no lance?', SURE, sure, (n) => setSure(n as 1 | 2 | 3), 1)}
        <label className="small">Plano ou motivo (opcional)<textarea className="input" style={{ height: 76, fontFamily: 'inherit', paddingTop: 8, marginTop: 6 }} maxLength={600} value={plan} onChange={(e) => setPlan(e.target.value)} /></label>
        {err && <div className="notice err">{err}</div>}
        <div className="row"><button className="btn gold" disabled={!!missing || busy} onClick={() => void save()}>{busy ? 'Comparando…' : 'Comparar com o motor'}</button><button className="btn ghost" disabled={busy} onClick={onSkip}>Pular</button></div>
        {missing && <p className="small muted" style={{ margin: 0 }}>{missing}</p>}
      </div>
    </div>
  )
}
