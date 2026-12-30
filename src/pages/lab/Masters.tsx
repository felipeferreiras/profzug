/** Jogue como os mestres: o aluno decide pelo mestre e compara com o que ele jogou e com o motor. */
import { useEffect, useMemo, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { engine } from '../../lib/engine'
import { safeChess, playUci, sanPt, uciLineToSan, formatLine } from '../../lib/chessutil'
import { ranked } from '../../lib/evidencia'
import { FORMATIONS, formationReport } from '../../lib/formations'
import { useRecords } from '../../lib/memory'
import type { Report } from '../../lib/profile'
import { recordsOf } from '../../lib/scan'
import { useStore } from '../../lib/store'
import { modelFor, loadMasters, ownGame, fill, costOf, grade, rarity, POINTS, type Grade, type MasterGame, type MasterTurn } from '../../lib/masters'
import { pack, unpack, fitsLink } from '../../lib/share'
import { toast } from '../../lib/router'
import { sfx, sfxForSan } from '../../lib/sound'
import type { Shape } from '../../lib/pgn'
import { logLab } from './util'

const analyse = (f: string, o: Parameters<typeof engine.analyse>[1]) => engine.analyse(f, o)
const title = (g: MasterGame) => `${g.white} x ${g.black}${g.year ? `, ${g.year}` : ''}`

export default function Masters({ args }: { args: string[] }) {
  const [list, setList] = useState<MasterGame[] | null>(null)
  const [err, setErr] = useState(false)
  const [cur, setCur] = useState<{ g: MasterGame; all: boolean } | null>(null)
  useEffect(() => { loadMasters().then(setList, () => setErr(true)) }, [])
  const shared = useMemo(() => {
    const [k, side, z] = args
    if (k !== 'partida' || !z) return null
    try { return ownGame(unpack(z) || '', side === 'b' ? 'b' : 'w') } catch { return null }
  }, [args.join('/')]) // eslint-disable-line
  const report = useStore((s) => s.profile.report) as Report | undefined
  const all = useRecords()
  const model = useMemo(() => {
    if (!report) return null
    const recs = recordsOf(report, all ?? [])
    const my = recs.flatMap((r) => r.my)
    const avg = my.length ? my.reduce((a, m) => a + m.loss, 0) / my.length : 0
    const weak = formationReport(recs).filter((r) => r.games >= 5 && r.loss > avg * 1.15).sort((a, b) => b.loss - a.loss)
      .map((r) => ({ key: r.f.id + ':' + r.side, label: FORMATIONS.find((f) => f.id === r.f.id)!.label, games: r.games }))
    return modelFor(weak, ranked(report.evidence ?? {}).map(([k, e]) => ({ k, v: e.v, low: e.conf === 'baixa' })))
  }, [report, all])
  if (cur) return <Game key={cur.g.id + cur.all} {...cur} onExit={() => setCur(null)} />
  if (err) return <div className="notice err">Não consegui carregar as partidas. Recarregue a página.</div>
  if (!list) return <p className="muted">Carregando partidas…</p>
  return (
    <div className="col" style={{ gap: 18 }}>
      {args[0] === 'partida' && !shared && <div className="notice err">Esse link de partida está incompleto.</div>}
      {shared && (
        <div className="card row">
          <span className="grow"><b>{title(shared)}</b><br /><span className="small muted">Você joga por {shared.master}.</span></span>
          <button className="btn pri" onClick={() => setCur({ g: shared, all: true })}>Jogar esta partida</button>
        </div>
      )}
      {model && list.some((g) => g.id === model.id) && (() => {
        const g = list.find((x) => x.id === model.id)!
        return (
          <section className="card row modelo" aria-label="Partida modelo para você">
            <span className="grow"><b>Para a sua dificuldade: {title(g)}</b><br /><span className="small">{model.see}</span><br /><span className="small muted">{model.why}</span></span>
            <button className="btn pri" onClick={() => setCur({ g, all: false })}>Jogar os momentos</button>
          </section>
        )
      })()}
      <div className="grid g3">
        {list.map((g) => (
          <div key={g.id} className="card col">
            <h3 style={{ margin: 0 }}>{g.master}</h3>
            <p className="small muted" style={{ margin: 0 }}>{title(g)}<br />{g.event}. {g.end}.</p>
            <div className="row" style={{ marginTop: 'auto' }}>
              <button className="btn sm pri" onClick={() => setCur({ g, all: false })}>{g.turns.filter((t) => t.key).length} momentos</button>
              <button className="btn sm" onClick={() => setCur({ g, all: true })}>Partida toda</button>
            </div>
          </div>
        ))}
      </div>
      <Bring onPlay={(g) => setCur({ g, all: true })} />
      <p className="tiny muted" style={{ margin: 0 }}>Partidas de 1972 em diante: base de mestres do Lichess. Análises: Stockfish 18. Estimativas de escolha por nível: Maia-2.</p>
    </div>
  )
}

function Bring({ onPlay }: { onPlay: (g: MasterGame) => void }) {
  const [pgn, setPgn] = useState('')
  const [side, setSide] = useState<'w' | 'b'>('w')
  const game = useMemo(() => { try { return pgn.trim() ? ownGame(pgn, side) : null } catch { return null } }, [pgn, side])
  const share = () => {
    const z = pack(pgn.trim())
    if (!fitsLink(z)) return toast('Essa partida é grande demais para um link. Tire os comentários do PGN.')
    void navigator.clipboard?.writeText(window.location.href.split('#')[0] + `#/laboratorio/mestres/partida/${side}/${z}`)
    toast('Link copiado')
  }
  return (
    <details className="card">
      <summary><b>Trazer outra partida</b></summary>
      <div className="col mt">
        <p className="small muted" style={{ margin: 0 }}>Cole o PGN de uma partida, por exemplo a de um vídeo, e escolha de que lado jogar. O link leva outras pessoas direto para ela.</p>
        <textarea className="input" aria-label="PGN da partida" value={pgn} maxLength={20000} onChange={(e) => setPgn(e.target.value)} />
        <div className="row">
          <label className="small">Lado <select className="input" value={side} onChange={(e) => setSide(e.target.value as 'w')}><option value="w">Brancas</option><option value="b">Pretas</option></select></label>
          <button className="btn pri" disabled={!game} onClick={() => game && onPlay(game)}>Jogar</button>
          <button className="btn" disabled={!game} onClick={share}>Copiar link</button>
        </div>
        {pgn.trim() && !game && <p className="small muted" style={{ margin: 0 }}>Preciso de uma partida completa, da posição inicial e com pelo menos 12 lances.</p>}
      </div>
    </details>
  )
}

const HEAD: Record<Grade, string> = { mestre: 'Você jogou como o mestre', igual: 'Tão bom quanto o do mestre', bom: 'Jogável, mas havia melhor', fraco: 'Esse perde terreno' }
function Game({ g, all, onExit }: { g: MasterGame; all: boolean; onExit: () => void }) {
  const turns = useMemo(() => (all ? g.turns : g.turns.filter((t) => t.key)), [g, all])
  const [i, setI] = useState(0)
  const [ans, setAns] = useState<{ uci: string; loss: number; t: MasterTurn; k: Grade } | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState<Grade[]>([])
  const t = turns[i] as MasterTurn | undefined
  const pos = useMemo(() => {
    const ch = safeChess()
    let last: [string, string] | null = null
    for (const s of g.moves.slice(0, t?.ply ?? g.moves.length)) {
      const m = ch.move(s)
      last = [m.from, m.to]
    }
    const fen = ch.fen()
    const m = t && ch.move(g.moves[t.ply])
    return { fen, last, uci: m ? m.from + m.to + (m.promotion ?? '') : '' }
  }, [g, t])
  const [fen, setFen] = useState<string | null>(null)
  const onMove = async (from: string, to: string, promo?: string) => {
    if (!t || ans || busy) return
    const ch = safeChess(pos.fen)
    const m = playUci(ch, from + to + (promo ?? ''))
    if (!m) return
    sfxForSan(m.san)
    setFen(ch.fen())
    setBusy(true)
    setMsg('')
    const uci = m.from + m.to + (m.promotion ?? '')
    try {
      const full = t.loss < 0 ? await fill(t, pos.fen, pos.uci, analyse) : t
      const loss = uci === pos.uci ? full.loss : full.cands.find((c) => c[0] === uci)?.[1] ?? (await costOf(pos.fen, uci, full.wp, analyse))
      const k = grade(uci, pos.uci, loss, full.loss)
      setAns({ uci, loss, t: full, k })
      setLog((l) => [...l, k])
      logLab('mestres', POINTS[k] === 3)
      sfx(POINTS[k] === 3 ? 'win' : 'fail')
    } catch {
      setFen(null)
      setMsg('O motor não respondeu. Tente o lance de novo.')
    }
    setBusy(false)
  }
  const next = () => {
    setAns(null)
    setFen(null)
    setI(i + 1)
  }
  if (!t) {
    const pts = log.reduce((a, k) => a + POINTS[k], 0)
    const n = (k: Grade) => log.filter((x) => x === k).length
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone="certo" text={<>Você fez <b>{pts} de {log.length * 3} pontos</b>. Em {n('mestre')} de {log.length} decisões jogou o mesmo lance que {g.master}, e em outras {n('igual')} achou um lance tão bom quanto o dele.{n('fraco') > 0 && <> {n('fraco')} {n('fraco') === 1 ? 'lance custou' : 'lances custaram'} 10 pontos ou mais.</>}</>} />
        <NextSteps steps={[{ onClick: onExit, label: 'Outra partida', icon: 'retry' }, { href: '#/laboratorio/sacrificios', label: 'Treinar sacrifícios', icon: 'dica' }, { href: '#/laboratorio', label: 'Outros exercícios' }]} />
      </div>
    )
  }
  const no = `${Math.floor(t.ply / 2) + 1}${t.ply % 2 ? '...' : '.'}`
  const san = (u: string) => sanPt(uciLineToSan(pos.fen, [u])[0] ?? '')
  const shapes: Shape[] = ans ? [{ orig: pos.uci.slice(0, 2), dest: pos.uci.slice(2, 4), brush: 'G' }, ...(ans.uci !== pos.uci ? [{ orig: ans.uci.slice(0, 2), dest: ans.uci.slice(2, 4), brush: 'B' } as Shape] : [])] : []
  const tone: Tone = !ans ? 'pensar' : ans.k === 'fraco' ? 'atencao' : ans.k === 'bom' ? 'neutro' : 'certo'
  return (
    <div className="study">
      <div className="board-col">
        <p className="small muted" style={{ margin: '0 0 8px' }}>{title(g)} · decisão {i + 1} de {turns.length}</p>
        <Board fen={ans ? pos.fen : fen ?? pos.fen} orientation={g.color} movable={ans || busy ? 'none' : g.color} onMove={onMove} lastMove={pos.last} autoShapes={shapes} />
      </div>
      <div className="panel">
        <Coach tone={tone} text={ans ? <><b>{HEAD[ans.k]}.</b>{ans.k !== 'mestre' && <> {san(ans.uci)} custa {ans.loss} {ans.loss === 1 ? 'ponto' : 'pontos'} de chance de vitória.</>}</> : busy ? 'Conferindo com o motor…' : msg || `Você é ${g.master}, ${g.color === 'w' ? 'de brancas' : 'de pretas'}. O que você joga?`} />
        {ans && (
          <div className="card flat col small">
            <p style={{ margin: 0 }}>{g.master} jogou <b>{no} {sanPt(g.moves[t.ply])}</b>{ans.t.sac && ', um sacrifício'}{ans.t.loss >= 5 ? `. Nem ele acertou: para o motor, o lance custa ${ans.t.loss} pontos.` : '.'}</p>
            {ans.t.line.length > 1 && <p style={{ margin: 0 }}>Como segue, para o motor: {formatLine(pos.fen, uciLineToSan(pos.fen, ans.t.line))}.</p>}
            {ans.t.best[0] !== pos.uci && ans.t.loss >= 3 && <p style={{ margin: 0 }}>O motor prefere: {formatLine(pos.fen, uciLineToSan(pos.fen, ans.t.best))}.</p>}
            {ans.t.h[1] >= 0 && <p style={{ margin: 0 }}>Pela estimativa do modelo, no nível 1500 {rarity(ans.t.h[1])} esse lance{rarity(ans.t.h[2]) !== rarity(ans.t.h[1]) ? `; com 2000 ou mais, ${rarity(ans.t.h[2])}` : ', e com 2000 ou mais também'}.</p>}
            <div className="row"><button className="btn pri" onClick={next}>{i + 1 < turns.length ? 'Próxima decisão →' : 'Ver resultado →'}</button><a href={`#/analise/fen/${encodeURIComponent(pos.fen)}`}>Analisar posição</a></div>
          </div>
        )}
        <button className="btn sm ghost" onClick={onExit}>Escolher outra partida</button>
      </div>
    </div>
  )
}
