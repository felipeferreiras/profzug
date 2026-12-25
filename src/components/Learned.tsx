/** Três números que não se misturam: sozinho, com dica e com a solução aberta. */
import Num from './Num'
import { totalOf, type Counts } from '../lib/aprendizado'

/** A mesma conta em uma faixa só: verde sozinho, creme com ajuda, terra com a solução. */
export function Barra({ c }: { c: Counts }) {
  return <div className="learned-bar" aria-hidden>{([['a', c.primeira], ['b', c.dica + c.nova], ['c', c.solucao + c.erro]] as const).map(([k, v]) => v > 0 && <i key={k} className={'k-' + k} style={{ flexGrow: v }} />)}</div>
}

export default function Learned({ c }: { c: Counts }) {
  const n = totalOf(c)
  const rows: [string, number, string][] = [['Acertos de primeira', c.primeira, 'a'], ['Acertos com dica', c.dica, 'b'], ['Soluções consultadas', c.solucao, 'c']]
  const rest = [c.nova && `${c.nova} ${c.nova === 1 ? 'acerto' : 'acertos'} depois de errar`, c.erro && `${c.erro} sem resolver`].filter(Boolean)
  return (
    <div className="learned">
      <dl>{rows.map(([t, v, k]) => <div key={k} className={'k-' + k}><dt>{t}</dt><dd><Num v={v} /></dd></div>)}</dl>
      {n > 0 && <Barra c={c} />}
      {rest.length > 0 && <p className="small muted" style={{ margin: 0 }}>E mais {rest.join(' e ')}.</p>}
    </div>
  )
}
