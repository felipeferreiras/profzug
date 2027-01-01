/** O que não é treino: planos, preferências e dados. */
import { Icon, PieceBadge, type IconName } from '../components/Icon'
import ContaPainel from '../components/ContaPainel'
import Gestao from '../components/Gestao'
import { PLANS } from '../config/plans'
import { useAcesso } from '../lib/acesso'
import { planOf } from '../lib/usage'
import { patenteDe } from '../lib/patentes'
import { useStore } from '../lib/store'

export default function Conta({ args = [] }: { args?: string[] }) {
  const acesso = useAcesso()
  const s = useStore((x) => x)
  const lvl = patenteDe(s)
  if (args[0] === 'gestao') return <Gestao />
  if (acesso === 'fora') return <div className="porta"><h1>Sua conta</h1><ContaPainel args={args} /></div>
  const list: [string, IconName, string, string][] = [
    ['#/progresso', 'temas', 'Progresso', 'O que você já resolve sozinho, as bandeiras e a patente.'],
    ['#/planos', 'planos', 'Planos', `O que cada plano inclui. Você está no nível ${PLANS[planOf(s)].name}.`],
    ['#/config', 'config', 'Configurações', 'Nome, tabuleiro, sons, movimento, login do Lichess e backup.'],
    ['#/conhecer', 'fortaleza', 'Conhecer a plataforma', 'A apresentação, com os cursos e como tudo funciona.'],
  ]
  return (
    <div style={{ maxWidth: 680 }}>
      <div className="page-head"><div><h1>{s.name || 'Conta'}</h1><p className="row" style={{ gap: 8 }}><PieceBadge code={lvl.icon} size={20} />{lvl.nome} · <a href="#/progresso">ver a patente</a></p></div></div>
      <ul className="plan">{list.map(([href, ic, t, d]) => <li key={href}><a href={href}><Icon n={ic} /><span className="grow"><b>{t}</b><span className="small muted">{d}</span></span><Icon n="prox" /></a></li>)}</ul>
      <ContaPainel args={args} />
    </div>
  )
}
