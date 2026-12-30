/** Uma abertura do aluno: as partidas dela, onde ele sai do caminho e a posição para repetir. */
import { useMemo, useState } from 'react'
import { Icon } from '../components/Icon'
import Board from '../components/Board'
import Coach from '../components/Coach'
import NextSteps from '../components/NextSteps'
import PuzzlePlayer, { type PuzzleSpec } from '../components/PuzzlePlayer'
import AnalyseMore from '../components/AnalyseMore'
import { games as repGames } from './trainer/Repertory'
import { openGame } from './openGame'
import { firstSlip, focusOf, type Focus } from '../lib/desvio'
import { lineText, lossText } from '../lib/coach'
import { engine, winPct } from '../lib/engine'
import { hash } from '../lib/ciclos'
import { sanPt, uciLineToSan, type Color } from '../lib/chessutil'
import { useRecords } from '../lib/memory'
import { recordsOf } from '../lib/scan'
import { gainXp, setState, srsReview, useStore, type OwnPuzzle } from '../lib/store'
import type { Report } from '../lib/profile'

export default function OpeningFocus({ color, family }: { color: Color; family: string }) {
  const report = useStore((s) => s.profile.report) as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []).filter((r) => r.color === color && r.family === family), [report, all, color, family])
  const list = useMemo(() => (report?.games ?? []).filter((g) => g.color === color && g.family === family).reverse(), [report, color, family])
  const [found, setFound] = useState<Focus | null | undefined>()
  const base = useMemo(() => (report ? focusOf(repGames({ ...report, games: list }, recs), recs, color) : null), [report, list, recs, color])
  const f = found ?? base
  const [spec, setSpec] = useState<PuzzleSpec | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<boolean | null>(null)
  const [round, setRound] = useState(0)
  const side = color === 'w' ? 'brancas' : 'pretas'
  const head = (
    <div className="page-head"><div>
      <a className="small" href="#/perfil">← Raio-X do perfil</a>
      <h1>{family}</h1>
      <p>Suas partidas de {side} nesta abertura.</p>
    </div></div>
  )
  if (!report || !list.length || !f) return <div>{head}<Coach text={report ? 'Nenhuma partida sua com esta abertura e esta cor no Raio-X atual.' : 'Primeiro preciso das suas partidas.'} /><NextSteps steps={[{ href: '#/perfil', label: 'Ir para o Raio-X' }]} /></div>
  const pts = list.reduce((a, g) => a + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0)
  const id = `abre-${hash(f.fen + color).toString(36)}`
  // sem análise das partidas, o motor percorre a linha mais jogada e acha o primeiro erro
  const search = async () => {
    setErr('')
    setBusy(true)
    try {
      const hit = await firstSlip(f.path, color, async (fen) => {
        const r = await engine.analyse(fen, { depth: 12 })
        return { win: winPct(r.lines[0]), best: r.bestmove ?? undefined }
      })
      setFound(hit ? { kind: 'lance', n: f.n, score: f.score, ...hit } : null)
    } catch {
      setErr('O motor não respondeu. Tente de novo.')
    }
    setBusy(false)
  }
  const start = async () => {
    setErr('')
    setBusy(true)
    try {
      const best = f.best ?? (await engine.analyse(f.fen, { depth: 16 })).bestmove
      if (!best) throw new Error()
      const san = uciLineToSan(f.fen, [best])[0]
      const own: OwnPuzzle = { id, fen: f.fen, best, bestSan: sanPt(san), played: f.san ? sanPt(f.san) : '', loss: Math.round(f.loss ?? 0), gameUrl: f.url || undefined, opening: family, phase: 'abertura', date: Date.now() }
      setState((s) => { s.own = [own, ...s.own.filter((x) => x.id !== id)].slice(0, 120) })
      setDone(null)
      setSpec({ id, fen: f.fen, solution: [best], acceptByEngine: true, title: family, hint: f.san ? `Nas suas partidas você costuma jogar ${sanPt(f.san)}. Procure outra ideia.` : 'O que esta posição pede?', note: `${sanPt(san)} é a escolha do Stockfish aqui.` })
      setRound((r) => r + 1)
    } catch {
      setErr('O motor não respondeu. Tente de novo.')
    }
    setBusy(false)
  }
  return (
    <div>
      {head}
      <div className="col" style={{ gap: 18 }}>
        <div className="grid g3">
          <div className="card flat kpi"><b>{list.length}</b><span>{list.length === 1 ? 'partida' : 'partidas'} no Raio-X</span></div>
          <div className="card flat kpi"><b>{Math.round((100 * pts) / list.length)}%</b><span>de aproveitamento{list.length < 15 ? ' · amostra pequena' : ''}</span></div>
          <div className="card flat kpi"><b>{recs.length}</b><span>{recs.length === 1 ? 'analisada' : 'analisadas'} lance a lance</span></div>
        </div>
        {spec ? (
          <div className="col">
            <PuzzlePlayer key={round} spec={spec} onResult={(ok, r) => {
              setState((s) => { s.srs['own:' + id] = srsReview(s.srs['own:' + id], ok ? (r.hint ? 1 : 2) : 0) })
              if (ok) gainXp(15, 'puzzles')
              setDone(ok)
            }} />
            {done !== null && <><p className="small muted" style={{ margin: 0 }}>A posição entrou na sua revisão e volta no dia certo.</p><NextSteps steps={[{ onClick: () => void start(), label: 'Repetir a posição', icon: 'retry' }, { href: '#/taticas/revisao', label: 'Abrir a revisão' }, { href: '#/treinador/repertorio', label: 'Ver a árvore do repertório' }]} /></>}
          </div>
        ) : (
          <div className="card">
            <h3>{found ? 'O primeiro erro da linha que você mais joga' : f.kind === 'comum' ? 'A linha que você mais joga' : 'O primeiro desvio que se repete'}</h3>
            <div className="spots">
              <div className="spots-board"><Board fen={f.fen} orientation={color} movable="none" /></div>
              <div className="col spots-side">
                <p className="small" style={{ margin: 0 }}>{f.path.length ? lineText(f.path) : 'Posição inicial'}</p>
                <p style={{ margin: 0 }}>{found ? <>Você jogou <b>{sanPt(f.san!)}</b>, que custa {f.loss} pontos de chance de vitória. {f.n === 1 ? 'Passou por aqui 1 partida.' : `Passaram por aqui ${f.n} partidas.`} Avaliação rápida do Stockfish.</> : f.kind === 'lance' ? <>Aqui você joga <b>{sanPt(f.san!)}</b>, que {lossText({ loss: f.loss!, lossN: f.lossN ?? f.n, n: f.n, score: f.score ?? 0 })}</>
                  : f.kind === 'resultado' ? <>Depois de <b>{sanPt(f.san!)}</b> os seus resultados caem: {f.score}% em {f.n} partidas. O lance é aceitável; o problema vem no plano seguinte.</>
                    : <>{found === null ? 'O motor não achou erro claro seu nesta linha.' : 'Nenhum desvio seu se repetiu com amostra suficiente.'} Esta é a última posição pela qual {f.n === 1 ? 'passou 1 partida' : `passaram ${f.n} partidas`} com a sua vez de jogar.</>}</p>
                {!recs.length && <div><p className="small muted">Nenhuma partida desta abertura foi analisada lance a lance. Com a análise dá para ver qual lance custa caro.</p><AnalyseMore /></div>}
                <div className="row">{f.kind === 'comum' && found === undefined && f.path.length > 1
                  ? <button className="btn pri" disabled={busy} onClick={() => void search()}>{busy ? 'Procurando…' : 'Achar o primeiro erro'}</button>
                  : <button className="btn pri" disabled={busy} onClick={() => void start()}>{busy ? 'Preparando…' : 'Treinar esta posição'}</button>}<a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(f.fen)}`}>Analisar</a></div>
                {err && <div className="notice err">{err}</div>}
              </div>
            </div>
          </div>
        )}
        <div><a className="btn ghost" href={'#/taticas/abertura/' + encodeURIComponent(family)}><Icon n="taticas" />Táticas de partidas com esta abertura</a></div>
        {/philidor/i.test(family) && <p className="small" style={{ margin: 0 }}>A Defesa Philidor é esta abertura (1.e4 e5 2.Cf3 d6). A <a href="#/finais/tema/philidor">posição de Philidor</a>, do final de torres, é outro assunto.</p>}
        <div className="card">
          <h3>Partidas</h3>
          <ul className="plan">{list.slice(0, 20).map((g) => (
            <li key={g.site + g.id}><a href={`#/analise/sessao/${g.color}`} onClick={(e) => { e.preventDefault(); openGame(g) }}>
              <span className="grow"><b>{g.opp}</b><span className="small muted">{new Date(g.date).toLocaleDateString('pt-BR')} · {Math.ceil(g.moves.length / 2)} lances</span></span>
              <span className={'tag ' + (g.result === 'win' ? 'ok' : g.result === 'loss' ? 'bad' : '')}>{g.result === 'win' ? 'Vitória' : g.result === 'loss' ? 'Derrota' : 'Empate'}</span>
            </a></li>
          ))}</ul>
        </div>
      </div>
    </div>
  )
}
