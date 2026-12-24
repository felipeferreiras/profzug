/** Linhas de repertório: as dos estudos da casa e as que o aluno marcou para treinar. */
import { STUDIES } from '../data/studies'
import { parsePgn, mainline, splitPgn, newTree, addMove, toPgn, type GNode } from './pgn'
import type { StudyRef, State } from './store'
import type { Color } from './chessutil'

export interface Line { id: string; title: string; color: Color; pgn: string; own?: boolean }

export function repertoireLines(own: StudyRef[]): Line[] {
  const out: Line[] = []
  for (const s of STUDIES) for (const c of s.chapters) {
    const h = parsePgn(c.pgn).headers
    if (h.Treino) out.push({ id: s.id, title: s.title, color: h.Treino as Color, pgn: c.pgn })
  }
  for (const s of own) {
    const first = splitPgn(s.pgn)[0]
    const tree = parsePgn(first)
    const treino = tree.headers.Treino
    // Só entra no repertório o estudo marcado com [Treino "w"] ou [Treino "b"] e com lances.
    if ((treino === 'w' || treino === 'b') && mainline(tree.root).length > 2) out.push({ id: s.id, title: s.title, color: treino, pgn: first, own: true })
  }
  return out
}

export const posKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

/** Resposta planejada em cada posição. Linha da casa só conta se o aluno já a treinou. */
export function plannedMoves(s: Pick<State, 'studies' | 'repertoire'>, color: Color): Map<string, { san: string; line: string }> {
  const out = new Map<string, { san: string; line: string }>()
  for (const l of repertoireLines(s.studies)) {
    if (l.color !== color || (!l.own && !s.repertoire[l.id])) continue
    const walk = (n: GNode) => {
      const main = n.children[0]
      const key = posKey(n.fen)
      if (main && n.fen.split(' ')[1] === color && !out.has(key)) out.set(key, { san: main.san!, line: l.title })
      n.children.forEach(walk)
    }
    walk(parsePgn(l.pgn).root)
  }
  return out
}

/** Linha nova pronta para o Repertório treinar. */
export function lineStudy(sans: string[], color: Color, title: string, now = Date.now()): StudyRef {
  const t = newTree(undefined, { Event: title, Treino: color })
  let n = t.root
  for (const s of sans) {
    const next = addMove(n, s)
    if (!next) break
    n = next
  }
  return { id: 'rep-' + now.toString(36), title, pgn: toPgn(t), author: '', updated: now, tags: ['Repertório'] }
}
