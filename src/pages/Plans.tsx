/** Planos: o que cada um inclui e um jeito de experimentar os limites antes de existir assinatura. */
import { ENFORCE, PLANS, PLAN_IDS, type Limits, type PlanId } from '../config/plans'
import { planOf, usedOf, type Meter } from '../lib/usage'
import { setState, useStore } from '../lib/store'
import { useConta } from '../lib/conta'
import Ofertas from '../components/Ofertas'

const n = (v: number) => (v === Infinity ? 'Sem limite' : v.toLocaleString('pt-BR'))
const ROWS: { t: string; v: (l: Limits) => string; m?: Meter }[] = [
  { t: 'Raio-X do perfil', v: (l) => `Últimas ${n(l.xray)} partidas` },
  { t: 'Escolher o ritmo no Raio-X', v: (l) => (l.tempo ? 'Sim' : 'Não') },
  { t: 'Análise lance a lance', v: (l) => `${n(l.deep)} partidas por mês`, m: 'deep' },
  { t: 'Puzzles novos', v: (l) => (l.puzzles === Infinity ? n(l.puzzles) : `${n(l.puzzles)} por dia`), m: 'puzzles' },
  { t: 'Conjunto das táticas por ciclos', v: (l) => `Até ${n(l.set)} posições` },
  { t: 'Rodadas de finais', v: (l) => (l.finals === Infinity ? n(l.finals) : `${n(l.finals)} por dia`), m: 'finals' },
  { t: 'Preparar contra adversário', v: (l) => `${n(l.opponents)} por mês`, m: 'opponents' },
]
/** O que ainda não existe fica fora da comparação do que se recebe hoje. */
const LATER: typeof ROWS = [
  { t: 'Professor com IA', v: (l) => (l.ai ? `${n(l.ai)} mensagens por mês` : 'Não') },
  { t: 'Progresso em vários aparelhos', v: (l) => (l.sync ? 'Sim' : 'Só pelo backup') },
]

export default function Plans() {
  const s = useStore((x) => x)
  const sim = s.settings.plan
  const cur = planOf(s)
  const conta = useConta().d
  const pago = !!conta?.pagamento
  const choose = (p?: PlanId) => setState((x) => { x.settings.plan = p })
  const row = (r: (typeof ROWS)[number]) => <tr key={r.t}><th scope="row">{r.t}</th>{PLAN_IDS.map((id) => <td key={id}>{r.v(PLANS[id].limits)}</td>)}</tr>
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Planos</h1>
          <p>Todas as revisões, os estudos, o tabuleiro de análise e as suas partidas ficam abertos em qualquer plano.</p>
        </div>
      </div>
      {!ENFORCE && <div className="notice">A plataforma está em teste: tudo está liberado no nível Pro, de graça{pago ? ', com ou sem assinatura' : ', e ainda não há assinatura'}. Os números abaixo podem mudar até o lançamento.</div>}
      <table className="planos-t cheia mt">
        <thead>
          <tr><td />{PLAN_IDS.map((id) => <th key={id} scope="col" className={sim === id ? 'sel' : undefined}><b>{PLANS[id].name}</b><span>{PLANS[id].who}</span></th>)}</tr>
        </thead>
        <tbody>
          {ROWS.map(row)}
          {!ENFORCE && <tr className="simula"><th scope="row">Experimentar os limites</th>{PLAN_IDS.map((id) => <td key={id}><button className="btn" aria-pressed={sim === id} aria-label={sim === id ? `Parar a simulação do ${PLANS[id].name}` : `Simular o ${PLANS[id].name}`} onClick={() => choose(sim === id ? undefined : id)}>{sim === id ? 'Parar' : 'Simular'}</button></td>)}</tr>}
        </tbody>
        <tbody className="later">
          <tr className="titulo"><th colSpan={4} scope="rowgroup">Planejado, ainda não existe</th></tr>
          {LATER.filter((r) => !conta?.ativo || r.t !== 'Progresso em vários aparelhos').map(row)}
        </tbody>
      </table>
      {!ENFORCE && <p className="small muted mt">Simular aplica os limites do plano só neste aparelho, para você sentir como ele seria. Nada é cobrado e dá para voltar quando quiser.</p>}
      <Ofertas />
      <div className="mt-g">
        <h2 className="sec">Como os limites contam</h2>
        <ul className="texto">
          <li>Uma rodada de finais é uma sessão inteira: um treino, uma prova ou uma rodada misturada. Quem começou termina, mesmo na última do dia. Revisar, comparar pares, jogar até o fim e executar mates não gasta.</li>
          <li>Puzzle novo é o que você nunca viu. Revisões, erros das suas partidas, a prova de entrada e as posições dos ciclos não gastam.</li>
          <li>Partida analisada só conta quando a análise termina. Falha, cancelamento e partida repetida não contam.</li>
          <li>Trocar de plano não apaga nada. Um conjunto de ciclos já começado continua inteiro.</li>
          <li>O dia vira à meia-noite do seu aparelho, e o mês, no dia 1º.</li>
        </ul>
      </div>
      <div className="mt-g">
        <h2 className="sec">Seu uso{sim && <> no {PLANS[cur].name}</>}</h2>
        <div className="grid g4">
          {ROWS.filter((r) => r.m).map((r) => <div key={r.t} className="kpi"><b>{usedOf(s, r.m!)}{PLANS[cur].limits[r.m!] !== Infinity && ` de ${n(PLANS[cur].limits[r.m!])}`}</b><span>{r.t.toLowerCase()}</span></div>)}
        </div>
      </div>
    </div>
  )
}
