import { useMemo, useState } from 'react'
import Coach from '../../components/Coach'
import base from '../../data/referencia.json'
import { metrics, METRICS, MIN_N, br, closest, separates, type Band } from '../../lib/coach'
import type { GameRecord } from '../../lib/record'

type Tc = 'blitz' | 'rapid'
const BASE = base as unknown as { when: string; tc: Record<Tc, Band[]> }
const TC: Record<Tc, string> = { blitz: 'Blitz', rapid: 'Rápida' }
const name = (b: Band) => `${b.min} a ${b.max}`

export default function Compare({ recs }: { recs: GameRecord[] }) {
  const count = (t: Tc) => recs.filter((r) => r.tc === t).length
  const [tc, setTc] = useState<Tc>(count('rapid') > count('blitz') ? 'rapid' : 'blitz')
  const mine = useMemo(() => recs.filter((r) => r.tc === tc), [recs, tc])
  const m = useMemo(() => metrics(mine), [mine])
  const bands = BASE.tc[tc]
  const last = mine[mine.length - 1]
  const chesscom = mine.filter((r) => r.site === 'chesscom').length > mine.length / 2
  const rating = last?.myRating ?? 0
  const home = bands.find((b) => rating >= b.min && rating < b.max) ?? (rating < bands[0].min ? bands[0] : bands[bands.length - 1])
  const outside = !!last && (rating < bands[0].min || rating >= bands[bands.length - 1].max)
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="tabs" style={{ alignSelf: 'flex-start' }}>{(['blitz', 'rapid'] as const).map((t) => <button key={t} className={tc === t ? 'on' : ''} aria-pressed={tc === t} onClick={() => setTc(t)}>{TC[t]} ({count(t)})</button>)}</div>
      {!mine.length ? <p className="muted">Nenhuma partida de {TC[tc].toLowerCase()} analisada ainda.</p> : (
        <>
          <Coach tone="pensar" text={<>Seu rating mais recente nesse ritmo é {rating}; comparo com a faixa <b>{name(home)}</b>.{outside && ' Seu rating está fora da base, então uso a faixa mais próxima.'}{chesscom && ' Atenção: a base é do Lichess, e os ratings do Chess.com não são equivalentes. Olhe mais a coluna “joga como”.'}</>} />
          <div className="card" style={{ overflowX: 'auto' }}>
            <table className="tbl">
              <thead><tr><th>Habilidade</th><th>Você</th><th>Faixa {name(home)}</th><th>Joga como</th></tr></thead>
              <tbody>
                {METRICS.map((x) => {
                  const v = m[x.id]
                  const ref = home.m[x.id]
                  const enough = v.n >= MIN_N[x.id]
                  const better = x.low ? v.v < ref.v * 0.9 : v.v > ref.v * 1.05
                  const worse = x.low ? v.v > ref.v * 1.1 : v.v < ref.v * 0.95
                  return (
                    <tr key={x.id}>
                      <td><b>{x.label}</b><div className="tiny muted">{x.unit}</div></td>
                      <td style={{ color: !enough ? 'var(--muted)' : better ? 'var(--ok)' : worse ? 'var(--bad)' : undefined }}>{v.n ? br(v.v) : '—'}</td>
                      <td>{br(ref.v)}</td>
                      <td>{!separates(bands, x.id, x.low) ? <span className="small muted">a base não separa as faixas</span> : enough ? name(closest(bands, x.id, v.v)) : <span className="small muted">faltam dados</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <details className="card share">
        <summary>De onde vêm os números</summary>
        <p className="small mt">Partidas públicas de torneios do Lichess, coletadas em {BASE.when} e analisadas pelo mesmo motor e na mesma profundidade das suas. Só ficaram as médias, sem nomes. É uma base inicial: diferenças pequenas entre faixas vizinhas podem ser acaso.</p>
        <p className="small muted">{(['blitz', 'rapid'] as const).map((t) => `${TC[t]}: ${BASE.tc[t].map((b) => `${name(b)} (${b.games})`).join(', ')}`).join('. ')}.</p>
      </details>
    </div>
  )
}
