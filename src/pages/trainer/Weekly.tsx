import { useMemo } from 'react'
import Coach from '../../components/Coach'
import { patterns, metrics, METRICS, MIN_N, br, PATTERNS } from '../../lib/coach'
import { advantageReport } from '../../lib/advantage'
import { masteryOf, STAGES } from '../../lib/mastery'
import { useStore, dueItems } from '../../lib/store'
import { toast } from '../../lib/router'
import { SKILLS } from '../../lib/skills'
import type { GameRecord } from '../../lib/record'

const DAY = 864e5
/** Relatório dos últimos 7 dias contra o período anterior, para ler ou mandar ao professor. */
export default function Weekly({ recs }: { recs: GameRecord[] }) {
  const s = useStore((x) => x)
  const r = useMemo(() => {
    const now = Date.now()
    const cut = now - 7 * DAY
    const week = recs.filter((g) => g.date >= cut)
    const before = recs.filter((g) => g.date < cut)
    const tr = s.training.filter((l) => l.at >= cut)
    const calc = s.calc.filter((l) => l.at >= cut).length
    const days = Object.keys(s.activity).filter((d) => new Date(d).getTime() >= cut - DAY && s.activity[d] > 0).length
    const a = metrics(week), b = metrics(before)
    const rows = METRICS.map((x) => ({ x, a: a[x.id], b: b[x.id], ok: a[x.id].n >= MIN_N[x.id] && b[x.id].n >= MIN_N[x.id] }))
    const pats = patterns(recs).slice(0, 5).map((p) => ({ p, m: masteryOf(p, recs, s.training, s.srs, now) }))
    return { week, before, tr, calc, days, rows, pats, adv: advantageReport(week), due: dueItems(s.srs).length }
  }, [recs, s])
  const res = (k: string) => r.week.filter((g) => g.result === k).length
  const text = () => [
    `Relatório de treino, ${new Date().toLocaleDateString('pt-BR')}`, '',
    `Partidas analisadas nos últimos 7 dias: ${r.week.length} (${res('win')} vitórias, ${res('draw')} empates, ${res('loss')} derrotas).`,
    `Dias com treino: ${r.days}. Sessões por dificuldade: ${r.tr.length}. Testes de cálculo: ${r.calc}.`, '',
    'Dificuldades:', ...r.pats.map(({ p, m }) => `- ${PATTERNS[p.id].label}: ${p.spots.length} vezes em ${p.games} de ${recs.length} partidas. Estágio: ${STAGES[m.stage].toLowerCase()}.`), '',
    'Medidas (semana / antes):', ...r.rows.map(({ x, a, b, ok }) => `- ${x.label}: ${ok ? `${br(a.v)} / ${br(b.v)} ${x.unit}` : 'faltam dados para comparar'}`),
    ...(SKILLS.some((k) => s.skills[k.id]) ? ['', 'Níveis por competência (1 a 5):', ...SKILLS.filter((k) => s.skills[k.id]).map((k) => `- ${k.name}: ${s.skills[k.id].level}`)] : []),
  ].join('\n')
  const copy = () => navigator.clipboard.writeText(text()).then(() => toast('Relatório copiado'), () => toast('O navegador não deixou copiar'))
  return (
    <div className="col" style={{ gap: 18, maxWidth: 900 }}>
      <Coach text={r.week.length ? `Nos últimos 7 dias você tem ${r.week.length} ${r.week.length === 1 ? 'partida analisada' : 'partidas analisadas'} e treinou em ${r.days} ${r.days === 1 ? 'dia' : 'dias'}.` : `Nenhuma partida analisada foi jogada nos últimos 7 dias. Você treinou em ${r.days} ${r.days === 1 ? 'dia' : 'dias'}.`} />
      <div className="grid g4 kpis">
        <div className="card flat kpi"><b>{res('win')} · {res('draw')} · {res('loss')}</b><span>vitórias, empates e derrotas</span></div>
        <div className="card flat kpi"><b>{r.tr.length}</b><span>sessões por dificuldade</span></div>
        <div className="card flat kpi"><b>{r.adv.wins.length ? `${r.adv.converted} de ${r.adv.wins.length}` : '—'}</b><span>vantagens claras convertidas</span></div>
        <div className="card flat kpi"><b>{r.due}</b><span>posições para revisar</span></div>
      </div>
      {r.pats.length > 0 && <div className="card" style={{ overflowX: 'auto' }}><h3>Estágio de cada dificuldade</h3><table className="tbl"><thead><tr><th>Dificuldade</th><th>Partidas</th><th>Estágio</th></tr></thead><tbody>{r.pats.map(({ p, m }) => <tr key={p.id}><td><a href={'#/treinador/padrao/' + p.id}>{PATTERNS[p.id].label}</a></td><td>{p.games} de {recs.length}</td><td>{STAGES[m.stage]}</td></tr>)}</tbody></table></div>}
      <div className="card" style={{ overflowX: 'auto' }}>
        <h3>Esta semana e antes</h3>
        <table className="tbl"><thead><tr><th>Medida</th><th>7 dias</th><th>Antes</th></tr></thead><tbody>
          {r.rows.map(({ x, a, b, ok }) => <tr key={x.id}><td><b>{x.label}</b><div className="tiny muted">{x.unit}</div></td>{ok ? <><td>{br(a.v)}</td><td>{br(b.v)}</td></> : <td colSpan={2} className="muted small">faltam dados para comparar</td>}</tr>)}
        </tbody></table>
        <p className="tiny muted mt">Uma semana tem poucas partidas: diferenças pequenas costumam ser acaso. A comparação que vale para saber se um treino funcionou está em “Suas dificuldades”.</p>
      </div>
      <div className="row"><button className="btn pri" onClick={copy}>Copiar relatório</button><span className="small muted">Texto simples, para guardar ou enviar ao seu professor.</span></div>
    </div>
  )
}
