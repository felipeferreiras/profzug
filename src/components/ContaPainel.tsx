/** Entrar, criar conta, guardar o progresso e cuidar da assinatura. */
import { useEffect, useState } from 'react'
import { PLANS } from '../config/plans'
import { abrirPortal, atualizar, cancelar, carregar, criar, entrar, excluir, novaSenha, pedirSenha, retomar, sair, trocarSenha, usarConvite, useConta } from '../lib/conta'
import Form, { Campo, v } from './Form'
import { go, toast } from '../lib/router'
import { useDemo } from '../lib/store'

const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR')

export function Entrada({ convite, compra, criarJa }: { convite?: string; compra?: boolean; /** abre direto no cadastro */ criarJa?: boolean }) {
  const { d, aviso } = useConta()
  const [modo, setModo] = useState<'entrar' | 'criar' | 'esqueci' | 'confirmar'>(convite || compra || criarJa ? 'criar' : 'entrar')
  if (modo === 'confirmar') return <div className="card col"><h2>Confirme seu e-mail</h2><p style={{ margin: 0 }}>Mandamos um link. Abra-o neste aparelho para entrar direto. Se não chegar em alguns minutos, olhe o lixo eletrônico.{convite && ' Depois, abra o link do convite de novo para ativar o plano.'}</p><div><button className="btn" onClick={() => setModo('entrar')}>Já confirmei</button></div></div>
  if (modo === 'esqueci') return (
    <div className="card col">
      <h2>Trocar a senha</h2>
      <Form botao="Mandar o link" onSend={async (f) => { await pedirSenha(v(f, 'email')); toast('Se houver uma conta com esse e-mail, o link chega em alguns minutos.'); setModo('entrar') }} extra={<button type="button" className="btn ghost" onClick={() => setModo('entrar')}>Voltar</button>}>
        <Campo n="email" t="E-mail da conta" type="email" autoComplete="email" />
      </Form>
    </div>
  )
  if (modo === 'criar') return (
    <div className="card col">
      <h2>Criar conta</h2>
      {d!.cadastro === 'fechado' && !convite ? <><p style={{ margin: 0 }}>O cadastro ainda não está aberto.</p><div><button className="btn" onClick={() => setModo('entrar')}>Voltar</button></div></> : (
        <Form botao="Criar conta" onSend={async (f) => { if (await criar(v(f, 'nome'), v(f, 'email'), v(f, 'senha'), convite ?? v(f, 'convite'))) setModo('confirmar') }} extra={<button type="button" className="btn ghost" onClick={() => setModo('entrar')}>Já tenho conta</button>}>
          <Campo n="nome" t="Nome (opcional)" autoComplete="name" required={false} maxLength={60} />
          <Campo n="email" t="E-mail" type="email" autoComplete="email" />
          <Campo n="senha" t="Senha (10 caracteres ou mais)" type="password" autoComplete="new-password" minLength={10} maxLength={128} />
          {d!.cadastro === 'convite' && !convite && <Campo n="convite" t="Código de convite" autoComplete="off" />}
          {!d!.email && <p className="small muted" style={{ margin: 0 }}>Guarde bem a senha: ainda não há como recuperá-la por e-mail.</p>}
        </Form>
      )}
    </div>
  )
  return (
    <div className="card col">
      <h2>Entrar</h2>
      {aviso && <div className="notice">{aviso}</div>}
      <p className="small muted" style={{ margin: 0 }}>Com uma conta, o progresso fica guardado e aparece em qualquer aparelho.</p>
      <Form botao="Entrar" onSend={(f) => entrar(v(f, 'email'), v(f, 'senha'))} extra={<>{(convite || d!.cadastro !== 'fechado') && <button type="button" className="btn" onClick={() => setModo('criar')}>Criar conta</button>}{d!.email && <button type="button" className="btn ghost" onClick={() => setModo('esqueci')}>Esqueci a senha</button>}</>}>
        <Campo n="email" t="E-mail" type="email" autoComplete="email" />
        <Campo n="senha" t="Senha" type="password" autoComplete="current-password" />
      </Form>
    </div>
  )
}

/** Quem recebeu um ano de plano ativa aqui, já dentro da conta certa. */
function Convite({ codigo }: { codigo: string }) {
  const { d } = useConta()
  if (!d?.user) return <div className="notice"><b>Você ganhou um ano de plano.</b> Crie a sua conta, ou entre na que já tem, para ativar. Não pede cartão e não há cobrança no fim.</div>
  return (
    <div className="card col">
      <h2>Você ganhou um ano de plano</h2>
      <Form botao="Ativar nesta conta" extra={<a className="btn ghost" href="#/conta">Agora não</a>} onSend={async () => { const r = await usarConvite(codigo); toast(`Plano ${PLANS[r.plano].name} ativado até ${dia(r.ate)}.`); go('/conta') }}>
        <p style={{ margin: 0 }}>Vai para <b style={{ overflowWrap: 'anywhere' }}>{d.user.email}</b>. Não pede cartão e não há cobrança no fim. O convite só pode ser usado uma vez.</p>
      </Form>
    </div>
  )
}

/** Criou a conta no meio da compra: volta para o plano escolhido assim que o progresso estiver guardado. */
function Seguir({ oferta }: { oferta: string }) {
  const { d, nuvem } = useConta()
  const pronto = !!d?.user && (nuvem === 'ok' || nuvem === 'erro')
  useEffect(() => { if (pronto) go(`/planos/${oferta}`) }, [pronto, oferta])
  return d?.user ? null : <div className="notice"><b>Falta um passo.</b> Crie a sua conta, ou entre na que já tem, e você volta ao plano escolhido.</div>
}

function Dentro({ pagamento }: { pagamento: boolean }) {
  const { d, nuvem, em, aviso, outroDono } = useConta()
  const [aba, setAba] = useState<'' | 'sair' | 'senha' | 'excluir' | 'cancelar'>('')
  const [err, setErr] = useState('')
  const [voltas, setVoltas] = useState(0)
  const a = d!.assinatura
  const espera = pagamento && a?.plano === 'gratis'
  // o cartão pode levar alguns segundos para ser confirmado
  useEffect(() => {
    if (!espera || voltas >= 8) return
    const t = window.setTimeout(() => void carregar(true).then(() => setVoltas((n) => n + 1)), voltas ? 5000 : 0)
    return () => window.clearTimeout(t)
  }, [espera, voltas])
  const fazer = (f: () => Promise<unknown>) => () => { setErr(''); f().catch((e: Error) => setErr(e.message)) }
  return (
    <>
      {pagamento && <div className={'notice' + (espera ? '' : ' ok')} role="status">{!espera ? a!.gratuito ? `Teste grátis do ${PLANS[a!.plano].name} ativado. A primeira cobrança é em ${dia(a!.ate!)}, se você não cancelar antes.` : `Pagamento confirmado. Seu plano é o ${PLANS[a!.plano].name}.` : voltas < 8 ? 'Conferindo o pagamento…' : 'O pagamento ainda não foi confirmado. Quando for, o plano muda sozinho; não precisa pagar de novo.'}{!espera && d!.pagamento === 'teste' && ' Estamos no Modo Teste: nada é cobrado de verdade.'}</div>}
      {nuvem === 'escolher' && (
        <div className="card col" role="group" aria-label="Escolher o progresso">
          <h2>{outroDono ? 'O progresso deste navegador é de outra conta' : 'Há progresso aqui e na conta'}</h2>
          <p style={{ margin: 0 }}>{outroDono ? 'Se este aparelho é dividido com alguém, use só o da sua conta. O que está aqui sai deste navegador.' : 'Juntar soma os treinos dos dois e, em cada posição de revisão, fica com a mais recente.'}</p>
          <div className="row">{outroDono ? <><button className="btn pri" onClick={() => void atualizar('conta')}>Usar o da minha conta</button><button className="btn" onClick={() => void atualizar('juntar')}>Juntar os dois</button></> : <><button className="btn pri" onClick={() => void atualizar('juntar')}>Juntar os dois</button><button className="btn" onClick={() => void atualizar('conta')}>Usar só o da conta</button></>}</div>
        </div>
      )}
      <div className="card col">
        <h2>Sua conta</h2>
        <p style={{ margin: 0 }}>{d!.user!.nome} · {d!.user!.email}</p>
        <div className="row">
          <span className="grow small" role="status">{nuvem === 'indo' ? 'Guardando o progresso…' : nuvem === 'ok' ? `Progresso guardado às ${new Date(em!).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : nuvem === 'erro' ? aviso : nuvem === 'escolher' ? 'O progresso espera a sua escolha.' : ''}</span>
          <button className="btn sm" disabled={nuvem === 'indo' || nuvem === 'escolher'} onClick={() => void atualizar()}>Guardar agora</button>
        </div>
        {a && (d!.pagamento || a.convidado) && (
          <div className="row">
            <span className="grow">Plano {PLANS[a.plano].name}{d!.pagamento === 'teste' && a.plano !== 'gratis' && !a.convidado && ' (teste)'}{a.ate && <span className="small muted"> · {a.convidado ? `convite, vale até ${dia(a.ate)}, sem cobrança` : a.atraso ? `renovação recusada, vale até ${dia(a.ate)}` : a.gratuito && a.renova ? `dias grátis, primeira cobrança em ${dia(a.ate)}` : a.renova ? `renova em ${dia(a.ate)}` : `cancelado, vale até ${dia(a.ate)}`}</span>}</span>
            {a.plano === 'gratis' ? <a className="btn sm" href="#/planos">Ver planos</a> : !a.convidado && <button className="btn sm" onClick={fazer(abrirPortal)}>Cartão e recibos</button>}
            {a.plano !== 'gratis' && !a.renova && !a.convidado && <button className="btn sm" onClick={fazer(async () => { await retomar(); toast('Assinatura retomada.') })}>Retomar assinatura</button>}
            {a.renova && <button className="btn sm ghost" aria-expanded={aba === 'cancelar'} onClick={() => { setErr(''); setAba(aba === 'cancelar' ? '' : 'cancelar') }}>Cancelar assinatura</button>}
          </div>
        )}
        {a?.atraso && d!.pagamento && <div className="notice err" role="status">O cartão recusou a renovação. Troque-o em Cartão e recibos para não perder o plano.</div>}
        {aba === 'cancelar' && a?.renova && <div className="notice"><Form botao="Confirmar cancelamento" extra={<button type="button" className="btn" onClick={() => setAba('')}>Manter plano</button>} onSend={async () => { await cancelar(); setAba(''); toast('Assinatura cancelada. Não haverá novas cobranças.') }}><b>Cancelar o plano {PLANS[a.plano].name}?</b><p style={{ margin: 0 }}>Não haverá novas cobranças.{a.atraso ? ' Como a última renovação não foi paga, o plano termina agora.' : a.ate && ` Você continua com o plano até ${dia(a.ate)}. ${a.gratuito ? 'Cancelando agora, nada é cobrado.' : 'Até lá, dá para retomar sem pagar de novo.'}`}</p></Form></div>}
        {d!.admin && <div className="row"><span className="grow">Dias grátis, cupons e convites</span><a className="btn sm" href="#/conta/gestao">Abrir a gestão</a></div>}
        <div className="row">{([['senha', 'Trocar a senha'], ['sair', 'Sair'], ['excluir', 'Excluir a conta']] as const).map(([k, t]) => <button key={k} className="btn sm ghost" aria-expanded={aba === k} onClick={() => { setErr(''); setAba(aba === k ? '' : k) }}>{t}</button>)}</div>
        {aba === 'sair' && <div className="notice col"><span>O que fazer com o progresso que está neste navegador? Na conta ele continua.</span><div className="row"><button className="btn sm" onClick={fazer(() => sair())}>Sair e manter aqui</button><button className="btn sm" onClick={fazer(() => sair(true))}>Sair e apagar daqui</button></div></div>}
        {aba === 'senha' && <Form botao="Trocar a senha" onSend={async (f) => { await trocarSenha(v(f, 'atual'), v(f, 'nova')); setAba(''); toast('Senha trocada. Os outros aparelhos saíram da conta.') }}><Campo n="atual" t="Senha atual" type="password" autoComplete="current-password" /><Campo n="nova" t="Senha nova (10 caracteres ou mais)" type="password" autoComplete="new-password" minLength={10} maxLength={128} /></Form>}
        {aba === 'excluir' && <Form botao="Excluir para sempre" onSend={async (f) => { await excluir(v(f, 'senha')); toast('Conta excluída') }}><p style={{ margin: 0 }}>Apaga do servidor o cadastro e todo o progresso guardado{a?.renova ? ', e cancela a assinatura agora' : ''}. Não tem volta. O que está neste navegador continua aqui.</p><Campo n="senha" t="Sua senha" type="password" autoComplete="current-password" /></Form>}
        {err && <div className="notice err" role="alert">{err}</div>}
      </div>
    </>
  )
}

export default function ContaPainel({ args }: { args: string[] }) {
  const { d, falhou } = useConta()
  const demo = useDemo()
  useEffect(() => { void carregar(args[0] === 'pagamento') }, [args[0]]) // oxlint-disable-line react-hooks/exhaustive-deps
  if (demo) return <p className="small muted mt">Você está na demonstração. Saia dela para usar a sua conta.</p>
  if (falhou && !d) return <div className="notice mt row"><span className="grow">Não consegui falar com o servidor das contas. O seu progresso continua neste navegador.</span><button className="btn sm" onClick={() => void carregar()}>Tentar de novo</button></div>
  if (!d) return null
  if (!d.ativo) return <p className="small muted mt">Ainda não há login: tudo fica guardado só neste navegador. Para levar o progresso a outro aparelho, use o backup em Configurações.</p>
  if (args[0] === 'senha' && args[1]) return (
    <div className="card col mt"><h2>Escolher a senha nova</h2>
      <Form botao="Salvar a senha" onSend={async (f) => { await novaSenha(args[1], v(f, 'nova')); toast('Senha trocada. Entre com ela.'); go('/conta') }}><Campo n="nova" t="Senha nova (10 caracteres ou mais)" type="password" autoComplete="new-password" minLength={10} maxLength={128} /></Form>
    </div>
  )
  const convite = args[0] === 'convite' && args[1] ? args[1] : undefined
  const compra = args[0] === 'assinar' && /^[a-z-]{1,40}$/.test(args[1] ?? '') ? args[1] : undefined
  return <div className="col mt" style={{ gap: 16 }}>{convite && <Convite codigo={convite} />}{compra && <Seguir oferta={compra} />}{d.user ? <Dentro pagamento={args[0] === 'pagamento'} /> : <Entrada key={convite ?? compra} convite={convite} compra={!!compra} />}</div>
}
