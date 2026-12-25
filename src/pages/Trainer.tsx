import { useEffect, useMemo, useRef } from 'react'
import Coach from '../components/Coach'
import AnalyseMore from '../components/AnalyseMore'
import Today from './trainer/Today'
import Errors, { Detail } from './trainer/Errors'
import TrainNew from './trainer/TrainNew'
import Advantage, { Replay } from './trainer/Advantage'
import MyEndings from './trainer/MyEndings'
import Habits from './trainer/Habits'
import Opponent from './trainer/Opponent'
import Weekly from './trainer/Weekly'
import Passport from './trainer/Passport'
import Train from './trainer/Train'
import Repertory from './trainer/Repertory'
import { Threats, Structures, Trades, Critical } from './trainer/Reports'
import Compare from './trainer/Compare'
import Calc from './trainer/Calc'
import Diary from './trainer/Diary'
import Mirror from './trainer/Mirror'
import Level from './trainer/Level'
import Ask from './trainer/Ask'
import Review from './trainer/Review'
import { patterns, PATTERNS } from '../lib/coach'
import { recordsOf } from '../lib/scan'
import { useRecords } from '../lib/memory'
import { useStore } from '../lib/store'
import type { Report } from '../lib/profile'

const GROUPS: { label: string; tabs: [string, string][] }[] = [
  { label: 'Hoje', tabs: [['', 'Plano'], ['perguntar', 'Perguntar']] },
  { label: 'Diagnóstico', tabs: [['erros', 'Suas dificuldades'], ['ameacas', 'Ameaças'], ['nivel', 'Erros ao seu alcance'], ['criticos', 'Momentos críticos'], ['vantagens', 'Vantagens'], ['finais', 'Seus finais'], ['trocas', 'Trocas'], ['estruturas', 'Estruturas'], ['habitos', 'Hábitos e relógio']] },
  { label: 'Preparação', tabs: [['repertorio', 'Repertório'], ['adversario', 'Adversário'], ['calculo', 'Teste de cálculo'], ['diario', 'Diário'], ['espelho', 'Jogar contra alguém']] },
  { label: 'Progresso', tabs: [['passaporte', 'Passaporte'], ['relatorio', 'Relatório da semana'], ['comparar', 'Comparação'], ['conferir', 'Conferir diagnósticos']] },
]

export default function Trainer({ args }: { args: string[] }) {
  const report = useStore((s) => s.profile.report) as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []), [report, all])
  const tab = args[0] ?? ''
  // no celular a faixa de abas rola: mantém a aba aberta à vista
  const tabs = useRef<HTMLElement>(null)
  useEffect(() => {
    const on = tabs.current?.querySelector<HTMLElement>('.on')
    if (on && tabs.current) tabs.current.scrollLeft = on.offsetLeft - tabs.current.offsetLeft - 60
  }, [tab, !all])
  const deep = tab === 'treinar' || tab === 'padrao'
  const group = GROUPS.find((g) => g.tabs.some(([id]) => id === tab)) ?? GROUPS[0]
  const head = (
    <div className="page-head">
      <div>
        {deep && <a className="small" href="#/treinador/erros">← Suas dificuldades</a>}{tab === 'jogar' && <a className="small" href="#/treinador/vantagens">← Vantagens</a>}
        <h1>{deep ? PATTERNS[args[1]]?.label ?? 'Treinador' : tab === 'jogar' ? 'Retomar a partida' : 'Treinador'}</h1>
        {!deep && tab !== 'jogar' && <p>Guarda suas partidas, encontra o que se repete e confere se o treino funcionou.</p>}
      </div>
    </div>
  )
  if (!all) return <div>{head}<p className="muted">Abrindo suas partidas…</p></div>
  // o teste de cálculo e o passaporte funcionam sem partidas
  if (!report && tab !== 'calculo' && tab !== 'passaporte')
    return (
      <div>
        {head}
        <div className="card" style={{ maxWidth: 680 }}>
          <Coach text="Primeiro preciso das suas partidas. Faça o Raio-X com seu usuário do Chess.com ou do Lichess e volte aqui." />
          <a className="btn pri mt" href="#/perfil">Fazer meu Raio-X</a>
        </div>
      </div>
    )
  if (tab === 'jogar') return <div>{head}<Replay key={args.join('/')} recs={recs} args={args.slice(1)} /></div>
  if (deep) {
    const p = patterns(recs).find((x) => x.id === args[1])
    return <div>{head}{!p ? <p className="muted">Esse padrão não aparece mais nas suas partidas.</p> : tab === 'treinar' && args[2] === 'novas' ? <TrainNew key={p.id} id={p.id} /> : tab === 'treinar' ? <Train key={p.id} pattern={p} /> : <Detail p={p} recs={recs} />}</div>
  }
  const body = () => {
    if (tab === 'calculo') return <Calc recs={recs} />
    if (tab === 'passaporte') return <Passport recs={recs} />
    if (tab === 'repertorio') return <Repertory report={report!} recs={recs} />
    if (tab === 'adversario') return <Opponent report={report!} />
    if (tab === '' && recs.length) return <Today recs={recs} />
    if (!recs.length) return <Coach text="Nenhuma partida analisada ainda. Use o botão acima: comece com 10 e, quando puder, chegue a 40 ou mais." />
    switch (tab) {
      case 'ameacas': return <Threats recs={recs} />
      case 'perguntar': return <Ask recs={recs} />
      case 'conferir': return <Review recs={recs} />
      case 'nivel': return <Level recs={recs} />
      case 'criticos': return <Critical recs={recs} />
      case 'trocas': return <Trades recs={recs} />
      case 'estruturas': return <Structures recs={recs} />
      case 'comparar': return <Compare recs={recs} />
      case 'espelho': return <Mirror recs={recs} />
      case 'diario': return <Diary recs={recs} />
      case 'vantagens': return <Advantage key={args[1]} recs={recs} start={args[1]} />
      case 'finais': return <MyEndings recs={recs} />
      case 'habitos': return <Habits recs={recs} />
      case 'relatorio': return <Weekly recs={recs} />
      default: return <Errors recs={recs} />
    }
  }
  return (
    <div>
      {head}
      <div className="card row mb" style={{ justifyContent: 'space-between' }}>
        <span><b>{recs.length}</b> {recs.length === 1 ? 'partida analisada' : 'partidas analisadas'}</span>
        <div className="row"><AnalyseMore /><a className="small" href="#/perfil">Baixar partidas novas</a></div>
      </div>
      <nav className="tabs mb trainer-groups" aria-label="Áreas do Treinador">
        {GROUPS.map((g) => <a key={g.label} href={'#/treinador' + (g.tabs[0][0] ? '/' + g.tabs[0][0] : '')} className={g === group ? 'on' : ''} aria-current={g === group ? 'true' : undefined}>{g.label}</a>)}
      </nav>
      {group.tabs.length > 1 && (
        <nav ref={tabs} className="chips row mb" style={{ gap: 8 }} aria-label={group.label}>
          {group.tabs.map(([id, t]) => <a key={id} href={'#/treinador/' + id} className={'theme-chip tab-link' + (tab === id ? ' on' : '')} aria-current={tab === id ? 'page' : undefined}>{t}</a>)}
        </nav>
      )}
      {body()}
    </div>
  )
}
