/**
 * Prepara src/data/mestres.json: analisa os lances do mestre numa partida histórica.
 * Roda no navegador (motor e Maia-2). Entram só lances e cabeçalho; nenhum comentário de terceiros.
 */
import { Chess } from 'chess.js'
import { engine, winPct } from '../src/lib/engine'
import { human } from '../src/lib/human'
import { isSacrifice } from '../src/lib/review'
import type { MasterTurn } from '../src/lib/masters'

export async function annotate(moves: string[], color: 'w' | 'b', start: number): Promise<MasterTurn[]> {
  const ch = new Chess()
  const out: MasterTurn[] = []
  for (const [i, san] of moves.entries()) {
    const fen = ch.fen()
    const mv = ch.move(san)
    if (mv.color !== color || i < start) continue
    const uci = mv.from + mv.to + (mv.promotion ?? '')
    const pov = (w: number) => (color === 'w' ? w : 100 - w)
    const r = await engine.analyse(fen, { depth: 16, multipv: 6 })
    const lines = r.lines.filter((l) => l?.pv.length)
    const top = pov(winPct(lines[0]))
    const cands = lines.map((l) => [l.pv[0], Math.round(Math.max(0, top - pov(winPct(l))))] as [string, number])
    let loss = cands.find((c) => c[0] === uci)?.[1]
    let line = lines.find((l) => l.pv[0] === uci)?.pv ?? []
    if (loss === undefined) {
      if (ch.isGameOver()) loss = 0
      else {
        const a = await engine.analyse(ch.fen(), { depth: 16 })
        loss = Math.round(Math.max(0, top - pov(winPct(a.lines[0]))))
        line = [uci, ...a.lines[0].pv]
      }
    }
    const g = await human.predict(fen, [1000, 1500, 2000])
    const h = g.map((l) => Math.round((l.find((m) => m.uci === uci)?.p ?? 0) * 100)) as [number, number, number]
    const gap = cands[1]?.[1] ?? 0
    const sac = isSacrifice(fen, uci)
    out.push({ ply: i, loss, wp: Math.round(top), cands, line: line.slice(0, 7), h, sac: sac || undefined, best: lines[0].pv.slice(0, 7) , w: (loss < 8 ? 1 : 0) * ((sac ? 40 : 0) + Math.min(gap, 40) + Math.max(0, 50 - h[2]) * (loss < 5 && top < 97 ? 1 : 0)) })
  }
  return out
}
