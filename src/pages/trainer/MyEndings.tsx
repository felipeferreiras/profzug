import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach from '../../components/Coach'
import { fenAt } from './Spots'
import { br } from '../../lib/coach'
import { themesFor, transfer, type Slips } from '../../lib/finais'
import { setState, useStore } from '../../lib/store'
import { checkEnding, eligible, type Slip } from '../../lib/tablebase'
import { piecesFromFen, sanPt } from '../../lib/chessutil'
import type { GameRecord, MyMove } from '../../lib/record'

const RES = { win: 'venceu', draw: 'empatou', loss: 'perdeu' }
export const endType = (fen: string) => {
  const t = new Set(piecesFromFen(fen).map((p) => p.p[1]).filter((x) => x !== 'K' && x !== 'P'))
  if (!t.size) return 'Peões'
  if (t.size > 1) return 'Peças diferentes'
  return { Q: 'Damas', R: 'Torres', B: 'Bispos', N: 'Cavalos' }[[...t][0]] ?? 'Peças diferentes'
}
interface Row { g: GameRecord; first: MyMove; last: MyMove; type: string; loss: number; worst: MyMove; table: boolean }

export default function MyEndings({ recs }: { recs: GameRecord[] }) {
  const rows = useMemo<Row[]>(() => recs.flatMap((g) => {
    const l = g.my.filter((m) => m.phase === 'final')
    if (l.length < 3) return []
    return [{ g, first: l[0], last: l[l.length - 1], type: endType(fenAt(g, l[0].ply)), loss: l.reduce((x, m) => x + m.loss, 0) / l.length, worst: l.reduce((a, b) => (b.loss > a.loss ? b : a)), table: eligible(fenAt(g, l[l.length - 1].ply)) }]
  }).sort((a, b) => b.g.date - a.g.date), [recs])
  const types = useMemo(() => {
    const by = new Map<string, Row[]>()
    for (const r of rows) by.set(r.type, [...(by.get(r.type) ?? []), r])
    return [...by].map(([t, l]) => ({ t, n: l.length, loss: l.reduce((x, r) => x + r.loss, 0) / l.length, pts: Math.round((l.reduce((x, r) => x + (r.g.result === 'win' ? 1 : r.g.result === 'draw' ? 0.5 : 0), 0) / l.length) * 100) })).sort((a, b) => b.n - a.n)
  }, [rows])
  const [key, setKey] = useState('')
  const cur = rows.find((r) => r.g.key === key) ?? rows[0]
  if (!cur) return <Coach text="Nenhuma das partidas analisadas chegou a um final com pelo menos 3 lances seus." />
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card" style={{ overflowX: 'auto' }}>
        <h3>Seus finais por tipo</h3>
        <table className="tbl"><thead><tr><th>Final</th><th>Partidas</th><th>Aproveitamento</th><th>Pontos perdidos por lance</th></tr></thead><tbody>
          {types.map((t) => <tr key={t.t}><td>{t.t}{t.n < 8 && <> <span className="tag">amostra pequena</span></>}</td><td>{t.n}</td><td>{t.pts}%</td><td>{t.loss.toFixed(1).replace('.', ',')}</td></tr>)}
        </tbody></table>
      </div>
      <Real rows={rows} />
      <div className="card spots">
        <One key={cur.g.key} r={cur} />
        <div className="spots-list" role="group" aria-label="Seus finais">
          {rows.slice(0, 40).map((r) => <button key={r.g.key} className={'spot' + (r === cur ? ' on' : '')} aria-pressed={r === cur} onClick={() => setKey(r.g.key)}><span>{r.type}</span><span className="muted tiny">{r.g.family} · {new Date(r.g.date).toLocaleDateString('pt-BR')}{r.table && ' · até 7 peças'}</span></button>)}
        </div>
      </div>
    </div>
  )
}

/** Guarda o resultado da conferência para medir o efeito do estudo. */
function keep(r: Row, o: { checked: number; slips: Slip[] }) {
  const themes = themesFor(fenAt(r.g, r.last.ply)).map((t) => t.id)
  setState((s) => {
    s.finalsReal[r.g.key] = { n: o.checked, slips: o.slips.length, themes, date: r.g.date }
    const all = Object.entries(s.finalsReal)
    if (all.length > 300) s.finalsReal = Object.fromEntries(all.sort((a, b) => b[1].date - a[1].date).slice(0, 300))
  })
}
const BATCH = 5
function Real({ rows }: { rows: Row[] }) {
  const real = useStore((s) => s.finalsReal)
  const finals = useStore((s) => s.finals)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])
  const todo = rows.filter((r) => r.table && !real[r.g.key])
  const list = useMemo(() => {
    // só as partidas do perfil aberto
    const mine = new Set(rows.map((r) => r.g.key))
    return transfer(Object.fromEntries(Object.entries(real).filter(([k]) => mine.has(k))), finals)
  }, [real, finals, rows])
  const run = async () => {
    setErr('')
    try {
      const some = todo.slice(0, BATCH)
      for (let i = 0; i < some.length && live.current; i++) {
        setBusy(`Conferindo final ${i + 1} de ${some.length}…`)
        keep(some[i], await checkEnding(some[i].g))
      }
    } catch (e) {
      setErr((e as Error).message || 'A tabela de finais não respondeu.')
    }
    setBusy('')
  }
  if (!list.length && !todo.length) return null
  const cell = (x: Slips | null) => (!x ? 'ainda não estudou' : !x.games ? 'nenhuma partida' : `${br(x.rate)} a cada 100 (${x.slips} em ${x.n} lances, ${x.games} ${x.games === 1 ? 'final' : 'finais'})`)
  return (
    <div className="card col" style={{ overflowX: 'auto' }}>
      <h3 style={{ margin: 0 }}>O estudo está chegando às partidas?</h3>
      <p className="small muted" style={{ margin: 0 }}>Vezes em que um lance seu mudou o resultado do final, antes e depois de passar na prova do tema, a cada 100 lances conferidos na tabela.</p>
      {list.length > 0 && <table className="tbl"><thead><tr><th>Tema</th><th>Antes</th><th>Depois</th></tr></thead><tbody>
        {list.slice(0, 10).map((x) => <tr key={x.theme.id}><td><a href={`#/finais/tema/${x.theme.id}`}>{x.theme.name}</a></td><td>{cell(x.before)}</td><td>{cell(x.after)}{x.after && x.after.games > 0 && x.after.games < 8 && <> <span className="tag">amostra pequena</span></>}</td></tr>)}
      </tbody></table>}
      {todo.length > 0 && <div className="row"><button className="btn" disabled={!!busy} onClick={run}>{busy || `Conferir ${Math.min(BATCH, todo.length)} de ${todo.length} ${todo.length === 1 ? 'final' : 'finais'} na tabela`}</button></div>}
      {err && <div className="notice err">{err}</div>}
    </div>
  )
}

function One({ r }: { r: Row }) {
  const [st, setSt] = useState<{ busy?: string; slips?: Slip[]; checked?: number; err?: string }>({})
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const run = async () => {
    setSt({ busy: 'Consultando a tabela…' })
    try {
      const o = await checkEnding(r.g, (i, n) => live.current && setSt({ busy: `Consultando a tabela: ${i} de ${n}` }))
      keep(r, o)
      if (live.current) setSt(o)
    } catch (e) {
      if (live.current) setSt({ err: (e as Error).message || 'A tabela de finais não respondeu.' })
    }
  }
  const slip = st.slips?.[0]
  const fen = slip?.fen ?? fenAt(r.g, r.first.ply)
  const play = (m: MyMove, t: string) => <a className="btn" href={`#/treinador/jogar/${encodeURIComponent(r.g.key)}/${m.ply}`}>{t}</a>
  return (
    <div className="col">
      <Board fen={fen} orientation={r.g.color} movable="none" />
      <p className="small" style={{ margin: 0 }}>Final de {r.type.toLowerCase()} a partir do lance {Math.ceil(r.first.ply / 2)}, com {Math.round(r.first.wp)}% de chance de vitória. Você {RES[r.g.result]}.{r.worst.loss >= 5 && <> Seu lance mais caro foi {Math.ceil(r.worst.ply / 2)}. {sanPt(r.worst.san)} ({Math.round(r.worst.loss)} pontos).</>}</p>
      <div className="row">{play(r.first, 'Jogar este final')}{r.worst.loss >= 10 && r.worst !== r.first && play(r.worst, 'Jogar do erro')}{r.table && !st.slips && <button className="btn" disabled={!!st.busy} onClick={run}>{st.busy ?? 'Conferir na tabela'}</button>}</div>
      {(() => {
        // o material que ficou no tabuleiro no fim decide o tema do curso
        const l = themesFor(fenAt(r.g, r.last.ply))
        return l.length ? <p className="small" style={{ margin: 0 }}>Treinar este tipo no curso: {l.map((t, i) => <span key={t.id}>{i > 0 && ', '}<a href={`#/finais/tema/${t.id}`}>{t.name}</a></span>)}.</p> : null
      })()}
      {st.err && <div className="notice err">{st.err}</div>}
      {st.slips && (st.slips.length
        ? <ul className="small">{st.slips.map((s) => <li key={s.ply}>Lance {Math.ceil(s.ply / 2)}: era {s.from} e virou {s.to}. {s.best.length === 1 ? 'Só' : 'Serviam'} {s.best.slice(0, 5).map(sanPt).join(', ')}{s.best.length > 5 && ` e mais ${s.best.length - 5}`}.</li>)}</ul>
        : <p className="small" style={{ margin: 0 }}>{st.checked ? `Resultado teórico mantido nos ${st.checked} lances conferidos.` : 'Nenhum lance seu com até 7 peças.'}</p>)}
      {r.table && <p className="tiny muted" style={{ margin: 0 }}>Com até 7 peças o resultado é exato. A consulta envia só as posições à tabela pública do Lichess, sem seu nome. Empates pela regra dos 50 lances contam como empate.</p>}
    </div>
  )
}
