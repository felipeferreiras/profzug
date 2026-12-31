/** Assinar: só aparece quando o servidor tem pagamento ligado. */
import { useEffect, useRef, useState } from 'react'
import { PLANS, type PlanId } from '../config/plans'
import { assinar, buscarOfertas, carregar, useConta, type Oferta } from '../lib/conta'

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export default function Ofertas() {
  const { d } = useConta()
  const [l, setL] = useState<{ teste: boolean; ofertas: Oferta[] } | null>(null)
  const [err, setErr] = useState('')
  const [indo, setIndo] = useState('')
  const [escolha, setEscolha] = useState<Oferta | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (escolha) { titulo.current?.focus(); titulo.current?.scrollIntoView({ block: 'center' }) } }, [escolha])
  const ligado = !!d?.pagamento
  useEffect(() => { if (!d) void carregar() }, []) // oxlint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ligado) buscarOfertas().then(setL, (e: Error) => setErr(e.message)) }, [ligado])
  if (!ligado) return null
  const a = d!.assinatura
  const ir = (id: string) => { setErr(''); setIndo(id); assinar(id).catch((e: Error) => { setErr(e.message); setIndo('') }) }
  return (
    <section className="mt-g" aria-labelledby="assinar">
      <h2 className="sec" id="assinar">Assinar</h2>
      {l?.teste && <div className="notice"><b>Modo Teste.</b> Os valores são fictícios e ninguém é cobrado. Na página do Abacate Pay, use um cartão de teste, nunca o seu.</div>}
      {err && <div className="notice err mt" role="alert">{err}</div>}
      {l && !l.ofertas.length && <p>Ainda não há plano à venda.</p>}
      {a?.renova && <p>Você já assina o {PLANS[a.plano].name}. Para trocar, cancele em <a href="#/conta">Conta</a> e assine o outro.</p>}
      {escolha && d!.user ? (
        <div className="card col mt">
          <h3 ref={titulo} tabIndex={-1}>Confira antes de pagar</h3>
          <p style={{ margin: 0 }}><b>Plano {PLANS[escolha.plano].name}</b>, {reais(escolha.centavos)} por {escolha.ciclo === 'MONTHLY' ? 'mês' : 'ano'}. Renova sozinho todo {escolha.ciclo === 'MONTHLY' ? 'mês' : 'ano'}, até você cancelar em Conta.</p>
          <p style={{ margin: 0 }}>Na página de pagamento, use o mesmo e-mail da sua conta e confira se está escrito certo: <b style={{ overflowWrap: 'anywhere' }}>{d!.user.email}</b></p>
          <div className="row"><button className="btn pri" disabled={!!indo} onClick={() => ir(escolha.id)}>{indo ? 'Abrindo…' : 'Ir para o pagamento'}</button><button className="btn" disabled={!!indo} onClick={() => { setErr(''); setEscolha(null) }}>Voltar</button></div>
        </div>
      ) : <div className="grid g2 mt">
        {(['aluno', 'pro'] as PlanId[]).map((p) => {
          const os = l?.ofertas.filter((o) => o.plano === p) ?? []
          return !!os.length && (
            <div key={p} className="card col">
              <h3>{PLANS[p].name}</h3>
              {os.map((o) => (
                <div key={o.id} className="row"><span className="grow">{reais(o.centavos)} por {o.ciclo === 'MONTHLY' ? 'mês' : 'ano'}</span>
                  {!d!.user ? <a className="btn sm" href="#/conta">Entrar para assinar</a> : <button className="btn sm" disabled={!!indo || !!a?.renova} aria-label={`Assinar ${PLANS[p].name} por ${o.ciclo === 'MONTHLY' ? 'mês' : 'ano'}`} onClick={() => { setErr(''); setEscolha(o) }}>Assinar</button>}
                </div>
              ))}
            </div>
          )
        })}
      </div>}
      <p className="small muted mt">O pagamento é feito na página do Abacate Pay. Os dados do cartão não passam por aqui. Renova sozinho até você cancelar.</p>
    </section>
  )
}
