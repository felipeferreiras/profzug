/** A trilha de desenvolvimento: a etapa de agora aberta, as outras recolhidas, nenhuma trancada. */
import { useEffect, useState } from 'react'
import Abre from '../components/Abre'
import Coach from '../components/Coach'
import { Icon } from '../components/Icon'
import NextSteps from '../components/NextSteps'
import PuzzleRound from '../components/PuzzleRound'
import { useBank, type BankPuzzle } from '../lib/bank'
import { useConta } from '../lib/conta'
import { getState, setState, useStore } from '../lib/store'
import { ETAPAS, etapaAtual, feitoItem, PASSA, proximo, PROVA, sortear, vencer, type Etapa } from '../lib/trilha'

export default function Trilha({ args }: { args: string[] }) {
  const s = useStore((x) => x)
  const conta = useConta()
  const [primeiro] = useState(() => s.trilha.primeiro)
  // o aviso do primeiro treino aparece uma vez só
  useEffect(() => { if (getState().trilha.primeiro) setState((x) => { x.trilha = { ...x.trilha, primeiro: false } }) }, [])
  const alvo = args[0] === 'prova' ? ETAPAS.find((e) => e.n === +args[1] && e.prova) : undefined
  if (alvo) return <Prova key={alvo.n} e={alvo} />
  const at = etapaAtual(s)
  const cur = ETAPAS[at - 1]
  const next = proximo(s, cur)
  return (
    <div className="trilha">
      <div className="page-head"><div><h1>Trilha</h1><p>Cinco etapas, em ordem. Você está na {at}.</p></div></div>
      {primeiro && <section className="notice trilha-oi"><p style={{ margin: 0 }}><b>Este é o seu caminho.</b> Faça o próximo treino abaixo; amanhã, a missão do dia já estará pronta em Hoje.</p>
        {conta.d?.ativo && !conta.d.user && <a className="btn sm" href="#/conta">Criar conta para guardar</a>}</section>}
      <ol className="trilha-l">
        {ETAPAS.map((e) => {
          const ok = !!s.trilha.provas[e.n], estado = e.n === at ? 'agora' : e.n < at ? 'feita' : ''
          const head = <span className="trilha-h"><i aria-hidden>{ok ? <Icon n="check" size={16} /> : e.n}</i><span><b>{e.nome}</b><small>{e.quem}</small></span>{e.n === at && <span className="tag">Você está aqui</span>}</span>
          return <li key={e.n} className={estado}>{e.n === at ? <section aria-label={`Etapa ${e.n}: ${e.nome}`}><h2>{head}</h2><Corpo e={e} next={next?.href} /></section> : <Abre head={head}><Corpo e={e} /></Abre>}</li>
        })}
      </ol>
    </div>
  )
}

function Corpo({ e, next }: { e: Etapa; next?: string }) {
  const s = useStore((x) => x)
  return (
    <div className="trilha-c">
      <p>{e.alvo}</p>
      <div className="linhas">{e.itens.map((i) => {
        const [n, k] = i.n(s), ok = feitoItem(s, i)
        return <a key={i.href} href={i.href} className={i.href === next ? 'vez' : ''}><Icon n={ok ? 'check' : i.ic} size={20} /><span><b>{i.t}</b><span>{i.d}</span></span>{i.href === next ? <em className="btn pri sm">{n ? 'Continuar' : 'Começar'}</em> : <small>{ok ? 'feito' : k > 1 && n ? `${n} de ${k}` : ''}</small>}</a>
      })}</div>
      {e.prova && <p className="trilha-p"><a className={'btn' + (next === undefined && e.n === etapaAtual(s) ? ' pri' : ' ghost')} href={`#/trilha/prova/${e.n}`}>{s.trilha.provas[e.n] ? 'Refazer a prova' : 'Fazer a prova da etapa'}</a><span className="small muted">Já sabe isto? Passe na prova e siga para a próxima.</span></p>}
    </div>
  )
}

/** Oito posições sem dizer o tema. Vale a primeira resposta, sem dica. */
function Prova({ e }: { e: Etapa }) {
  const bank = useBank()
  const [l, setL] = useState<BankPuzzle[] | null>(null)
  const [r, setR] = useState<boolean[]>([])
  const [i, setI] = useState(0)
  const ok = r.filter(Boolean).length
  const start = () => { setL(sortear(bank!, e, getState().puzzle.seen)); setR([]); setI(0) }
  const responder = (x: boolean) => { const nr = [...r, x]; setR(nr); if (nr.length === PROVA && nr.filter(Boolean).length >= PASSA) vencer(e.n) }
  if (l && i < l.length) return <PuzzleRound key={l[i].id} p={l[i]} head={`Prova da etapa ${e.n} · posição ${i + 1} de ${l.length}`} onResult={responder} onNext={() => setI(i + 1)} />
  const bom = ok >= PASSA
  return (
    <div className="col" style={{ maxWidth: 680, gap: 16 }}>
      <a className="small" href="#/trilha">← Trilha</a>
      <h1>{!l ? `Prova: ${e.nome}` : bom ? 'Etapa vencida' : 'Ainda não foi desta vez'}</h1>
      {!l ? <>
        <p style={{ margin: 0 }}>São {PROVA} posições, sem dizer o tema. Com {PASSA} certas, você segue para a próxima etapa.</p>
        <p className="small muted" style={{ margin: 0 }}>Vale a primeira resposta, sem dica. Se sair no meio, a prova recomeça com outras posições.</p>
        <div className="row"><button className="btn pri" disabled={!bank} onClick={start}><Icon n="play" />{bank ? 'Começar a prova' : 'Carregando posições…'}</button></div>
      </> : <>
        <Coach tone={bom ? 'certo' : 'pensar'} text={bom ? `${ok} de ${l.length} certas de primeira. A próxima etapa é ${ETAPAS[e.n].nome}.` : `${ok} de ${l.length} certas de primeira; a prova pede ${PASSA}. Treine mais um pouco e volte quando quiser.`} />
        <NextSteps steps={[{ href: '#/trilha', label: bom ? 'Ver a próxima etapa' : 'Voltar para a trilha' }, !bom && { onClick: start, label: 'Tentar de novo', icon: 'retry' }]} />
      </>}
    </div>
  )
}
