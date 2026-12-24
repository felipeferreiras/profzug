/**
 * Peças penduradas: as que o outro lado pode capturar com lucro, se for a vez dele.
 *
 * Simula as trocas na casa com lances legais, então respeita cravadas, ataques
 * em fila e o rei (que não captura peça defendida). Peões e reis não entram.
 * Este arquivo também é usado por tools/gen_hanging.ts.
 */
import { Chess, type Square } from 'chess.js'
import { VALUE, type Color } from './chessutil'

export interface PieceInfo {
  sq: Square
  type: string
  color: Color
  /** Lucro de quem captura, em pontos (0 = não está pendurada). */
  gain: number
  /** Quem captura com lucro, do mais barato ao mais caro. */
  by: { sq: Square; type: string }[]
  /** Casas do outro lado que atacam a peça, mesmo sem lucro. */
  attackers: Square[]
  defenders: Square[]
}

/** Mesma posição com a vez de `turn`; null se isso for ilegal (rei adversário em xeque). */
function withTurn(fen: string, turn: Color): Chess | null {
  const p = fen.split(' ')
  if (p[1] !== turn) p[3] = '-'
  p[1] = turn
  try {
    const ch = new Chess(p.join(' '))
    const foe: Color = turn === 'w' ? 'b' : 'w'
    const king = ch.findPiece({ type: 'k', color: foe })[0]
    return king && ch.isAttacked(king, turn) ? null : ch
  } catch {
    return null
  }
}

/** Lucro de cada captura legal em `sq` para quem joga, contando as recapturas. */
function captures(ch: Chess, sq: Square): { from: Square; type: string; gain: number }[] {
  const out: { from: Square; type: string; gain: number }[] = []
  for (const m of ch.moves({ verbose: true })) {
    if (m.to !== sq || !m.captured || m.isEnPassant()) continue
    if (m.promotion && m.promotion !== 'q') continue
    const won = VALUE[m.captured] + (m.promotion ? VALUE.q - VALUE.p : 0)
    ch.move(m)
    const back = Math.max(0, ...captures(ch, sq).map((c) => c.gain))
    ch.undo()
    out.push({ from: m.from, type: m.piece, gain: won - back })
  }
  return out
}

/** Todas as peças (sem peões nem reis) com o que as ataca e defende; null se a posição não serve. */
export function inspect(fen: string): PieceInfo[] | null {
  const sides = { w: withTurn(fen, 'w'), b: withTurn(fen, 'b') }
  if (!sides.w || !sides.b) return null
  const out: PieceInfo[] = []
  for (const row of sides.w.board()) for (const c of row) {
    if (!c || c.type === 'p' || c.type === 'k') continue
    const foe: Color = c.color === 'w' ? 'b' : 'w'
    const good = captures(sides[foe]!, c.square).filter((x) => x.gain > 0)
    out.push({
      sq: c.square,
      type: c.type,
      color: c.color,
      gain: Math.max(0, ...good.map((x) => x.gain)),
      by: good.sort((a, b) => b.gain - a.gain || VALUE[a.type] - VALUE[b.type]).map((x) => ({ sq: x.from, type: x.type })),
      attackers: sides.w.attackers(c.square, foe),
      defenders: sides.w.attackers(c.square, c.color),
    })
  }
  return out
}

export const hangingOf = (list: PieceInfo[]) => list.filter((p) => p.gain > 0)

/** 0 = nenhuma; 1 = uma, sem defesa; 2 = duas, ou uma mal defendida; 3 = o resto. */
export function levelOfPosition(list: PieceInfo[]): 0 | 1 | 2 | 3 {
  const h = hangingOf(list)
  if (!h.length) return 0
  const loose = h.every((p) => !p.defenders.length)
  if (h.length === 1) return loose ? 1 : 2
  return h.length === 2 && loose ? 2 : 3
}
