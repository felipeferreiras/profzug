/** Gestão: dias grátis, cupons e convites com um ano de plano. O servidor só responde à conta de ADMIN_EMAIL. */
import { useEffect, useState } from 'react'
import { PLANS } from '../config/plans'
import { carregar, gerir, lerPainel, type Painel } from '../lib/conta'
import { toast } from '../lib/router'
import Form, { Campo, v } from './Form'

const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR')
type Convite = Painel['convites'][number]
const estado = (c: Convite) => c.cancelada ? 'Cancelado' : !c.ate ? 'Ainda não usado' : c.ate < Date.now() ? `Terminou em ${dia(c.ate)}` : `${c.email}, até ${dia(c.ate)}`

export default function Gestao() {
  const [p, setP] = useState<Painel | null>(null)
  const [err, setErr] = useState('')
  const [link, setLink] = useState('')
  const [fim, setFim] = useState('')
  const [vez, setVez] = useState(0)
  const ler = () => lerPainel().then((x) => { setP(x); setErr('') }, (e: Error) => setErr(e.message))
  useEffect(() => { void carregar(); void ler() }, [])
  const fazer = async (acao: { acao: string } & Record<string, unknown>, ok: string) => { const r = await gerir(acao); await ler(); setVez((n) => n + 1); setFim(''); toast(ok); return r }
  const tentar = (...a: Parameters<typeof fazer>) => void fazer(...a).catch((e: Error) => setErr(e.message))
  const encerrar = (id: string, acao: string, nome: string, ok: string) => fim === id
    ? <><button className="btn sm pri" onClick={() => tentar({ acao, id }, ok)}>Confirmar</button><button className="btn sm" onClick={() => setFim('')}>Manter</button></>
    : <button className="btn sm ghost" aria-label={`Encerrar ${nome}`} onClick={() => setFim(id)}>Encerrar</button>
  return (
    <div className="col" style={{ maxWidth: 760, gap: 16 }}>
      <div className="page-head"><div><h1>Gestão</h1><p><a href="#/conta">Voltar para Conta</a></p></div></div>
      {err && <div className="notice err" role="alert">{err === 'Não encontrado.' ? 'Esta conta não administra a plataforma.' : err}</div>}
      {p && <>
        {p.pagamento !== 'real' && <div className="notice">{p.pagamento ? <><b>Modo Teste.</b> Cupons e assinaturas daqui não valem quando o pagamento real for ligado. Os convites continuam valendo.</> : 'O pagamento está desligado: só os convites funcionam.'}</div>}

        <section className="card col" aria-labelledby="g-gratis">
          <h2 id="g-gratis">{p.dias} dias grátis</h2>
          <p style={{ margin: 0 }}>Vale para todos os planos, uma vez por conta. O aluno põe o cartão, usa {p.dias} dias e a cobrança vem em seguida, se não cancelar.</p>
          <div className="row"><span className="grow">{p.gratis ? 'Ligado para novas assinaturas.' : 'Desligado.'}</span><button className={'btn' + (p.gratis ? '' : ' pri')} onClick={() => tentar({ acao: 'gratis', ligado: !p.gratis }, p.gratis ? 'Dias grátis desligados' : 'Dias grátis ligados')}>{p.gratis ? 'Desligar' : 'Ligar'}</button></div>
          <p className="small muted" style={{ margin: 0 }}>Desligar não muda nada para quem já começou.</p>
        </section>

        {p.pagamento && <section className="card col" aria-labelledby="g-cupom">
          <h2 id="g-cupom">Cupons</h2>
          <p style={{ margin: 0 }}>O desconto vale na primeira cobrança: o primeiro mês, os primeiros 3 meses ou o primeiro ano. Depois, volta ao preço normal.</p>
          <Form key={`c${vez}`} botao="Criar cupom" onSend={(f) => fazer({ acao: 'cupom', codigo: v(f, 'codigo'), desconto: Number(v(f, 'desconto')), dias: Number(v(f, 'dias')), limite: v(f, 'limite') ? Number(v(f, 'limite')) : null }, 'Cupom criado')}>
            <div className="grid g2">
              <Campo n="codigo" t="Código" autoComplete="off" minLength={4} maxLength={20} placeholder="XADREZ30" />
              <Campo n="desconto" t="Desconto (%)" type="number" min={1} max={100} />
              <Campo n="dias" t="Aceito por quantos dias" type="number" min={1} max={365} defaultValue={30} />
              <Campo n="limite" t="Limite de usos (opcional)" type="number" min={1} required={false} />
            </div>
          </Form>
          {!!p.cupons.length && <ul className="plan">{p.cupons.map((c) => { const vale = c.ativo && c.ate > Date.now(); return <li key={c.id}><div className="row"><span className="grow"><b>{c.codigo} · {c.desconto}%</b><span className="small muted">{vale ? `Até ${dia(c.ate)}` : 'Encerrado'} · {c.usos}{c.limite ? ` de ${c.limite}` : ''} {c.usos === 1 && !c.limite ? 'uso' : 'usos'}</span></span>{vale && encerrar(c.id, 'cupom-fim', `o cupom ${c.codigo}`, 'Cupom encerrado')}</div></li> })}</ul>}
        </section>}

        <section className="card col" aria-labelledby="g-convite">
          <h2 id="g-convite">Convites com um ano de plano</h2>
          <p style={{ margin: 0 }}>Cada link serve para uma pessoa. O ano começa quando ela ativa, sem cartão e sem cobrança no fim. Quem não tem conta cria por ele.</p>
          <Form key={`v${vez}`} botao="Criar convite" onSend={async (f) => { const r = await fazer({ acao: 'convite', para: v(f, 'para'), plano: v(f, 'plano') }, 'Convite criado'); setLink(r.link!) }}>
            <div className="grid g2">
              <Campo n="para" t="Para quem (só você vê)" autoComplete="off" maxLength={80} />
              <div><label className="lbl" htmlFor="c-plano">Plano</label><select id="c-plano" name="plano" className="input" defaultValue="pro"><option value="pro">{PLANS.pro.name}</option><option value="aluno">{PLANS.aluno.name}</option></select></div>
            </div>
          </Form>
          {link && <div className="notice ok col"><b>Copie agora: o link não aparece de novo.</b><input className="input" readOnly aria-label="Link do convite" value={link} onFocus={(e) => e.currentTarget.select()} /><div><button className="btn sm" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copiado'), () => toast('Selecione o link e copie'))}>Copiar link</button></div></div>}
          {!!p.convites.length && <ul className="plan">{p.convites.map((c) => <li key={c.id}><div className="row"><span className="grow" style={{ overflowWrap: 'anywhere' }}><b>{c.para} · {PLANS[c.plano].name}</b><span className="small muted">{estado(c)}</span></span>{!c.cancelada && (!c.ate || c.ate > Date.now()) && encerrar(c.id, 'convite-fim', `o convite de ${c.para}`, 'Convite encerrado')}</div></li>)}</ul>}
        </section>
      </>}
    </div>
  )
}
