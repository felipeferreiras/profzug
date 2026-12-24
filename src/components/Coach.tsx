/** Caixa de orientação do treino: texto direto, sem personagem. */
import { Icon, type IconName } from './Icon'

export type Tone = 'neutro' | 'certo' | 'atencao' | 'pensar'
const TONE_ICON: Record<Tone, IconName> = { neutro: 'dica', certo: 'check', atencao: 'alerta', pensar: 'dica' }

export default function Coach({ text, tone = 'neutro', compact }: { text: React.ReactNode; tone?: Tone; compact?: boolean }) {
  return (
    <div className={'coach t-' + tone + (compact ? ' compact' : '')} role="status">
      <Icon n={TONE_ICON[tone]} size={compact ? 16 : 18} />
      <div className="coach-text">{text}</div>
    </div>
  )
}
