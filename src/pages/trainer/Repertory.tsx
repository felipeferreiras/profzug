import { glide } from '../../lib/gestos'
import { useMemo, useState } from 'react'
import Board from '../../components/Board'
import CoverageCard from './Coverage'
import { repertoire, breaks, br, lineText, lossText, pctOf, type RepGame } from '../../lib/coach'
import { sanPt, safeChess, START_FEN, type Color } from '../../lib/chessutil'
import type { GameRecord } from '../../lib/record'
import type { Report } from '../../lib/profile'
import { keyOf } from '../../lib/record'

/** Une as partidas baixadas (resultado) às analisadas (qualidade de cada lance). */
export function games(report: Report, recs: GameRecord[]): RepGame[] {
  const out = new Map<string, RepGame>()
  for (const g of report.games) out.set(keyOf(g), { color: g.color, result: g.result, moves: g.moves, url: g.url, family: g.family })
  for (const r of recs) out.set(r.key, { color: r.color, result: r.result, moves: r.moves, url: r.url, family: r.family, losses: new Map(r.my.map((m) => [m.ply, m.loss])) })
  return [...out.values()]
}

export default function Repertory({ report, recs }: { report: Report; recs: GameRecord[] }) {
  const [color, setColor] = useState<Color>('w')
  const [path, setPath] = useState<string[]>([])
  const rep = useMemo(() => repertoire(games(report, recs), color), [report, recs, color])
  const probs = useMemo(() => breaks(rep), [rep])
  const { fen, last } = useMemo(() => {
    const ch = safeChess(START_FEN)
    let last: [string, string] | null = null
    for (const s of path) {
      const m = ch.move(s)
      last = [m.from, m.to]
    }
    return { fen: ch.fen(), last }
  }, [path])
  const node = rep.nodes.get(fen.split(' ').slice(0, 4).join(' '))
  const edges = node ? [...node.edges.values()].sort((a, b) => b.n - a.n) : []
  const mine = (path.length % 2 === 0) === (color === 'w')
  const pick = (c: Color) => {
    setColor(c)
    setPath([])
  }
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="tabs" ref={glide} style={{ alignSelf: 'flex-start' }}>
        {(['w', 'b'] as const).map((c) => <button key={c} className={color === c ? 'on' : ''} aria-pressed={color === c} onClick={() => pick(c)}>{c === 'w' ? 'De brancas' : 'De pretas'}</button>)}
      </div>
      <div className="card">
        <h3>Onde cada variante começa a dar problema</h3>
        <p className="small muted">O primeiro lance seu, em cada variante, a partir do qual você perde terreno. Toque para ver no tabuleiro.</p>
        {!probs.length && <p className="small">{recs.length < 10 ? 'Analise mais partidas para medir a qualidade dos seus lances de abertura.' : 'Nenhum ponto de quebra repetido nas suas partidas dessa cor. Bom sinal.'}</p>}
        <div className="col" style={{ gap: 8 }}>
          {probs.slice(0, 8).map((b) => (
            <button key={b.path.join() + b.san} className="card flat click brk" onClick={() => { setPath([...b.path, b.san]); document.getElementById('rep-arvore')?.scrollIntoView({ behavior: 'smooth' }) }}>
              <b>{b.family}: {Math.ceil((b.path.length + 1) / 2)}{color === 'w' ? '.' : '...'} {sanPt(b.san)}</b>
              <span className="small muted">{lineText([...b.path, b.san])}</span>
              <span className="small">
                {b.kind === 'aposta' ? `Uma aposta que rende: o motor desconta ${br(b.loss!)} pontos, mas você pontua bem. Mantenha se gosta das posições.` : b.kind === 'lance' ? `O próprio lance ${lossText({ ...b, loss: b.loss! })}` : 'O lance é aceitável, mas daqui em diante seus resultados caem. O problema está no plano que vem depois.'}
                {b.kind !== 'lance' && ` ${b.n} partidas, ${b.score}% de aproveitamento.`}
              </span>
            </button>
          ))}
        </div>
      </div>
      <CoverageCard key={color} nodes={rep.nodes} report={report} color={color} onShow={setPath} />
      <div className="card" id="rep-arvore">
        <h3>Sua árvore</h3>
        <div className="spots">
          <div className="spots-board">
            <Board fen={fen} orientation={color} movable="none" lastMove={last} />
            <div className="ctrl mt">
              <button className="btn sm" disabled={!path.length} onClick={() => setPath([])}>Início</button>
              <button className="btn sm" disabled={!path.length} onClick={() => setPath(path.slice(0, -1))}>← Voltar</button>
              <a className="btn sm ghost" href={`#/analise/fen/${encodeURIComponent(fen)}`}>Analisar</a>
            </div>
          </div>
          <div className="col spots-side">
            <p className="small" style={{ margin: 0 }}>{path.length ? lineText(path) : 'Posição inicial'}</p>
            <p className="small muted" style={{ margin: 0 }}>{node?.n ?? 0} partidas passaram por aqui · {mine ? 'seus lances' : 'lances do adversário'}:</p>
            {edges.length ? (
              <table className="tbl rep">
                <thead><tr><th>Lance</th><th>Partidas</th><th>Aproveit.</th>{mine && <th>Custo</th>}</tr></thead>
                <tbody>
                  {edges.slice(0, 12).map((e) => {
                    const loss = e.loss.length ? e.loss.reduce((x, y) => x + y, 0) / e.loss.length : null
                    return (
                      <tr key={e.san}>
                        <td><button className="btn sm" onClick={() => setPath([...path, e.san])}>{sanPt(e.san)}</button></td>
                        <td>{e.n}</td>
                        <td>{pctOf(e.pts, e.n)}%</td>
                        {mine && <td style={{ color: loss === null ? 'var(--muted)' : loss >= 6 ? 'var(--bad)' : loss >= 3 ? 'var(--warn)' : 'var(--ok)' }}>{loss === null ? 'sem análise' : `${br(+loss.toFixed(1))} pts`}</td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : <p className="small muted">Fim desta linha. A árvore vai até o 12º lance.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
