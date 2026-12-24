/** Laboratório de visão: perguntas com resposta calculada no tabuleiro, sem motor. */
import type { Square } from 'chess.js'
import { safeChess, piecesFromFen, moveToUci, sanPt, turnOf, FILES, type Color } from './chessutil'
import type { BankPuzzle } from './bank'

export type VisionMode = 'xeques' | 'capturas' | 'fuga' | 'contar' | 'memoria' | 'coordenadas' | 'cegas'
export const VISION: Record<VisionMode, { label: string; what: string }> = {
  xeques: { label: 'Todos os xeques', what: 'Marque cada casa em que um lance dá xeque agora.' },
  capturas: { label: 'Todas as capturas', what: 'Marque cada peça do adversário que pode ser capturada agora.' },
  fuga: { label: 'Casas de fuga', what: 'Marque as casas para onde o rei pode ir.' },
  contar: { label: 'Atacantes e defensores', what: 'Conte quem ataca e quem defende a casa marcada.' },
  memoria: { label: 'Memória da posição', what: 'Olhe a posição por alguns segundos e depois diga onde estava cada peça.' },
  coordenadas: { label: 'Coordenadas', what: 'Toque na casa pedida, sem letras nem números no tabuleiro.' },
  cegas: { label: 'Tática às cegas', what: 'Leia onde estão as peças e resolva sem vê-las.' },
}
const NAMES: Record<string, string> = { K: 'Rei', Q: 'Dama', R: 'Torre', B: 'Bispo', N: 'Cavalo', P: 'Peão' }
export const nameOf = (p: string) => `${NAMES[p[1]]} ${p[1] === 'Q' || p[1] === 'R' ? (p[0] === 'w' ? 'branca' : 'preta') : p[0] === 'w' ? 'branco' : 'preto'}`

export interface VisionQ {
  fen: string
  side: Color
  ask: string
  /** marcar casas */
  squares?: string[]
  /** contar: [atacantes, defensores] da casa `focus` */
  focus?: string
  counts?: [number, number]
  /** memória: peças a localizar */
  recall?: { sq: string; p: string }[]
  /** às cegas */
  options?: string[]
  answer?: string
}
const shuffle = <T,>(a: T[], rnd: () => number) => a.map((x) => [rnd(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])

/** Devolve null se a posição não serve para o exercício. `level` de 1 a 3. */
export function makeQ(mode: VisionMode, p: BankPuzzle, level = 1, rnd = Math.random): VisionQ | null {
  const ch = safeChess(p.fen)
  const side = turnOf(p.fen)
  const them: Color = side === 'w' ? 'b' : 'w'
  const who = side === 'w' ? 'brancas' : 'pretas'
  const moves = ch.moves({ verbose: true })
  const range = (n: number) => n >= 1 && n <= 1 + level * 2
  if (mode === 'xeques') {
    const squares = [...new Set(moves.filter((m) => /[+#]/.test(m.san)).map((m) => m.to as string))]
    return range(squares.length) ? { fen: p.fen, side, ask: `As ${who} jogam. Marque as casas em que um lance dá xeque.`, squares } : null
  }
  if (mode === 'capturas') {
    const squares = [...new Set(moves.filter((m) => m.captured && !m.flags.includes('e')).map((m) => m.to as string))]
    if (moves.some((m) => m.flags.includes('e'))) return null
    return range(squares.length) ? { fen: p.fen, side, ask: `As ${who} jogam. Marque tudo o que elas podem capturar.`, squares } : null
  }
  if (mode === 'fuga') {
    const squares = moves.filter((m) => m.piece === 'k' && !m.flags.includes('k') && !m.flags.includes('q')).map((m) => m.to as string)
    return range(squares.length) ? { fen: p.fen, side, ask: `Marque as casas para onde o rei das ${who} pode ir agora.`, squares } : null
  }
  if (mode === 'contar') {
    // atacantes diretos; raio-X fica de fora, e a tela avisa
    const c = piecesFromFen(p.fen).filter((x) => x.p[0] === them && x.p[1] !== 'K').map((x) => ({ sq: x.sq, a: ch.attackers(x.sq as Square, side).length, d: ch.attackers(x.sq as Square, them).length })).filter((x) => x.a >= 1 && x.a + x.d >= level + 1)
    if (!c.length) return null
    const t = c[Math.floor(rnd() * c.length)]
    return { fen: p.fen, side, ask: `Quantas peças das ${who} atacam ${t.sq}, e quantas a defendem?`, focus: t.sq, counts: [t.a, t.d] }
  }
  const all = piecesFromFen(p.fen)
  if (mode === 'memoria') {
    if (all.length > 5 + level * 3) return null
    const count = (k: string) => all.filter((x) => x.p === k).length
    const uniq = all.filter((x) => count(x.p) === 1)
    if (uniq.length < 3) return null
    return { fen: p.fen, side: 'w', ask: 'Guarde a posição.', recall: shuffle(uniq, rnd).slice(0, 2 + level) }
  }
  if (mode === 'cegas') {
    if (all.length > 5 + level * 2 || p.moves.length > 3) return null
    const best = moves.find((m) => moveToUci(m) === p.moves[0])
    if (!best || moves.length < 4) return null
    // outro lance que também dá mate estragaria a pergunta
    const mates = moves.filter((m) => m.san.includes('#'))
    if (mates.length > 1) return null
    const others = shuffle(moves.filter((m) => m !== best), rnd).sort((a, b) => Number(/[x+]/.test(b.san)) - Number(/[x+]/.test(a.san))).slice(0, 3)
    return { fen: p.fen, side, ask: `As ${who} jogam. Qual é o melhor lance?`, options: shuffle([best, ...others], rnd).map((m) => m.san), answer: best.san }
  }
  const sq = FILES[Math.floor(rnd() * 8)] + (1 + Math.floor(rnd() * 8))
  return { fen: '8/8/8/8/8/8/8/8 w - - 0 1', side: rnd() < 0.5 ? 'w' : 'b', ask: `Toque em ${sq}.`, squares: [sq] }
}
/** "Brancas: Rg1, Dd4…" */
export function listPieces(fen: string): [string, string] {
  const all = piecesFromFen(fen)
  const order = 'KQRBNP'
  const one = (c: Color) => all.filter((x) => x.p[0] === c).sort((a, b) => order.indexOf(a.p[1]) - order.indexOf(b.p[1])).map((x) => (x.p[1] === 'P' ? x.sq : sanPt(x.p[1] + x.sq))).join(', ')
  return [one('w'), one('b')]
}
