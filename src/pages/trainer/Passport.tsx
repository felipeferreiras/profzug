/** Passaporte de competências: estado, provas de cada estado e próximo passo. */
import { useMemo, useState } from 'react'
import Coach from '../../components/Coach'
import { br } from '../../lib/coach'
import { COMPS, KINDS, LEVELS, MEANS, MOVE_NEED, ORDER, TAXONOMIA, effect, firstTraining, passport, type Area, type Entry, type Level } from '../../lib/passaporte'
import { TC_PT } from '../../lib/profile'
import { DEPTH, RECORD_V, type GameRecord } from '../../lib/record'
import { useStore } from '../../lib/store'

const AREAS = [...new Set(COMPS.map((c) => c.area))]
const RUNGS: Level[] = ['diagnosticada', 'compreendida', 'praticada', 'dominada', 'consolidada']
const mark = (ok: boolean | null) => (ok ? 'Sim' : ok === false ? 'Falhou' : 'Em observação')

function Card({ e }: { e: Entry }) {
  const at = RUNGS.indexOf(e.level)
  const names = e.comp.req.map((r) => COMPS.find((c) => c.id === r)!.name)
  return (
    <article className="card col" style={{ gap: 10 }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3 style={{ margin: 0 }}>{e.comp.name}</h3>
        <span className={'tag' + (at >= 3 ? ' ok' : '')}>{LEVELS[e.level]}</span>
      </div>
      <div className="rungs" aria-hidden="true">{RUNGS.map((r, i) => <i key={r} className={i <= at ? 'on' : ''} />)}</div>
      <p className="small muted" style={{ margin: 0 }}>{e.comp.what}</p>
      {e.proofs.length ? (
        <details>
          <summary className="small">De onde vem este estado</summary>
          <ul className="small" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
            {e.proofs.map((p) => <li key={p.text} style={{ margin: '4px 0' }}><b>{KINDS[p.kind]}:</b> {p.href ? <a href={p.href}>{p.text}</a> : p.text} <span className="muted">{p.kind === 'partidas' ? '' : mark(p.ok) + '. '}{p.small && 'Amostra pequena. '}{p.at ? new Date(p.at).toLocaleDateString('pt-BR') : ''}</span></li>)}
          </ul>
          {names.length > 0 && <p className="tiny muted" style={{ margin: '8px 0 0' }}>Vem depois de: {names.join(' e ').toLowerCase()}.</p>}
        </details>
      ) : null}
      <p className="small" style={{ margin: 'auto 0 0' }}><a className="btn sm" href={e.next.href}>{e.next.label}</a><span className="muted" style={{ display: 'block', marginTop: 6 }}>{e.next.why}</span></p>
    </article>
  )
}

function Effect({ recs }: { recs: GameRecord[] }) {
  const s = useStore((x) => x)
  const since = firstTraining(s)
  const rows = useMemo(() => (since ? effect(recs, since) : []), [recs, since])
  if (!since || !rows.length) return null
  const SAY = { poucas: `Faltam lances: são precisos ${MOVE_NEED} de cada lado.`, caiu: 'Caiu mais do que o acaso costuma explicar.', subiu: 'Subiu mais do que o acaso costuma explicar.', igual: 'Sem diferença clara.' }
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <h3>O treino chegou às partidas?</h3>
      <p className="small muted" style={{ marginTop: 0 }}>Erros a cada 100 decisões, antes e depois do seu primeiro treino, em {new Date(since).toLocaleDateString('pt-BR')}. Cada ritmo é comparado só com ele mesmo.</p>
      <table className="tbl"><thead><tr><th>Ritmo</th><th>Antes</th><th>Depois</th><th>Leitura</th></tr></thead><tbody>
        {rows.map((r) => <tr key={r.tc}><td>{TC_PT[r.tc] ?? r.tc}</td>{[r.before, r.after].map((x, i) => <td key={i}>{x.n ? <>{br(x.rate)}<div className="tiny muted">{x.errs} em {x.n} lances, {x.games} {x.games === 1 ? 'partida' : 'partidas'}</div></> : <span className="muted">sem partidas</span>}</td>)}<td className="small">{SAY[r.status]}</td></tr>)}
      </tbody></table>
      <p className="tiny muted" style={{ marginBottom: 0 }}>Conta a decisão tomada com a partida ainda em jogo, e é erro o lance que custa 10 pontos ou mais de chance de vitória. Análise do Stockfish 18, profundidade {DEPTH}, versão {RECORD_V} do registro. A queda não prova que o treino foi a causa: adversários, cansaço e sorte também mudam.</p>
    </div>
  )
}

export default function Passport({ recs }: { recs: GameRecord[] }) {
  const s = useStore((x) => x)
  const [area, setArea] = useState<Area | ''>('')
  const [lv, setLv] = useState<Level | ''>('')
  const all = useMemo(() => passport(s, recs), [s, recs])
  const list = all.filter((e) => (!area || e.comp.area === area) && (!lv || e.level === lv))
  // o que falhou vem primeiro; depois, o que as partidas já mostraram e ainda não foi treinado
  const top = all.find((e) => e.level === 'reforco') ?? all.find((e) => e.level === 'diagnosticada') ?? all.find((e) => e.level === 'sem')
  return (
    <div className="col" style={{ gap: 18 }}>
      <Coach text={top ? `Sugestão de agora: ${top.comp.name}. ${top.next.why}` : 'Nada falhou e tudo já foi treinado. Siga o plano do dia.'} />
      <div className="row">
        <label className="small">Área <select className="input" value={area} onChange={(e) => setArea(e.target.value as Area | '')}><option value="">Todas</option>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
        <label className="small">Estado <select className="input" value={lv} onChange={(e) => setLv(e.target.value as Level | '')}><option value="">Todos</option>{ORDER.map((l) => <option key={l} value={l}>{LEVELS[l]} ({all.filter((e) => e.level === l).length})</option>)}</select></label>
      </div>
      {list.length ? <div className="grid g3">{list.map((e) => <Card key={e.comp.id} e={e} />)}</div> : <p className="muted">Nenhuma competência com esses filtros.</p>}
      <Effect recs={recs} />
      <details className="card">
        <summary>O que significa cada estado</summary>
        <ul className="small" style={{ paddingLeft: 18, marginBottom: 0 }}>{[...ORDER.slice(1), ORDER[0]].map((l) => <li key={l}><b>{LEVELS[l]}:</b> {MEANS[l]}</li>)}</ul>
        <p className="tiny muted" style={{ marginBottom: 0 }}>Os estados não são rating e não se somam. Onde não existe prova no site, como em gestão do tempo, a competência para em “Diagnosticada” em vez de fingir domínio. Versão {TAXONOMIA} da lista de competências.</p>
      </details>
    </div>
  )
}
