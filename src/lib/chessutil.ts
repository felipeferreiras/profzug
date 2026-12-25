import { Chess, type Square, type Move } from 'chess.js'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const FILES = 'abcdefgh'
export type Color = 'w' | 'b'

export function sqToXY(sq: string, orientation: Color): [number, number] {
  const f = FILES.indexOf(sq[0])
  const r = Number(sq[1]) - 1
  return orientation === 'w' ? [f, 7 - r] : [7 - f, r]
}
export function xyToSq(x: number, y: number, orientation: Color): string {
  const f = orientation === 'w' ? x : 7 - x
  const r = orientation === 'w' ? 7 - y : y
  return FILES[f] + (r + 1)
}

/** Lista de peças no FEN: {sq, p} com p = 'wK', 'bP' ... */
export function piecesFromFen(fen: string): { sq: string; p: string }[] {
  const out: { sq: string; p: string }[] = []
  const rows = fen.split(' ')[0].split('/')
  rows.forEach((row, i) => {
    let f = 0
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch)
      else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b'
        out.push({ sq: FILES[f] + (8 - i), p: color + ch.toUpperCase() })
        f++
      }
    }
  })
  return out
}

export function turnOf(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w'
}

export function safeChess(fen?: string): Chess {
  try {
    return new Chess(fen && fen.length > 120 ? undefined : fen)
  } catch {
    return new Chess()
  }
}

/** Posição em que a partida já acabou: não há o que calcular. `wp` é a barra do ponto de vista das brancas. */
export function endOf(fen: string): { t: string; score: string; wp: number } | null {
  const ch = safeChess(fen)
  if (ch.isCheckmate()) return ch.turn() === 'b' ? { t: 'Xeque-mate. As brancas venceram.', score: '1-0', wp: 100 } : { t: 'Xeque-mate. As pretas venceram.', score: '0-1', wp: 0 }
  if (ch.isStalemate()) return { t: 'Afogamento: empate.', score: '½', wp: 50 }
  if (ch.isInsufficientMaterial()) return { t: 'Empate: não há material para dar mate.', score: '½', wp: 50 }
  if (ch.isGameOver()) return { t: 'Empate pela regra dos 50 lances.', score: '½', wp: 50 }
  return null
}

/** Aplica um lance UCI e retorna o Move (ou null). */
export function playUci(ch: Chess, uci: string): Move | null {
  try {
    return ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined })
  } catch {
    return null
  }
}
export function moveToUci(m: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return m.from + m.to + (m.promotion ?? '')
}

/** Converte uma linha UCI em SAN a partir de uma posição. */
export function uciLineToSan(fen: string, ucis: string[], max = 99): string[] {
  const ch = safeChess(fen)
  const out: string[] = []
  for (const u of ucis.slice(0, max)) {
    const m = playUci(ch, u)
    if (!m) break
    out.push(m.san)
  }
  return out
}

const PT: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'B', N: 'C' }
/** SAN em notação portuguesa (R, D, T, B, C). */
export function sanPt(san: string): string {
  return san.replace(/^[KQRBN]/, (c) => PT[c]).replace(/=([QRBN])/, (_, c) => '=' + PT[c])
}

/** Numera uma linha de SAN: "12. Cf3 Cc6 13. ..." */
export function formatLine(fen: string, sans: string[], pt = true): string {
  const parts = fen.split(' ')
  let n = Number(parts[5] || 1)
  let white = parts[1] !== 'b'
  const out: string[] = []
  sans.forEach((s, i) => {
    const m = pt ? sanPt(s) : s
    if (white) out.push(`${n}. ${m}`)
    else out.push(i === 0 ? `${n}... ${m}` : m)
    if (!white) n++
    white = !white
  })
  return out.join(' ')
}

export const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export function materialOf(fen: string): { w: number; b: number; nonPawn: number } {
  let w = 0, b = 0, nonPawn = 0
  for (const { p } of piecesFromFen(fen)) {
    const v = VALUE[p[1].toLowerCase()]
    if (p[0] === 'w') w += v
    else b += v
    if (p[1] !== 'P' && p[1] !== 'K') nonPawn += v
  }
  return { w, b, nonPawn }
}

/** Fase do jogo pela posição e número do lance. */
export function phaseOf(fen: string, ply: number): 'abertura' | 'meio-jogo' | 'final' {
  const { nonPawn } = materialOf(fen)
  if (nonPawn <= 26) return 'final'
  if (ply <= 20) return 'abertura'
  return 'meio-jogo'
}

export function kingSquare(ch: Chess, color: Color): Square | null {
  const b = ch.board()
  for (const row of b) for (const c of row) if (c && c.type === 'k' && c.color === color) return c.square
  return null
}

export function legalDests(ch: Chess): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const mv of ch.moves({ verbose: true })) {
    const a = m.get(mv.from) ?? []
    a.push(mv.to)
    m.set(mv.from, a)
  }
  return m
}

export function isPromotion(ch: Chess, from: string, to: string): boolean {
  const p = ch.get(from as Square)
  if (!p || p.type !== 'p') return false
  return (p.color === 'w' && to[1] === '8') || (p.color === 'b' && to[1] === '1')
}
