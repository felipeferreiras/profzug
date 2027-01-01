/** "E agora?": o próximo passo ao terminar uma lição, um final, uma linha ou um estudo. */
import { useStore } from '../lib/store'
import { Icon, type IconName } from './Icon'

export interface Step { href?: string; onClick?: () => void; label: string; icon?: IconName }

export default function NextSteps({ steps, title = 'Próximo passo' }: { steps: (Step | false | null | undefined)[]; title?: string }) {
  // terminado o primeiro treino, o caminho é a trilha
  const primeiro = useStore((s) => s.trilha.primeiro)
  const list = [primeiro && { href: '#/trilha', label: 'Ver a minha trilha', icon: 'treinos' as const }, ...steps].filter(Boolean) as Step[]
  if (!list.length) return null
  return (
    <div className="next-steps">
      <span className="meta">{title}</span>
      <div className="row">
        {list.map((s, i) => {
          const cls = 'btn' + (i === 0 ? ' gold' : '')
          const body = <>{s.icon && <Icon n={s.icon} />}{s.label}</>
          return s.href ? <a key={i} className={cls} href={s.href}>{body}</a> : <button key={i} className={cls} onClick={s.onClick}>{body}</button>
        })}
      </div>
    </div>
  )
}
