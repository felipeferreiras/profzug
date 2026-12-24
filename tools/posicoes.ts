/**
 * Gera src/data/posicoes.json rodando no navegador (mesmo Stockfish do app). Para cada partida pública,
 * procura posições que puzzles não trazem:
 *  - quieta: não há tática; vários lances servem
 *  - falso: um sacrifício tentador que não funciona
 *  - troca (tradesOf): trocar é claramente bom ou claramente ruim
 */
import { engine, winPct } from '../src/lib/engine'
import { safeChess, playUci, moveToUci, VALUE, turnOf } from '../src/lib/chessutil'
import { isSacrifice } from '../src/lib/review'
import type { Square } from 'chess.js'

export interface Made { k: 'quieta' | 'falso' | 'troca'; fen: string; uci?: string; keep?: 1; loss?: number; line?: string[]; best?: string }
export async function fromGame(pgn: string, r: number): Promise<Made[]> {
  const sans = pgn.split(' ')
  const ch = safeChess()
  const at = Math.min(sans.length - 1, 16 + Math.floor(r * Math.max(1, sans.length - 18)))
  for (const s of sans.slice(0, at)) ch.move(s)
  if (ch.isGameOver() || ch.inCheck()) return []
  const fen = ch.fen()
  const me = turnOf(fen)
  const pov = (x: number) => (me === 'w' ? x : 100 - x)
  const a = await engine.analyse(fen, { depth: 13, multipv: 5 })
  const l = a.lines.filter(Boolean)
  if (l.length < 4) return []
  const wp = l.map((x) => pov(winPct(x)))
  if (wp[0] < 25 || wp[0] > 80) return []
  const out: Made[] = []
  const legal = ch.moves({ verbose: true })
  const noisy = (u: string) => { const m = legal.find((x) => moveToUci(x) === u); return !m || !!m.captured || /[+#]/.test(m.san) }
  if (wp[0] - wp[3] <= 4 && l.slice(0, 4).every((x) => !noisy(x.pv[0])) && Math.abs(wp[0] - 50) < 18) out.push({ k: 'quieta', fen })
  const cost = async (u: string) => {
    const b = safeChess(fen)
    playUci(b, u)
    const x = await engine.analyse(b.fen(), { depth: 13 })
    return { loss: wp[0] - pov(winPct(x.lines[0])), line: x.lines[0]?.pv ?? [] }
  }
  const sacs = legal.filter((m) => (m.captured || /\+/.test(m.san)) && isSacrifice(fen, moveToUci(m)) && moveToUci(m) !== l[0].pv[0]).sort((x, y) => Number(/\+/.test(y.san)) - Number(/\+/.test(x.san)))
  if (sacs[0]) {
    const u = moveToUci(sacs[0]), c = await cost(u)
    if (c.loss >= 20) out.push({ k: 'falso', fen, uci: u, loss: Math.round(c.loss), line: c.line.slice(0, 7), best: l[0].pv[0] })
  }
  return out
}

/** Só trocas: vai a um momento da partida em que uma troca é possível e não é retomada. */
export async function tradesOf(pgn: string, r: number): Promise<Made[]> {
  const ch = safeChess()
  const spotsIn: { fen: string; u: string[] }[] = []
  let prev = ''
  for (const san of pgn.split(' ')) {
    const me = ch.turn()
    if (ch.history().length >= 14 && !ch.inCheck()) {
      const u = ch.moves({ verbose: true }).filter((m) => m.captured && !'pk'.includes(m.piece) && m.captured !== 'p' && m.to !== prev && Math.abs(VALUE[m.piece] - VALUE[m.captured]) <= 1 && ch.attackers(m.to as Square, me === 'w' ? 'b' : 'w').length > 0).map(moveToUci)
      if (u.length) spotsIn.push({ fen: ch.fen(), u })
    }
    const m = ch.move(san)
    prev = m.captured ? m.to : ''
  }
  const s = spotsIn[Math.floor(r * spotsIn.length)]
  if (!s) return []
  const pov = (x: number) => (turnOf(s.fen) === 'w' ? x : 100 - x)
  const l = (await engine.analyse(s.fen, { depth: 13, multipv: 4 })).lines.filter(Boolean)
  const wp = l.map((x) => pov(winPct(x)))
  if (l.length < 2 || wp[0] < 25 || wp[0] > 85) return []
  const best = l[0].pv[0]
  if (s.u.includes(best)) {
    // a alternativa é o melhor lance que não captura na mesma casa
    const k = l.findIndex((x) => x.pv[0].slice(2, 4) !== best.slice(2, 4))
    if (k < 1 || l[0].pv[1]?.slice(2, 4) !== best.slice(2, 4) || wp[0] - wp[k] < 7 || wp[0] - wp[k] > 45) return []
    return [{ k: 'troca', fen: s.fen, uci: best, loss: Math.round(wp[0] - wp[k]), line: l[0].pv.slice(1, 8), best: l[k].pv[0] }]
  }
  // se o melhor lance é outra captura, "manter" não seria a resposta certa
  if (safeChess(s.fen).get(best.slice(2, 4) as Square)) return []
  const b = safeChess(s.fen)
  playUci(b, s.u[0])
  const x = (await engine.analyse(b.fen(), { depth: 13 })).lines[0]
  const loss = wp[0] - pov(winPct(x))
  return x.pv[0]?.slice(2, 4) === s.u[0].slice(2, 4) && loss >= 8 && loss < 45 ? [{ k: 'troca', fen: s.fen, uci: s.u[0], keep: 1, loss: Math.round(loss), line: x.pv.slice(0, 7), best }] : []
}
