import { useEffect, useMemo, useRef } from 'react'
import Coach from '../components/Coach'
import AnalyseMore from '../components/AnalyseMore'
import { Icon } from '../components/Icon'
import Spots from './trainer/Spots'
import Train from './trainer/Train'
import Repertory from './trainer/Repertory'
import { Threats, Structures, Trades, Critical } from './trainer/Reports'
import Compare from './trainer/Compare'
import Calc from './trainer/Calc'
import Mirror from './trainer/Mirror'
import { patterns, br, learning, PATTERNS, NEED, type Learning, type Pattern } from '../lib/coach'
import { recordsOf } from '../lib/scan'
import { useRecords } from '../lib/memory'
import { useStore } from '../lib/store'
import type { Report } from '../lib/profile'
import type { GameRecord } from '../lib/record'

const TABS = [
  ['', 'Erros recorrentes'], ['repertorio', 'Repertório'], ['ameacas', 'Ameaças'], ['criticos', 'Momentos críticos'], ['trocas', 'Trocas'],
  ['estruturas', 'Estruturas'], ['comparar', 'Comparação'], ['calculo', 'Teste de cálculo'], ['espelho', 'Jogar contra mim'],
] as const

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
  const head = (
    <div className="page-head">
      <div>
        {deep && <a className="small" href="#/treinador">← Treinador</a>}
        <h1>{deep ? PATTERNS[args[1]]?.label ?? 'Treinador' : 'Treinador'}</h1>
        {!deep && <p>Guarda suas partidas, encontra o que se repete e confere se o treino funcionou.</p>}
      </div>
    </div>
  )
  if (!all) return <div>{head}<p className="muted">Abrindo suas partidas…</p></div>
  // o teste de cálculo funciona sem partidas, com posições da trilha
  if (!report && tab !== 'calculo')
    return (
      <div>
        {head}
        <div className="card" style={{ maxWidth: 680 }}>
          <Coach text="Primeiro preciso das suas partidas. Faça o Raio-X com seu usuário do Chess.com ou do Lichess e volte aqui." />
          <a className="btn pri mt" href="#/perfil">Fazer meu Raio-X</a>
        </div>
      </div>
    )
  if (deep) {
    const p = patterns(recs).find((x) => x.id === args[1])
    return <div>{head}{!p ? <p className="muted">Esse padrão não aparece mais nas suas partidas.</p> : tab === 'treinar' ? <Train key={p.id} pattern={p} /> : <Detail p={p} recs={recs} />}</div>
  }
  const body = () => {
    if (tab === 'calculo') return <Calc recs={recs} />
    if (tab === 'repertorio') return <Repertory report={report!} recs={recs} />
    if (!recs.length) return <Coach text="Nenhuma partida analisada ainda. Use o botão acima: comece com 10 e, quando puder, chegue a 40 ou mais." />
    switch (tab) {
      case 'ameacas': return <Threats recs={recs} />
      case 'criticos': return <Critical recs={recs} />
      case 'trocas': return <Trades recs={recs} />
      case 'estruturas': return <Structures recs={recs} />
      case 'comparar': return <Compare recs={recs} />
      case 'espelho': return <Mirror recs={recs} />
      default: return <Overview recs={recs} />
    }
  }
  return (
    <div>
      {head}
      <div className="card row mb" style={{ justifyContent: 'space-between' }}>
        <span><b>{recs.length}</b> {recs.length === 1 ? 'partida analisada' : 'partidas analisadas'}{report?.users.chesscom === 'demo' && <span className="muted"> · perfil de demonstração</span>}</span>
        <div className="row"><AnalyseMore /><a className="small" href="#/perfil">Baixar partidas novas</a></div>
      </div>
      <nav ref={tabs} className="chips row mb" style={{ gap: 8 }} aria-label="Ferramentas do Treinador">
        {TABS.map(([id, t]) => <a key={id} href={'#/treinador' + (id ? '/' + id : '')} className={'theme-chip tab-link' + (tab === id ? ' on' : '')} aria-current={tab === id ? 'page' : undefined}>{t}</a>)}
      </nav>
      {body()}
    </div>
  )
}

const day = (t: number) => new Date(t).toLocaleDateString('pt-BR')
function Memory({ l }: { l: Learning }) {
  const rate = <>antes {br(l.before.rate)} a cada 100 lances, depois {br(l.after.rate)}</>
  switch (l.status) {
    case 'sem-treino': return <p className="small muted" style={{ margin: 0 }}>Ainda não treinado.</p>
    case 'aguardando': return <p className="small muted" style={{ margin: 0 }}>Treinado desde {day(l.since!)}. {l.before.games ? <>Preciso de {NEED} partidas jogadas depois disso para comparar: {l.after.games} até agora.</> : 'Sem partidas de antes do treino para comparar.'}</p>
    case 'zerou': case 'caiu': return <p className="small li-ic" style={{ margin: 0 }}><Icon n="check" className="ok" /><span><b>{l.status === 'zerou' ? 'Não aconteceu mais' : 'Está caindo'}</b> desde o treino: {rate}, em {l.after.games} partidas.</span></p>
    case 'subiu': return <p className="small li-ic" style={{ margin: 0 }}><Icon n="alerta" className="warn" /><span><b>Aumentou</b> mesmo com o treino: {rate}, em {l.after.games} partidas. Vale mudar o tipo de exercício.</span></p>
    default: return <p className="small li-ic" style={{ margin: 0 }}><Icon n="revisao" /><span><b>Continua acontecendo</b>, sem mudança clara: {rate}, em {l.after.games} partidas.</span></p>
  }
}

function Overview({ recs }: { recs: GameRecord[] }) {
  const logs = useStore((s) => s.training)
  const list = useMemo(() => patterns(recs), [recs])
  // erro treinado que sumiu das partidas também precisa aparecer: é a prova de que funcionou
  const gone = [...new Set(logs.map((l) => l.p))].filter((id) => PATTERNS[id] && !list.some((p) => p.id === id))
  if (!list.length && !gone.length) return <Coach text={recs.length < 10 ? 'Ainda não há erro repetido em 3 partidas diferentes. Analise mais partidas para eu procurar padrões.' : 'Nenhum erro se repetiu em 3 partidas diferentes. Continue analisando as novas.'} />
  return (
    <div className="col" style={{ gap: 12 }}>
      {list.map((p, i) => (
        <article key={p.id} className={'card pattern' + (i === 0 ? ' hl' : '')}>
          <div className="grow">
            <h3>{PATTERNS[p.id].label}</h3>
            <p className="small" style={{ marginBottom: 6 }}>
              {p.spots.length} vezes em {p.games} de {recs.length} partidas{p.openings > 1 && <>, em {p.openings} aberturas diferentes</>}.
              {p.when.length > 0 && <> {p.when.join('; ')}.</>}
            </p>
            <p className="small muted" style={{ marginBottom: 6 }}>{PATTERNS[p.id].tip}</p>
            <Memory l={learning(recs, logs, p.id)} />
          </div>
          <div className="row pattern-act">
            <a className={'btn' + (i === 0 ? ' pri' : '')} href={'#/treinador/treinar/' + p.id}>Treinar</a>
            <a className="btn ghost" href={'#/treinador/padrao/' + p.id}>Ver posições</a>
          </div>
        </article>
      ))}
      {gone.map((id) => <article key={id} className="card"><h3>{PATTERNS[id].label}</h3><Memory l={learning(recs, logs, id)} /></article>)}
    </div>
  )
}

function Detail({ p, recs }: { p: Pattern; recs: GameRecord[] }) {
  const logs = useStore((s) => s.training)
  return (
    <div className="col" style={{ gap: 16 }}>
      <Coach text={PATTERNS[p.id].tip} />
      <Memory l={learning(recs, logs, p.id)} />
      <div className="card"><Spots list={p.spots} /></div>
      <a className="btn pri" style={{ alignSelf: 'flex-start' }} href={'#/treinador/treinar/' + p.id}>Treinar essas posições</a>
    </div>
  )
}
