import { useMemo, useState } from 'react'
import Spots from './Spots'
import Coach from '../../components/Coach'
import { threatReport, structureReport, tradeReport, criticalReport, tradeName, pctOf, br, THREATS, DEFENCES, type Spot } from '../../lib/coach'
import { sanPt, uciLineToSan } from '../../lib/chessutil'
import { flipped } from '../../lib/explain'
import { safeChess } from '../../lib/chessutil'
import { fenAt } from './Spots'
import { formationReport } from '../../lib/formations'
import { tradeFactRows } from '../../lib/habits'
import type { GameRecord } from '../../lib/record'

const Kpi = ({ v, t }: { v: React.ReactNode; t: string }) => <div className="card flat kpi"><b>{v}</b><span>{t}</span></div>
/** Abaixo disso a tela avisa que a amostra é pequena. */
const FEW = 8
const Few = ({ n }: { n: number }) => (n < FEW ? <span className="tag" title="Poucos casos: leia como indício">amostra pequena</span> : null)

export function Threats({ recs }: { recs: GameRecord[] }) {
  const r = useMemo(() => threatReport(recs), [recs])
  const [tab, setTab] = useState<'ignorada' | 'mal'>('ignorada')
  if (!r.total) return <p className="muted">Nenhuma ameaça registrada nas partidas analisadas.</p>
  const note = (s: Spot) => {
    const fen = flipped(safeChess(fenAt(s.game, s.move.ply))).fen()
    const san = uciLineToSan(fen, [s.move.threat!.uci])[0]
    return `${THREATS[s.move.threat!.k]}: o adversário já ameaçava ${san ? sanPt(san) : 'isso'}.`
  }
  return (
    <div className="col" style={{ gap: 18 }}>
      <p className="small muted" style={{ margin: 0 }}>Ameaça é o que o adversário faria se você passasse a vez, e só conta quando o motor confirma mate ou perda de material.</p>
      <div className="grid g4 kpis">
        <Kpi v={r.total} t="ameaças que você enfrentou" />
        <Kpi v={`${pctOf(r.ok, r.total)}%`} t="resolvidas" />
        <Kpi v={r.ignored.length} t="ignoradas: ele executou a ameaça" />
        <Kpi v={r.wrong.length} t="mal respondidas: surgiu outro problema" />
      </div>
      <div className="grid g2">
        <div className="card">
          <h3>Por tipo de ameaça</h3>
          <table className="tbl"><thead><tr><th>Ameaça</th><th>Vezes</th><th>Ignoradas</th><th>Mal respondidas</th></tr></thead><tbody>
            {r.kinds.map((k) => <tr key={k.k}><td>{THREATS[k.k]}</td><td>{k.n}</td><td>{k.ignored}</td><td>{k.wrong}</td></tr>)}
          </tbody></table>
        </div>
        <div className="card">
          <h3>A defesa que você deixou passar</h3>
          <p className="small muted">O que o melhor lance fazia quando você falhou.</p>
          <table className="tbl"><tbody>{r.defences.map((d) => <tr key={d.d}><td>{DEFENCES[d.d]}</td><td>{d.n}</td></tr>)}</tbody></table>
        </div>
      </div>
      <div className="card">
        <div className="tabs mb" style={{ display: 'inline-flex' }}>
          <button className={tab === 'ignorada' ? 'on' : ''} aria-pressed={tab === 'ignorada'} onClick={() => setTab('ignorada')}>Ignoradas</button>
          <button className={tab === 'mal' ? 'on' : ''} aria-pressed={tab === 'mal'} onClick={() => setTab('mal')}>Mal respondidas</button>
        </div>
        <Spots key={tab} list={tab === 'mal' ? r.wrong : r.ignored} note={note} />
      </div>
    </div>
  )
}

export function Structures({ recs }: { recs: GameRecord[] }) {
  const r = useMemo(() => structureReport(recs), [recs])
  const solid = r.rows.filter((x) => x.games >= FEW)
  const worst = [...solid].sort((a, b) => b.loss - a.loss)[0]
  return (
    <div className="col" style={{ gap: 18 }}>
      {worst && worst.loss > r.overall * 1.15
        ? <Coach tone="pensar" text={`Você perde mais com "${worst.label.toLowerCase()}": ${br(worst.loss)} pontos por lance, contra ${br(r.overall)} no geral. ${worst.tip}`} />
        : <Coach text={solid.length ? 'Nenhuma estrutura se destaca como ponto fraco nas partidas analisadas.' : 'Ainda há poucas partidas por estrutura. Os números abaixo são indícios.'} />}
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="tbl">
          <thead><tr><th>Estrutura</th><th>Partidas</th><th>Aproveit.</th><th>Pontos perdidos por lance</th><th>Erros a cada 100 lances</th><th /></tr></thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={x.id}>
                <td><b>{x.label}</b><div className="tiny muted" style={{ maxWidth: 420 }}>{x.tip}</div></td>
                <td>{x.games}</td><td>{x.score}%</td>
                <td style={{ color: x.games < FEW ? undefined : x.loss > r.overall * 1.15 ? 'var(--bad)' : x.loss < r.overall * 0.85 ? 'var(--ok)' : undefined }}>{br(x.loss)}</td>
                <td>{br(x.errors)}</td><td><Few n={x.games} /></td>
              </tr>
            ))}
            <tr><td><b>Todas as partidas</b></td><td>{recs.length}</td><td>{r.score}%</td><td>{br(r.overall)}</td><td /><td /></tr>
          </tbody>
        </table>
      </div>
      <Formations recs={recs} />
      <p className="tiny muted">Conta a partida em que a estrutura durou pelo menos 5 lances seus depois da abertura. Aproveitamento depende também do adversário; os pontos perdidos por lance medem melhor o seu jogo.</p>
    </div>
  )
}

function Formations({ recs }: { recs: GameRecord[] }) {
  const rows = useMemo(() => formationReport(recs), [recs])
  if (!rows.length) return null
  return (
    <div className="card">
      <h3>Formações com nome</h3>
      <p className="small muted">Reconhecidas pelos peões, venham da abertura que vierem, quando duram pelo menos 4 lances seus.</p>
      <ul className="hang-list">
        {rows.map((r) => {
          const me = r.side === 'a' ? r.f.a : r.f.b
          const him = r.side === 'a' ? r.f.b : r.f.a
          return (
            <li key={r.f.id + r.side}>
              <b>{r.f.label}</b> <Few n={r.games} />
              <span className="meta">{r.games} {r.games === 1 ? 'partida' : 'partidas'} como {me.who} · aproveitamento {r.score}% · {br(r.loss)} pontos perdidos por lance</span>
              <details><summary className="small">Planos dos dois lados</summary>
                <p className="small" style={{ margin: '6px 0' }}><b>Você:</b> {me.plan.join(' ')}</p>
                <p className="small" style={{ margin: '6px 0' }}><b>Adversário:</b> {him.plan.join(' ')}</p>
              </details>
              {r.example && <a className="small" href={`#/analise/fen/${encodeURIComponent(fenAt(r.example.game, r.example.move.ply))}`}>Ver um exemplo seu</a>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function Trades({ recs }: { recs: GameRecord[] }) {
  const r = useMemo(() => tradeReport(recs), [recs])
  const facts = useMemo(() => tradeFactRows(recs), [recs])
  const [sel, setSel] = useState<string | null>(null)
  if (!r.total && !r.avoided) return <p className="muted">Nenhuma troca registrada nas partidas analisadas.</p>
  const row = r.rows.find((x) => x.t === sel) ?? [...r.rows].sort((a, b) => b.bad.length + b.avoided.length - a.bad.length - a.avoided.length)[0]
  return (
    <div className="col" style={{ gap: 18 }}>
      <p className="small muted" style={{ margin: 0 }}>Só entram as trocas que você decidiu fazer. Retomar uma peça não conta.</p>
      <div className="grid g4 kpis">
        <Kpi v={r.total} t="trocas iniciadas por você" />
        <Kpi v={`${pctOf(r.good, r.total)}%`} t="boas (quase sem custo)" />
        <Kpi v={`${pctOf(r.bad, r.total)}%`} t="ruins (custaram 5 pontos ou mais)" />
        <Kpi v={r.avoided} t="trocas boas que você não fez" />
      </div>
      <div className="grid g2">
        <div className="card" style={{ overflowX: 'auto' }}>
          <h3>Por tipo de troca</h3>
          <table className="tbl"><thead><tr><th>Troca</th><th>Feitas</th><th>Boas</th><th>Ruins</th><th>Evitadas</th><th /></tr></thead><tbody>
            {r.rows.slice(0, 12).map((x) => (
              <tr key={x.t}>
                <td>{tradeName(x.t)}</td><td>{x.n}</td><td>{x.good}</td><td>{x.bad.length}</td><td>{x.avoided.length}</td>
                <td>{x.bad.length + x.avoided.length > 0 && <button className="btn sm" aria-pressed={row?.t === x.t} onClick={() => setSel(x.t)}>ver</button>}</td>
              </tr>
            ))}
          </tbody></table>
        </div>
        <div className="card">
          <h3>Por situação</h3>
          <table className="tbl"><thead><tr><th>Quando trocou</th><th>Trocas</th><th>Ruins</th></tr></thead><tbody>
            {facts.map((w) => <tr key={w.label}><td>{w.label}</td><td>{w.n}</td><td>{pctOf(w.bad, w.n)}% <Few n={w.n} /></td></tr>)}
            {r.when.map((w) => <tr key={w.label}><td>{w.label}</td><td>{w.n}</td><td>{pctOf(w.bad, w.n)}% <Few n={w.n} /></td></tr>)}
          </tbody></table>
          <p className="tiny muted mt">Regra prática: com material a mais, trocar peças ajuda. Com material a menos, costuma ajudar o adversário.</p>
        </div>
      </div>
      {row && row.bad.length + row.avoided.length > 0 && (
        <div className="card">
          <h3>{tradeName(row.t)}: o que custou pontos</h3>
          <Spots key={row.t} list={[...row.bad, ...row.avoided]} note={(s) => (s.move.avoided ? 'Aqui a troca era o melhor lance e você jogou outra coisa.' : 'Aqui a troca piorou sua posição.')} />
        </div>
      )}
    </div>
  )
}

export function Critical({ recs }: { recs: GameRecord[] }) {
  const r = useMemo(() => criticalReport(recs), [recs])
  if (!r.total) return <p className="muted">Nenhuma posição crítica registrada ainda.</p>
  const pace = r.ratio < 1.2 ? 'Você gasta quase o mesmo tempo nas posições críticas e nas comuns.' : `Nas posições críticas você pensa ${br(r.ratio)} vezes o tempo dos outros lances.`
  const both = r.fast.n >= 5 && r.slow.n >= 5
  const text = r.timed < FEW ? 'Ainda há poucas decisões críticas com relógio registrado.'
    : both && r.fast.miss > r.slow.miss + 8 ? `${pace} Quando decide rápido, erra mais: ${r.fast.miss}% contra ${r.slow.miss}%. Pare e confira xeques, capturas e ameaças.`
      : both && r.slow.miss > r.fast.miss + 8 ? `${pace} As que você pensou mais foram as que mais errou (${r.slow.miss}% contra ${r.fast.miss}%). Isso costuma indicar posições difíceis, não pressa: o teste de cálculo ajuda a achar a causa.`
        : pace
  return (
    <div className="col" style={{ gap: 18 }}>
      <p className="small muted" style={{ margin: 0 }}>Posição crítica: a partida ainda em jogo e o melhor lance vale pelo menos 10 pontos a mais que o segundo. Retomadas não contam.</p>
      <Coach tone="pensar" text={text} />
      <div className="grid g4 kpis">
        <Kpi v={r.total} t="posições críticas" />
        <Kpi v={`${r.missRate}%`} t="terminaram em erro" />
        {r.timed > 0 && <Kpi v={`${br(r.avgCrit)}%`} t="do tempo inicial, em média, nas críticas" />}
        {r.timed > 0 && <Kpi v={`${br(r.avgRest)}%`} t="do tempo inicial nos outros lances" />}
      </div>
      {r.timed > 0 && (
        <div className="card">
          <h3>Decisões rápidas e pensadas</h3>
          <table className="tbl"><thead><tr><th>Decisão crítica</th><th>Vezes</th><th>Erro</th></tr></thead><tbody>
            <tr><td>Rápida (menos que a sua média)</td><td>{r.fast.n} <Few n={r.fast.n} /></td><td>{r.fast.miss}%</td></tr>
            <tr><td>Pensada (a sua média ou mais)</td><td>{r.slow.n} <Few n={r.slow.n} /></td><td>{r.slow.miss}%</td></tr>
          </tbody></table>
          <p className="tiny muted mt">Posições difíceis tomam mais tempo e também geram mais erros, então a tabela não prova que pensar mais ajuda ou atrapalha.</p>
        </div>
      )}
      <div className="card">
        <h3>Que tipo de decisão era</h3>
        <table className="tbl"><thead><tr><th>Situação</th><th>Vezes</th><th>Erro</th></tr></thead><tbody>{r.kinds.map((k) => <tr key={k.label}><td>{k.label}</td><td>{k.n} <Few n={k.n} /></td><td>{k.n ? `${k.miss}%` : '—'}</td></tr>)}</tbody></table>
      </div>
      <div className="card"><h3>Críticas que você errou</h3><Spots list={r.missed} /></div>
      {r.hits.length > 0 && <details className="card share"><summary>Críticas que você acertou ({r.hits.length})</summary><div className="mt"><Spots list={r.hits} /></div></details>}
    </div>
  )
}
