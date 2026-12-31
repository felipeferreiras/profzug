/** A patente do aluno: onde está, o que falta, os selos e o cartão para postar. */
import { useState } from 'react'
import { PieceBadge, Icon } from './Icon'
import Num from './Num'
import { cartao, entregar } from '../lib/cartao'
import { patenteDe, PATENTES, TABULEIROS } from '../lib/patentes'
import { toast } from '../lib/router'
import { temaDe } from '../lib/semana'
import { setState, useStore } from '../lib/store'

const premio = (i: number) => Object.values(TABULEIROS).find((t) => t.patente === i && i > 0)?.nome.toLowerCase()
const conta = (v: number, um: string, varios: string) => `${v} ${v === 1 ? um : varios}`

export function BotaoCartao({ pri }: { pri?: boolean }) {
  const [indo, setIndo] = useState(false)
  const fazer = async () => {
    setIndo(true)
    try { if ((await entregar(await cartao())) === 'baixou') toast('Cartão salvo no seu aparelho.') } catch { toast('Não consegui montar o cartão. Tente de novo.') }
    setIndo(false)
  }
  return <button className={'btn' + (pri ? ' pri' : '')} disabled={indo} onClick={() => void fazer()}><Icon n="compartilhar" />{indo ? 'Montando…' : 'Cartão para postar'}</button>
}

/** Aparece em Hoje quando a patente sobe, até o aluno fechar. */
export function Subiu() {
  const s = useStore((x) => x)
  const p = patenteDe(s)
  if (p.i <= s.patente.vista) return null
  const cor = premio(p.i)
  return (
    <section className="subiu" aria-label="Nova patente">
      <PieceBadge code={p.icon} size={72} />
      <div className="grow">
        <h2>Agora você é {p.nome}</h2>
        <p style={{ margin: 0 }}>{conta(p.bandeiras, 'bandeira', 'bandeiras')} e {conta(p.provas, 'prova vencida', 'provas vencidas')}.{cor && <> O tabuleiro {cor} foi liberado em <a href="#/config">Configurações</a>.</>}</p>
      </div>
      <div className="row"><BotaoCartao pri /><button className="btn ghost" onClick={() => setState((x) => { x.patente.vista = p.i })}>Fechar</button></div>
    </section>
  )
}

export default function Patente() {
  const s = useStore((x) => x)
  const p = patenteDe(s)
  const selos = Object.entries(s.selos).sort(([a], [b]) => b.localeCompare(a))
  return (
    <section aria-label="Patente" className="patente">
      <div className="patente-topo">
        <p className="placar-n"><PieceBadge code={p.icon} size={64} /><span>{p.nome}<small>{p.next ? `Próxima: ${p.next.nome}` : 'A patente mais alta'}</small></span></p>
        <BotaoCartao />
      </div>
      {p.next && <dl className="patente-falta">
        {([['Bandeiras', p.bandeiras, p.next.b], ['Provas vencidas', p.provas, p.next.p]] as const).map(([t, v, z]) => (
          <div key={t}><dt>{t}</dt><dd><Num v={v} /> de {z}</dd><div className="bar"><i style={{ width: `${Math.min(100, (100 * v) / z)}%` }} /></div></div>
        ))}
      </dl>}
      <ol className="escada">{PATENTES.map((x, i) => <li key={x.nome} className={i === p.i ? 'on' : i < p.i ? 'did' : ''} aria-current={i === p.i ? 'step' : undefined}><PieceBadge code={x.icon} size={32} /><b>{x.nome}</b><span>{x.b ? `${x.b} bandeiras, ${conta(x.p, 'prova', 'provas')}` : 'Começo'}</span></li>)}</ol>
      {selos.length > 0 && <><h3>Selos</h3><ul className="selos">{selos.map(([d, t]) => <li key={d}><Icon n="bandeira" size={14} />{temaDe(t)?.nome ?? t}</li>)}</ul></>}
      <p className="small muted" style={{ margin: 0 }}>A patente mostra o caminho percorrido aqui, não a sua força de jogo. Ela libera cores de tabuleiro, nunca treino, e o que você ganhou não se perde.</p>
    </section>
  )
}
