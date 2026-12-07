/** Navegação numa árvore de partida (setas do teclado, ir para nó, jogar lance). */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { addMove, findPath, mainline, type GameTree, type GNode } from './pgn'
import { sfxForSan } from './sound'

export function useTree(initial: GameTree, opts: { keys?: boolean } = {}) {
  const [tree, setTree] = useState<GameTree>(initial)
  const [curId, setCurId] = useState(initial.root.id)
  const [, force] = useState(0)
  const path = useMemo(() => findPath(tree.root, curId) ?? [tree.root], [tree, curId])
  const node = path[path.length - 1]
  const refresh = () => force((x) => x + 1)

  const load = useCallback((t: GameTree, toEnd = false) => {
    setTree(t)
    const ml = mainline(t.root)
    setCurId(toEnd ? ml[ml.length - 1].id : t.root.id)
  }, [])
  const play = useCallback(
    (from: string, to: string, promotion?: string): GNode | null => {
      const child = addMove(node, { from, to, promotion })
      if (child) {
        sfxForSan(child.san ?? '')
        setCurId(child.id)
        refresh()
      }
      return child
    },
    [node],
  )
  const goTo = (id: string) => setCurId(id)
  const prev = () => path.length > 1 && setCurId(path[path.length - 2].id)
  const next = () => {
    const c = node.children[0]
    if (c) {
      sfxForSan(c.san ?? '')
      setCurId(c.id)
    }
  }
  const first = () => setCurId(tree.root.id)
  const last = () => {
    let n = node
    while (n.children[0]) n = n.children[0]
    setCurId(n.id)
  }
  useEffect(() => {
    if (opts.keys === false) return
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowUp' || e.key === 'Home') first()
      else if (e.key === 'ArrowDown' || e.key === 'End') last()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  })
  return { tree, setTree, node, path, curId, goTo, play, prev, next, first, last, load, refresh }
}
