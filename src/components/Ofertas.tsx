/** Planos à venda: período, preço, teste grátis e a conferência antes de pagar. Sem pagamento ligado, mostra só o que cada plano inclui. */
import { useEffect, useRef, useState } from 'react'
import { ENFORCE, PLANS, type PlanId } from '../config/plans'
import { assinar, buscarOfertas, carregar, useConta, type Oferta, type Vitrine } from '../lib/conta'
import { toast } from '../lib/router'
import { Icon } from './Icon'
import Num from './Num'

type Ciclo = Oferta['ciclo']
type Pago = Exclude<PlanId, 'gratis'>
const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c % 100 ? 2 : 0 })
const CICLOS: Ciclo[] = ['MONTHLY', 'QUARTERLY', 'ANNUALLY']
const CICLO: Record<Ciclo, { nome: string; por: string; todo: string; meses: number }> = {
  MONTHLY: { nome: 'Mensal', por: 'mês', todo: 'todo mês', meses: 1 },
  QUARTERLY: { nome: '3 meses', por: '3 meses', todo: 'a cada 3 meses', meses: 3 },
  ANNUALLY: { nome: 'Anual', por: 'ano', todo: 'todo ano', meses: 12 },
}
const PAGOS: Pago[] = ['aluno', 'pro']
const n = (v: number) => v.toLocaleString('pt-BR')
const A = PLANS.aluno.limits, P = PLANS.pro.limits, G = PLANS.gratis.limits
const INCLUI: Record<PlanId, string[]> = {
  gratis: ['Tabuleiro de análise, estudos e revisões', `Raio-X das últimas ${n(G.xray)} partidas`, `${n(G.deep)} partidas analisadas por mês`, `${n(G.puzzles)} puzzles novos por dia`, `${n(G.finals)} rodadas de finais por dia`],
  aluno: [`Raio-X das últimas ${n(A.xray)} partidas`, `${n(A.deep)} partidas analisadas por mês`, `${n(A.puzzles)} puzzles novos por dia`, `${n(A.finals)} rodadas de finais por dia`, `Preparação contra ${n(A.opponents)} adversários por mês`],
  pro: ['Puzzles novos sem limite', 'Rodadas de finais sem limite', `Raio-X das últimas ${n(P.xray)} partidas, com escolha do ritmo`, `${n(P.deep)} partidas analisadas por mês`, `Preparação contra ${n(P.opponents)} adversários por mês`],
}
const HERDA: Record<PlanId, string> = { gratis: 'Você tem acesso a:', aluno: 'Tudo do Grátis, com mais:', pro: 'Tudo do Aluno, com mais:' }
const dia = (mais: number) => new Date(Date.now() + mais * 864e5).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })

/** Quanto se deixa de pagar em relação ao mensal. */
function desconto(os: Oferta[], o: Oferta) {
  const mes = os.find((x) => x.plano === o.plano && x.ciclo === 'MONTHLY')
  const cheio = (mes?.centavos ?? 0) * CICLO[o.ciclo].meses
  const poupa = cheio - o.centavos
  return mes && poupa > 0 ? { mes: mes.centavos, poupa, pct: Math.floor((poupa / cheio) * 100), meses: Math.floor(poupa / mes.centavos) } : null
}

export default function Ofertas({ oferta, nivel: H = 'h2', resumo }: { /** só os cartões, para a apresentação */ resumo?: boolean; /** já escolhida antes de criar a conta */ oferta?: string; nivel?: 'h2' | 'h3' }) {
  const { d } = useConta()
  const [l, setL] = useState<Vitrine | null>(null)
  const [err, setErr] = useState('')
  const [indo, setIndo] = useState(false)
  const [ciclo, setCiclo] = useState<Ciclo>('MONTHLY')
  const [escolha, setEscolha] = useState<Oferta | null>(null)
  const [novo, setNovo] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (escolha) { titulo.current?.focus({ preventScroll: true }); titulo.current?.scrollIntoView({ block: 'center' }) } }, [escolha])
  const ligado = !!d?.pagamento
  const user = d?.user
  useEffect(() => { if (!d) void carregar() }, []) // oxlint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ligado) return
    let vivo = true
    buscarOfertas().then((x) => {
      if (!vivo) return
      setL(x); setErr('')
      const o = x.ofertas.find((y) => y.id === oferta)
      if (o) { setCiclo(o.ciclo); if (user) setEscolha(o) }
    }, (e: Error) => { if (vivo) setErr(e.message) })
    return () => { vivo = false }
  }, [ligado, user?.email, oferta]) // oxlint-disable-line react-hooks/exhaustive-deps

  // quem administra já assinou alguma vez, e não veria a oferta que o aluno novo vê
  const a = novo ? undefined : d?.assinatura
  const os = l?.ofertas ?? []
  const gratis = !l || a?.renova ? 0 : novo ? l.promo : l.gratis
  const ciclos = CICLOS.filter((c) => os.some((o) => o.ciclo === c))
  const daVez = os.filter((o) => o.ciclo === ciclo)
  const menor = (c: Ciclo) => { const x = os.filter((o) => o.ciclo === c).map((o) => desconto(os, o)); return x.length && x.every(Boolean) ? { pct: Math.min(...x.map((y) => y!.pct)), meses: Math.min(...x.map((y) => y!.meses)) } : null }
  const anual = menor('ANNUALLY')
  const ir = (id: string) => { setErr(''); setIndo(true); assinar(id).catch((e: Error) => { setErr(e.message); setIndo(false) }) }

  if (escolha && user) return (
    <section className="card col conferir" aria-labelledby="conferir">
      <H ref={titulo} id="conferir" tabIndex={-1}>Confira antes de pagar</H>
      <dl>
        <div><dt>Plano</dt><dd>{PLANS[escolha.plano].name}, {CICLO[escolha.ciclo].nome.toLowerCase()}</dd></div>
        {!!gratis && <div className="hoje"><dt>Hoje</dt><dd>R$ 0</dd></div>}
        <div><dt>{gratis ? `Em ${dia(gratis)}` : 'Hoje'}</dt><dd>{reais(escolha.centavos)}</dd></div>
        <div><dt>Depois</dt><dd>{reais(escolha.centavos)} {CICLO[escolha.ciclo].todo}, até você cancelar</dd></div>
        <div><dt>Conta</dt><dd style={{ overflowWrap: 'anywhere' }}>{user.email}</dd></div>
      </dl>
      {!!gratis && <p>Cancele em Conta antes dessa data e não paga nada.</p>}
      {l?.teste && <div className="notice"><b>Modo Teste.</b> Ninguém é cobrado de verdade. Na página da Stripe, use um cartão de teste, nunca o seu.</div>}
      {err && <div className="notice err" role="alert">{err}</div>}
      <div className="row"><button className="btn pri big" disabled={indo} onClick={() => ir(escolha.id)}>{indo ? 'Abrindo…' : gratis ? `Começar os ${gratis} dias grátis` : 'Ir para o pagamento'}</button><button className="btn big" disabled={indo} onClick={() => { setErr(''); setEscolha(null) }}>Voltar</button></div>
      <p className="small muted">Tem cupom? Digite o código na próxima página. O cartão vai direto para a Stripe e não passa por aqui.</p>
    </section>
  )

  const acao = (p: Pago) => {
    const o = daVez.find((x) => x.plano === p)
    if (!o) return ligado ? null : <a className={'btn big' + (p === 'aluno' ? ' pri' : '')} href="#/hoje">Começar a treinar</a>
    const t = gratis ? `Testar ${gratis} dias grátis` : `Assinar ${PLANS[p].name}`
    const rotulo = gratis ? `${t}: ${PLANS[p].name} por ${CICLO[o.ciclo].por}` : `${t} por ${CICLO[o.ciclo].por}`
    const cls = 'btn big' + (p === 'aluno' ? ' pri' : '')
    if (novo) return <button className={cls} aria-label={rotulo} onClick={() => toast('Prévia: aqui o aluno segue para criar a conta e pagar.')}>{t}</button>
    return user ? <button className={cls} disabled={!!a?.renova} aria-label={rotulo} onClick={() => { setErr(''); setEscolha(o) }}>{t}</button> : <a className={cls} href={`#/conta/assinar/${o.id}`} aria-label={rotulo}>{t}</a>
  }
  return (
    <section className="venda" aria-label="Preços">
      {d?.admin && ligado && <div className="notice row"><span className="grow">{novo ? 'Prévia: é isto que um aluno novo vê.' : l?.promo && !l.gratis ? `Os ${l.promo} dias grátis estão ligados, mas a sua conta já assinou uma vez e por isso não os vê.` : 'Você administra a plataforma.'}</span><button className="btn sm" onClick={() => setNovo(!novo)}>{novo ? 'Sair da prévia' : 'Ver como aluno novo'}</button></div>}
      {err && <div className="notice err" role="alert">{err}</div>}
      {l && !os.length && <p>Ainda não há plano à venda.</p>}
      {a?.renova && <div className="notice">Você já assina o {PLANS[a.plano].name}. Para trocar, cancele em <a href="#/conta">Conta</a> e assine o outro.</div>}
      {ciclos.length > 1 && (
        <fieldset className="periodo">
          <legend className="sr-only">Período</legend>
          {ciclos.map((c) => { const m = menor(c); return (
            <label key={c}><input type="radio" name="periodo" checked={ciclo === c} onChange={() => setCiclo(c)} /><span>{CICLO[c].nome}{m && <small>{m.pct}% a menos</small>}</span></label>
          ) })}
        </fieldset>
      )}
      <div className="ofertas">
        <article className="oferta">
          <header><H>{PLANS.gratis.name}</H></header>
          <p className="quem">{PLANS.gratis.who}</p>
          {os.length > 0 && <div className="preco">
            <p className="valor"><span className="grande"><small>R$</small>0</span></p>
            <p className="total">Sem cobrança</p>
          </div>}
          <a className="btn big" href="#/hoje" aria-label="Começar no plano Grátis">Começar grátis</a>
          {os.length > 0 && <p className="depois">Sem cartão.</p>}
          <Inclui p="gratis" />
        </article>
        {PAGOS.map((p) => {
          const o = daVez.find((x) => x.plano === p)
          const x = o && desconto(os, o)
          const mes = o && Math.round(o.centavos / CICLO[o.ciclo].meses)
          return (
            <article key={p} className={'oferta' + (p === 'aluno' ? ' nossa' : '')}>
              <header><H>{PLANS[p].name}</H>{p === 'aluno' && <span className="selo">Nossa indicação</span>}</header>
              <p className="quem">{PLANS[p].who}</p>
              {o && mes !== undefined && <div className="preco">
                <p className="valor">{x && <s><span className="sr-only">De </span>{reais(x.mes)}</s>}<span className="grande"><small>R$</small><span aria-hidden="true"><Num v={Math.floor(mes / 100)} /><small>,{String(mes % 100).padStart(2, '0')}</small></span><span className="sr-only">{(mes / 100).toFixed(2).replace('.', ',')}</span></span><span className="mes">por mês</span></p>
                <p className="total">{o.ciclo === 'MONTHLY' ? 'Cobrado todo mês' : `${reais(o.centavos)} cobrados ${CICLO[o.ciclo].todo}`}{x && <b>Economia de {reais(x.poupa)}</b>}</p>
              </div>}
              {acao(p)}
              {o && <p className="depois">{gratis ? `Hoje R$ 0. ${reais(o.centavos)} só em ${dia(gratis)}.` : 'Cancele quando quiser, em Conta.'}</p>}
              <Inclui p={p} />
            </article>
          )
        })}
      </div>
      {!resumo && !!anual?.meses && ciclo !== 'ANNUALLY' && (
        <div className="cupom">
          <p className="canto"><b>{anual.meses}</b>{anual.meses === 1 ? 'mês' : 'meses'} a menos</p>
          <div><H>Um ano pelo preço de {12 - anual.meses} meses</H><p>{PAGOS.flatMap((p) => { const o = os.find((y) => y.plano === p && y.ciclo === 'ANNUALLY'), y = o && desconto(os, o); return y ? [`${reais(y.poupa)} de economia no ${PLANS[p].name}`] : [] }).join(' e ')}, em comparação com 12 mensalidades.</p></div>
          <button className="btn pri" onClick={() => setCiclo('ANNUALLY')}>Ver o preço anual</button>
        </div>
      )}
      {!resumo && !!gratis && (
        <section className="teste" aria-labelledby="teste">
          <H id="teste">Como funcionam os {gratis} dias grátis</H>
          <ol>
            <li><b>Hoje</b><span>Você escolhe o plano, põe o cartão e usa tudo. Paga R$ 0.</span></li>
            <li><b>Antes de {dia(gratis)}</b><span>Não gostou? Cancele em Conta antes da cobrança e não paga nada.</span></li>
            <li><b>{dia(gratis)}</b><span>Gostou? O plano continua, e a primeira cobrança é feita.</span></li>
          </ol>
        </section>
      )}
      {!ENFORCE && <p className="small muted fase">Fase de testes: por enquanto tudo está liberado de graça, no nível Pro, {ligado ? 'com ou sem assinatura' : 'e ainda não há assinatura'}.{l?.teste && ' Ninguém é cobrado de verdade.'}</p>}
    </section>
  )
}
const Inclui = ({ p }: { p: PlanId }) => <div className="inclui"><p>{HERDA[p]}</p><ul>{INCLUI[p].map((t) => <li key={t}><Icon n="check" size={16} />{t}</li>)}</ul></div>
