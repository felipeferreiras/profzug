/** O que não é treino: planos, preferências e dados. */
import { Icon, PieceBadge, type IconName } from '../components/Icon'
import { PLANS } from '../config/plans'
import { planOf } from '../lib/usage'
import { levelOf, useStore } from '../lib/store'

export default function Conta() {
  const s = useStore((x) => x)
  const lvl = levelOf(s.xp)
  const list: [string, IconName, string, string][] = [
    ['#/planos', 'planos', 'Planos', `O que cada plano inclui. Você está no nível ${PLANS[planOf(s)].name}.`],
    ['#/config', 'config', 'Configurações', 'Nome, tabuleiro, sons, movimento, login do Lichess e backup.'],
    ['#/conhecer', 'fortaleza', 'Conhecer a plataforma', 'A apresentação, com os cursos e como tudo funciona.'],
  ]
  return (
    <div style={{ maxWidth: 680 }}>
      <div className="page-head"><div><h1>{s.name || 'Conta'}</h1><p className="row" style={{ gap: 8 }}><PieceBadge code={lvl.icon} size={20} />{lvl.name} · {s.xp} XP</p></div></div>
      <ul className="plan">{list.map(([href, ic, t, d]) => <li key={href}><a href={href}><Icon n={ic} /><span className="grow"><b>{t}</b><span className="small muted">{d}</span></span><Icon n="prox" /></a></li>)}</ul>
      <p className="small muted mt">Ainda não há login: tudo fica guardado só neste navegador. Para levar o progresso a outro aparelho, use o backup em Configurações.</p>
    </div>
  )
}
