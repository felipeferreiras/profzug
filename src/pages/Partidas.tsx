/** Minhas partidas: o Raio-X, o tabuleiro e o que sai dos próprios erros. Sem partidas ligadas, um pedido só. */
import { useMemo } from 'react'
import Focos from '../components/Focos'
import { Icon, type IconName } from '../components/Icon'
import { useRecords } from '../lib/memory'
import { recordsOf } from '../lib/scan'
import type { Report } from '../lib/profile'
import { useStore } from '../lib/store'

type Linha = [string, IconName, string, string]
const TAB: Linha = ['#/analise', 'analise', 'Tabuleiro de análise', 'Importe uma partida ou monte uma posição.']
const LISTA: Linha[] = [
  ['#/perfil', 'raiox', 'Raio-X', 'O retrato das suas partidas e dos erros que custam mais.'],
  TAB,
  ['#/treinador/erros', 'alvo', 'Suas dificuldades', 'O que se repete, e o treino para cada uma.'],
  ['#/taticas/erros', 'taticas', 'Puzzles dos seus erros', 'As posições em que você falhou, para resolver agora.'],
  ['#/treinador/repertorio', 'repertorio', 'Preparação', 'A sua abertura, o próximo adversário e o diário.'],
  ['#/treinador/relatorio', 'temas', 'O que mudou', 'A semana, antes e depois do treino.'],
]
export default function Partidas() {
  const report = useStore((s) => s.profile.report) as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []), [report, all])
  const tem = !!report || recs.length > 0
  return (
    <div>
      <div className="page-head"><div><h1>Minhas partidas</h1><p>{tem ? 'O treino que sai dos seus próprios erros.' : 'Descubra por que você perde.'}</p></div></div>
      {!tem && <section className="partidas-oi"><p>Diga o seu usuário do Chess.com ou do Lichess. A plataforma lê as suas últimas partidas e mostra os erros que se repetem.</p><a className="btn pri big" href="#/perfil"><Icon n="raiox" />Ler as minhas partidas</a></section>}
      <div className={'linhas' + (tem ? ' duas' : '')}>{(tem ? LISTA : [TAB]).map(([h, ic, t, d]) => <a key={h} href={h}><Icon n={ic} size={20} /><span><b>{t}</b><span>{d}</span></span><Icon n="prox" size={18} /></a>)}</div>
      {report?.plan?.length ? <Focos report={report} recs={recs} ready={all !== undefined} /> : null}
    </div>
  )
}
