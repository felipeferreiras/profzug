import { useMemo, useState } from 'react'
import Coach from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import PlayOut from '../../components/PlayOut'
import { Icon } from '../../components/Icon'
import Spots, { fenAt } from './Spots'
import { advantageReport, WIN, HOLD, type Episode } from '../../lib/advantage'
import { pctOf } from '../../lib/coach'
import { wilson } from '../../lib/stats'
import { setState, gainXp } from '../../lib/store'
import type { GameRecord } from '../../lib/record'

const day = (t: number) => new Date(t).toLocaleDateString('pt-BR')
export default function Advantage({ recs, start }: { recs: GameRecord[]; start?: string }) {
  const r = useMemo(() => advantageReport(recs), [recs])
  const [tab, setTab] = useState<'ganhas' | 'piores'>(start === 'piores' ? 'piores' : 'ganhas')
  if (start === 'piores' && !r.saves.length) return <><Coach text={`Ainda não há posições piores para treinar: nenhuma das ${recs.length} partidas analisadas teve uma desvantagem clara e duradoura. Analise mais partidas ou treine defesa com posições do banco.`} /><NextSteps steps={[{ href: '#/taticas/tema/defesa', label: 'Defender posições difíceis' }, { href: '#/treinador/vantagens', label: 'Ver as vantagens' }]} /></>
  if (!r.wins.length && !r.saves.length) return <p className="muted">Nenhuma partida com vantagem ou desvantagem clara e duradoura ainda.</p>
  const ci = wilson(r.converted, r.wins.length)
  const list = (tab === 'ganhas' ? r.wasted : r.saves).slice().sort((a, b) => b.game.date - a.game.date)
  const turns = r.wasted.flatMap((e) => (e.turn ? [e.turn] : []))
  return (
    <div className="col" style={{ gap: 18 }}>
      <p className="small muted" style={{ margin: 0 }}>Vantagem clara: {WIN}% ou mais de chance de vitória por {HOLD} lances seus seguidos. Cada partida conta uma vez.</p>
      {r.causes[0] && <Coach tone="pensar" text={`Quando você deixa escapar uma vantagem, o motivo mais comum é: ${r.causes[0][0].toLowerCase()} (${r.causes[0][1]} de ${r.wasted.length}).`} />}
      <div className="grid g4 kpis">
        <div className="card flat kpi"><b>{r.wins.length}</b><span>partidas com vantagem clara</span></div>
        <div className="card flat kpi"><b>{r.wins.length ? `${pctOf(r.converted, r.wins.length)}%` : '—'}</b><span>vencidas{r.wins.length > 0 && ` (provável: ${ci[0]}% a ${ci[1]}%)`}</span></div>
        <div className="card flat kpi"><b>{r.saves.length}</b><span>partidas em desvantagem clara</span></div>
        <div className="card flat kpi"><b>{r.saves.length ? `${pctOf(r.saved, r.saves.length)}%` : '—'}</b><span>salvas com empate ou vitória</span></div>
      </div>
      {r.causes.length > 0 && (
        <div className="card">
          <h3>O que mudou as partidas ganhas</h3>
          <table className="tbl"><thead><tr><th>Motivo no lance que virou</th><th>Partidas</th></tr></thead><tbody>{r.causes.map(([c, n]) => <tr key={c}><td>{c}</td><td>{n}</td></tr>)}</tbody></table>
        </div>
      )}
      <div className="card">
        <div className="tabs mb" style={{ display: 'inline-flex' }}>
          <button className={tab === 'ganhas' ? 'on' : ''} aria-pressed={tab === 'ganhas'} onClick={() => setTab('ganhas')}>Vantagens perdidas ({r.wasted.length})</button>
          <button className={tab === 'piores' ? 'on' : ''} aria-pressed={tab === 'piores'} onClick={() => setTab('piores')}>Posições inferiores ({r.saves.length})</button>
        </div>
        {!list.length ? <p className="small muted">Nenhuma até agora.</p> : (
          <ul className="plan">{list.slice(0, 12).map((e: Episode) => (
            <li key={e.game.key}><a href={`#/treinador/jogar/${encodeURIComponent(e.game.key)}/${e.from.ply}`}>
              <Icon n="retry" /><span className="grow"><b>{e.game.family}</b><span className="small muted">{day(e.game.date)} · lance {Math.ceil(e.from.ply / 2)} · {Math.round(e.from.wp)}% · {e.game.result === 'win' ? 'venceu' : e.game.result === 'draw' ? 'empatou' : 'perdeu'}</span></span><span className="small">{tab === 'ganhas' ? 'Converter agora' : 'Resistir agora'}</span>
            </a></li>
          ))}</ul>
        )}
      </div>
      {turns.length > 0 && <div className="card"><h3>O lance em que a vantagem escapou</h3><Spots list={turns} /></div>}
    </div>
  )
}

/** Retomar uma posição da própria partida contra o motor. */
export function Replay({ recs, args }: { recs: GameRecord[]; args: string[] }) {
  const g = recs.find((r) => r.key === decodeURIComponent(args[0] ?? ''))
  const m = g?.my.find((x) => x.ply === Number(args[1]))
  if (!g || !m) return <p className="muted">Não encontrei essa partida entre as analisadas.</p>
  const goal = m.wp >= 50 ? 'converter' : 'resistir'
  return (
    <div className="col">
      <p className="small muted" style={{ margin: 0 }}>{g.family} · {day(g.date)} · você de {g.color === 'w' ? 'brancas' : 'pretas'}</p>
      <PlayOut key={g.key + m.ply} fen={fenAt(g, m.ply)} me={g.color} goal={goal} onDone={(ok) => {
        setState((s) => {
          const v = (s.labs[goal] ??= { ok: 0, total: 0, level: 1 })
          v.total++
          if (ok) v.ok++
        })
        if (ok) gainXp(20, 'endgame')
      }} />
    </div>
  )
}
