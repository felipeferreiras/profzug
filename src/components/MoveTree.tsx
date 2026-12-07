/** Lista de lances com variantes (árvore), NAGs, comentários e classificação do motor. */
import { Fragment } from 'react'
import type { GNode } from '../lib/pgn'
import { NAG_TXT } from '../lib/pgn'
import { sanPt } from '../lib/chessutil'
import { KLASS_INFO, type Klass } from '../lib/review'

interface Props {
  root: GNode
  currentId: string
  onSelect: (id: string) => void
  klass?: Record<string, Klass> // id do nó → classificação
  pt?: boolean
  showComments?: boolean
}

export default function MoveTree({ root, currentId, onSelect, klass, pt = true, showComments = true }: Props) {
  const san = (s: string) => (pt ? sanPt(s) : s)
  const Move = ({ n, num }: { n: GNode; num: boolean }) => {
    const white = n.ply % 2 === 1
    const k = klass?.[n.id]
    return (
      <span className={'mv' + (n.id === currentId ? ' cur' : '')} onClick={() => onSelect(n.id)}>
        {(white || num) && <span className="mvn">{Math.ceil(n.ply / 2)}{white ? '.' : '...'}</span>}
        {san(n.san ?? '')}
        {n.nags.map((g) => <span key={g} className="nag">{NAG_TXT[g] ?? ''}</span>)}
        {k && ['brilhante', 'otimo', 'imprecisao', 'erro', 'capivarada', 'perdido'].includes(k) && (
          <span className="klass-dot" style={{ background: KLASS_INFO[k].color }} title={KLASS_INFO[k].label}>{KLASS_INFO[k].sym}</span>
        )}
      </span>
    )
  }
  const Line = ({ start, first }: { start: GNode; first: GNode }): React.ReactElement => {
    const out: React.ReactNode[] = []
    let node: GNode | undefined = first
    let parent = start
    let forceNum = true
    while (node) {
      out.push(<Move key={node.id} n={node} num={forceNum} />)
      forceNum = false
      if (showComments && node.comment) {
        out.push(<span key={node.id + 'c'} className="cmt">{node.comment}</span>)
        forceNum = true
      }
      const alts: GNode[] = parent.children.slice(1)
      if (parent.children[0] === node && alts.length) {
        out.push(
          <span key={node.id + 'v'} className="vars">
            {alts.map((a) => (
              <span key={a.id} className="var">
                (<Line start={parent} first={a} />)
              </span>
            ))}
          </span>,
        )
        forceNum = true
      }
      parent = node
      node = node.children[0]
    }
    return <Fragment>{out}</Fragment>
  }
  return (
    <div className="movetree">
      {root.comment && <div className="cmt">{root.comment}</div>}
      {root.children[0] ? <Line start={root} first={root.children[0]} /> : <span className="muted">Nenhum lance ainda. Jogue no tabuleiro.</span>}
    </div>
  )
}
