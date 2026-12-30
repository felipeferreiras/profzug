/** Uma posição montada à mão ou lida de uma imagem: das casas para um FEN conferido. */
import { Chess } from 'chess.js'
import { piecesFromFen, type Color } from './chessutil'

export type Pieces = Record<string, string>
const FILES = 'abcdefgh'
export const fromFen = (fen: string): Pieces => Object.fromEntries(piecesFromFen(fen).map((x) => [x.sq, x.p]))
/** `cells` vai da quina de cima à esquerda da imagem; `black`: as pretas estão embaixo. */
export const cellSq = (i: number, black: boolean) => (black ? FILES[7 - (i % 8)] + ((i >> 3) + 1) : FILES[i % 8] + (8 - (i >> 3)))
export const fromCells = (cells: (string | null)[], black: boolean): Pieces => Object.fromEntries(cells.flatMap((p, i) => (p ? [[cellSq(i, black), p]] : [])))
/** Gira o tabuleiro: a8 vira h1. */
export const spin = (p: Pieces): Pieces => Object.fromEntries(Object.entries(p).map(([s, x]) => [FILES[7 - FILES.indexOf(s[0])] + (9 - +s[1]), x]))
/** Roques que as casas do rei e das torres ainda permitem. */
export const castles = (p: Pieces) => (p.e1 === 'wK' ? (p.h1 === 'wR' ? 'K' : '') + (p.a1 === 'wR' ? 'Q' : '') : '') + (p.e8 === 'bK' ? (p.h8 === 'bR' ? 'k' : '') + (p.a8 === 'bR' ? 'q' : '') : '')
export function placement(p: Pieces): string {
  return Array.from({ length: 8 }, (_, r) => {
    let row = '', gap = 0
    for (const f of FILES) {
      const x = p[f + (8 - r)]
      if (!x) { gap++; continue }
      row += (gap || '') + (x[0] === 'w' ? x[1] : x[1].toLowerCase())
      gap = 0
    }
    return row + (gap || '')
  }).join('/')
}
export function build(p: Pieces, turn: Color, castling: string): { fen: string; error?: string } {
  const ok = [...castling].filter((c) => castles(p).includes(c)).join('') || '-'
  const fen = `${placement(p)} ${turn} ${ok} - 0 1`
  const n = (x: string) => Object.values(p).filter((y) => y === x).length
  if (n('wK') !== 1) return { fen, error: n('wK') ? 'Há mais de um rei branco.' : 'Falta o rei branco.' }
  if (n('bK') !== 1) return { fen, error: n('bK') ? 'Há mais de um rei preto.' : 'Falta o rei preto.' }
  if (Object.entries(p).some(([s, x]) => x[1] === 'P' && (s[1] === '1' || s[1] === '8'))) return { fen, error: 'Há peão na primeira ou na última fila.' }
  try {
    // o rei de quem não joga não pode estar em xeque
    const ch = new Chess(`${placement(p)} ${turn === 'w' ? 'b' : 'w'} - - 0 1`)
    if (ch.inCheck()) return { fen, error: `O rei ${turn === 'w' ? 'preto' : 'branco'} está em xeque e a vez é ${turn === 'w' ? 'das brancas' : 'das pretas'}. Confira a posição ou troque quem joga.` }
    new Chess(fen)
  } catch {
    return { fen, error: 'Essa posição não é possível.' }
  }
  return { fen }
}
