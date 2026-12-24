/** Mapa de casas, jeito de jogar, relógio e trocas: tudo tirado dos lances, sem rótulo de personalidade. */
import { spots, type Spot } from './coach'
import { ERR, type GameRecord } from './record'
import { safeChess, piecesFromFen, FILES, type Color } from './chessutil'

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const r1 = (n: number) => Math.round(n * 10) / 10
/** Casa vista pelo aluno: de pretas o tabuleiro gira. */
export const seen = (sq: string, c: Color) => (c === 'w' ? sq : FILES[7 - FILES.indexOf(sq[0])] + (9 - Number(sq[1])))
const PIECE: Record<string, string> = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n', O: 'k' }
export const pieceOf = (san: string) => PIECE[san[0]] ?? 'p'

export interface HeatCell { sq: string; n: number; errs: Spot[]; rate: number }
/** Erros por casa de destino, divididos pelos lances para aquela casa. */
export function heatmap(games: GameRecord[], o: { piece?: string; phase?: string } = {}): { cells: HeatCell[]; base: number } {
  const by = new Map<string, HeatCell>()
  let n = 0, e = 0
  for (const s of spots(games)) {
    if (o.piece && pieceOf(s.move.san) !== o.piece) continue
    if (o.phase && s.move.phase !== o.phase) continue
    const sq = seen(s.move.uci.slice(2, 4), s.game.color)
    const c = by.get(sq) ?? { sq, n: 0, errs: [], rate: 0 }
    c.n++
    n++
    if (s.move.loss >= ERR) {
      c.errs.push(s)
      e++
    }
    by.set(sq, c)
  }
  for (const c of by.values()) c.rate = c.errs.length / c.n
  return { cells: [...by.values()], base: n ? e / n : 0 }
}

/** Tempo e dificuldade: pressa onde importava, demora onde não precisava. */
export function clockReport(games: GameRecord[]) {
  const all = spots(games).filter((s) => s.move.t !== undefined && s.game.initial && s.move.phase !== 'abertura')
  const avg = mean(all.map((s) => s.move.t! / s.game.initial))
  const share = (s: Spot) => s.move.t! / s.game.initial
  const rushed = all.filter((s) => s.move.crit && share(s) < avg * 0.6 && s.move.loss >= ERR)
  // fácil: posição não crítica e já decidida ou sem erro possível de custo; aqui, não crítica e sem perda
  const slow = all.filter((s) => !s.move.crit && !s.move.threat && share(s) > avg * 3 && s.move.loss < 2)
  const low = (s: Spot) => s.move.left! < s.game.initial * 0.1
  const rate = (l: Spot[]) => (l.length ? r1((l.filter((s) => s.move.loss >= ERR).length / l.length) * 100) : 0)
  const a = all.filter(low), b = all.filter((s) => !low(s))
  return { n: all.length, rushed, slow, slowTime: Math.round(slow.reduce((x, s) => x + s.move.t!, 0) / Math.max(1, games.length)), low: { n: a.length, rate: rate(a) }, rest: { n: b.length, rate: rate(b) } }
}

/** Características concretas das partidas. */
export function habits(games: GameRecord[]) {
  const facts = games.map((g) => {
    const san = g.moves.filter((_, i) => (i % 2 === 0) === (g.color === 'w'))
    const his = g.moves.filter((_, i) => (i % 2 === 0) !== (g.color === 'w'))
    const castle = (l: string[]) => l.find((s) => s.startsWith('O-O'))?.replace(/[+#]/, '')
    const mine = castle(san), opp = castle(his)
    return {
      castled: !!mine, at: san.findIndex((s) => s.startsWith('O-O')) + 1, opposite: !!mine && !!opp && mine !== opp, trades: g.my.filter((m) => m.trade).length,
      checks: san.filter((s) => /[+#]/.test(s)).length / Math.max(1, san.length), len: Math.ceil(g.moves.length / 2), end: g.my.some((m) => m.phase === 'final'),
    }
  })
  const pct = (f: (x: (typeof facts)[0]) => boolean) => Math.round((facts.filter(f).length / Math.max(1, facts.length)) * 100)
  return [
    { t: 'Partidas em que você rocou', v: `${pct((x) => x.castled)}%` },
    { t: 'Lance médio do roque', v: `${Math.round(mean(facts.filter((x) => x.castled).map((x) => x.at)))}º` },
    { t: 'Roques para lados opostos', v: `${pct((x) => x.opposite)}%` },
    { t: 'Trocas iniciadas por partida', v: String(r1(mean(facts.map((x) => x.trades)))).replace('.', ',') },
    { t: 'Seus lances que dão xeque', v: `${String(r1(mean(facts.map((x) => x.checks)) * 100)).replace('.', ',')}%` },
    { t: 'Partidas que chegam ao final', v: `${pct((x) => x.end)}%` },
    { t: 'Duração média', v: `${Math.round(mean(facts.map((x) => x.len)))} lances` },
  ]
}

/** Fatos de cada troca iniciada: par de bispos, damas. */
export function tradeFacts(s: Spot, fen: string): string[] {
  const t = s.move.trade ?? s.move.avoided
  if (!t) return []
  const mine = piecesFromFen(fen).filter((p) => p.p[0] === s.game.color)
  const his = piecesFromFen(fen).filter((p) => p.p[0] !== s.game.color)
  const pair = (l: { p: string }[]) => l.filter((p) => p.p[1] === 'B').length === 2
  const out: string[] = []
  if (t === 'bn' && pair(mine)) out.push('Cede o par de bispos')
  if (t === 'nb' && pair(his)) out.push('Tira o par de bispos dele')
  if (t === 'qq') out.push('Troca as damas')
  return out
}
/** Agrupa as trocas feitas por fato, com quantas custaram caro. */
export function tradeFactRows(games: GameRecord[]) {
  const by = new Map<string, { n: number; bad: number }>()
  for (const g of games) {
    const want = new Map(g.my.filter((m) => m.trade && ['bn', 'nb', 'qq'].includes(m.trade)).map((m) => [m.ply, m]))
    if (!want.size) continue
    const ch = safeChess()
    g.moves.forEach((san, i) => {
      const m = want.get(i + 1)
      if (m) for (const f of tradeFacts({ game: g, move: m }, ch.fen())) {
        const r = by.get(f) ?? { n: 0, bad: 0 }
        r.n++
        if (m.loss >= 5) r.bad++
        by.set(f, r)
      }
      try {
        ch.move(san)
      } catch {
        /* partida cortada */
      }
    })
  }
  return [...by].map(([label, r]) => ({ label, ...r })).sort((a, b) => b.n - a.n)
}
