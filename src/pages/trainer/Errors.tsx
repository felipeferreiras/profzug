import { useMemo, useState } from 'react'
import Coach from '../../components/Coach'
import Spots from './Spots'
import { Icon } from '../../components/Icon'
import { patterns, br, PATTERNS, NEED, type Learning, type Pattern } from '../../lib/coach'
import { evidenceOf, labelRows, GROUPS, type Evidence } from '../../lib/evidence'
import { masteryOf, nextAction, STAGES, FRESH_NEED, type Mastery } from '../../lib/mastery'
import { useStore } from '../../lib/store'
import type { GameRecord } from '../../lib/record'

const day = (t: number) => new Date(t).toLocaleDateString('pt-BR')
export function Memory({ l }: { l: Learning }) {
  const rate = <>antes {br(l.before.rate)} a cada 100 lances, depois {br(l.after.rate)}</>
  switch (l.status) {
    case 'sem-treino': return null
    case 'aguardando': return <p className="small muted" style={{ margin: 0 }}>Treinado desde {day(l.since!)}. {l.before.games ? <>Preciso de {NEED} partidas jogadas depois disso para comparar: {l.after.games} até agora.</> : 'Sem partidas de antes do treino para comparar.'}</p>
    case 'zerou': case 'caiu': return <p className="small li-ic" style={{ margin: 0 }}><Icon n="check" className="ok" /><span><b>{l.status === 'zerou' ? 'Não aconteceu mais' : 'Está caindo'}</b> desde o treino: {rate}, em {l.after.games} partidas.</span></p>
    case 'subiu': return <p className="small li-ic" style={{ margin: 0 }}><Icon n="alerta" className="warn" /><span><b>Aumentou</b> mesmo com o treino: {rate}, em {l.after.games} partidas. Vale mudar o tipo de exercício.</span></p>
    default: return <p className="small li-ic" style={{ margin: 0 }}><Icon n="revisao" /><span><b>Continua acontecendo</b>, sem mudança clara: {rate}, em {l.after.games} partidas.</span></p>
  }
}

const TREND = { subindo: 'ficando mais frequente', caindo: 'ficando menos frequente', estável: 'sem mudança clara de frequência' }
function Proof({ e }: { e: Evidence }) {
  return (
    <p className="small" style={{ marginBottom: 6 }}>
      <b>{e.n}</b> {e.n === 1 ? 'vez' : 'vezes'}, em {e.games} de {e.total} partidas ({e.share}%; intervalo provável de {e.ci[0]}% a {e.ci[1]}%). Custa em média {e.cost} pontos de chance de vitória.
      {' '}Última vez em {day(e.last)}{e.trend && <>, {TREND[e.trend]}</>}. <span className="muted">Confiança {e.trust}.</span>
    </p>
  )
}

/** As quatro provas, da mais fácil à que importa. */
export function Ladder({ m }: { m: Mastery }) {
  const f = m.fresh
  const okFresh = f.total >= FRESH_NEED && f.ok / f.total >= 0.7
  const moved = m.learn.status === 'caiu' || m.learn.status === 'zerou'
  const steps: [string, string, boolean][] = [
    ['Corrigir', `${m.corrected.ok} de ${m.corrected.need} posições suas`, m.corrected.ok >= m.corrected.need],
    ['Reter', `${m.kept.ok} de ${m.kept.need} lembradas após 1 dia ou mais`, m.kept.ok >= m.kept.need],
    ['Generalizar', f.total ? `${f.ok} de ${f.total} posições inéditas` : `${FRESH_NEED} posições inéditas, com 70% de acerto`, okFresh],
    ['Transferir', m.learn.status === 'sem-treino' ? 'comparação com partidas novas' : m.learn.status === 'aguardando' ? `${m.learn.after.games} de ${NEED} partidas novas` : moved ? 'erro caiu nas partidas' : 'sem queda clara nas partidas', moved],
  ]
  return <ol className="ladder">{steps.map(([t, d, ok]) => <li key={t} className={ok ? 'ok' : ''}><b>{ok && <Icon n="check" size={14} />}{t}</b><span>{d}</span></li>)}</ol>
}

export function useMastery(p: Pick<Pattern, 'id' | 'spots'>, recs: GameRecord[]): Mastery {
  const logs = useStore((s) => s.training)
  const srs = useStore((s) => s.srs)
  return useMemo(() => masteryOf(p, recs, logs, srs), [p, recs, logs, srs])
}

function Row({ p, recs, first }: { p: Pattern; recs: GameRecord[]; first: boolean }) {
  const m = useMastery(p, recs)
  const act = nextAction(p, m)
  const e = useMemo(() => evidenceOf(p.spots, recs), [p, recs])
  return (
    <article className={'card pattern' + (first ? ' hl' : '')}>
      <div className="grow">
        <div className="row" style={{ marginBottom: 6 }}><h3 style={{ margin: 0 }}>{PATTERNS[p.id].label}</h3><span className={'tag' + (m.stage === 'consolidado' ? ' ok' : m.stage === 'reincidente' ? ' bad' : '')}>{STAGES[m.stage]}</span></div>
        <Proof e={e} />
        {p.when.length > 0 && <p className="small muted" style={{ marginBottom: 6 }}>{p.when.join('; ')}.</p>}
        <Ladder m={m} />
        <Memory l={m.learn} />
      </div>
      <div className="row pattern-act">
        {act && <a className={'btn' + (first ? ' pri' : '')} href={act.href}>{act.label}</a>}
        <a className="btn ghost" href={'#/treinador/padrao/' + p.id}>Ver posições</a>
      </div>
    </article>
  )
}
function Gone({ id, recs }: { id: string; recs: GameRecord[] }) {
  const p = useMemo(() => ({ id, spots: [] }), [id])
  const m = useMastery(p, recs)
  return <article className="card"><h3>{PATTERNS[id].label}</h3><p className="small muted">Não se repete mais em três partidas.</p><Memory l={m.learn} /></article>
}

export default function Errors({ recs }: { recs: GameRecord[] }) {
  const logs = useStore((s) => s.training)
  const list = useMemo(() => patterns(recs), [recs])
  // erro treinado que sumiu das partidas também precisa aparecer: é a prova de que funcionou
  const gone = [...new Set(logs.map((l) => l.p))].filter((id) => PATTERNS[id] && !list.some((p) => p.id === id))
  return (
    <div className="col" style={{ gap: 12 }}>
      {!list.length && !gone.length && <Coach text={recs.length < 10 ? 'Ainda não há erro repetido em 3 partidas diferentes. Analise mais partidas para eu procurar padrões.' : 'Nenhum erro se repetiu em 3 partidas diferentes. Continue analisando as novas.'} />}
      {list.map((p, i) => <Row key={p.id} p={p} recs={recs} first={i === 0} />)}
      {gone.map((id) => <Gone key={id} id={id} recs={recs} />)}
      <Labels recs={recs} />
    </div>
  )
}

/** Todos os rótulos: um erro pode ter vários. */
function Labels({ recs }: { recs: GameRecord[] }) {
  const rows = useMemo(() => labelRows(recs), [recs])
  const [sel, setSel] = useState<string | null>(null)
  const cur = rows.find((r) => r.id === sel)
  if (!rows.length) return null
  return (
    <div className="card">
      <h3>O que havia em cada erro</h3>
      <p className="small muted">Um mesmo erro pode ter mais de um rótulo, então a soma passa do total. Toque em um para ver as posições.</p>
      <div className="grid g2">
        {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((g) => {
          const l = rows.filter((r) => r.group === g)
          return l.length > 0 && (
            <div key={g}>
              <h4>{GROUPS[g]}</h4>
              <div className="row" style={{ gap: 8 }}>{l.map((r) => <button key={r.id} className={'theme-chip' + (sel === r.id ? ' on' : '')} aria-pressed={sel === r.id} onClick={() => setSel(sel === r.id ? null : r.id)}>{r.label} · {r.spots.length}</button>)}</div>
            </div>
          )
        })}
      </div>
      {cur && <div className="mt"><Proof e={evidenceOf(cur.spots, recs)} /><Spots key={cur.id} list={cur.spots} /></div>}
      <details className="small mt"><summary>Como isto é calculado</summary>
        <p className="muted mt">Os temas vêm só do tabuleiro: lance jogado, resposta que pune e melhor linha do Stockfish. Conferi o detector em 8.852 puzzles já etiquetados do Lichess e só uso temas em que ele acerta mais de 70% das vezes. Ele deixa passar parte dos casos, principalmente desvios, então a contagem de um tema é um mínimo. A confiança depende do número de partidas: baixa até 14, média de 15 a 39, alta a partir de 40. Com menos de 5 casos ela é sempre baixa.</p>
      </details>
    </div>
  )
}

export function Detail({ p, recs }: { p: Pattern; recs: GameRecord[] }) {
  const m = useMastery(p, recs)
  const act = nextAction(p, m)
  return (
    <div className="col" style={{ gap: 16 }}>
      <Coach text={PATTERNS[p.id].tip} />
      <Ladder m={m} />
      <Memory l={m.learn} />
      <div className="card"><Spots list={p.spots} /></div>
      <div className="row">
        {act && <a className="btn pri" href={act.href}>{act.label}</a>}
        <a className="btn" href={`#/treinador/treinar/${p.id}/novas`}>Posições novas do mesmo tema</a>
      </div>
    </div>
  )
}
