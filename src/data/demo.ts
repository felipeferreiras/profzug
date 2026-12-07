/** Perfil de demonstração (dados fictícios, marcados como demo na interface). */
import type { NGame, TimeClass, Result, Term } from '../lib/profile'
import { openingPt } from './openings'

const LINES: { name: string; moves: string }[] = [
  { name: 'Italian Game', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3 Nce7 O-O O-O Rfe1 c6 Ne4 Qb6 Qxb6 axb6 Nc3 Be6' },
  { name: 'Sicilian Defense', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5 b4 Ne2 Ne8 f4 a5 f5 a4 Nbd4 exd4 Nxd4 b3 Kb1 bxc2+ Nxc2 Bb3 axb3 axb3 Na3 Ra4' },
  { name: 'French Defense', moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4 Ne2 Nbc6 f4 dxc3 Qd3 d4 Nxd4 Nxd4 Qxd4 Nf5 Qf2 Bd7' },
  { name: "Queen's Gambit Declined", moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3 dxc4 Bxc4 Nd5 Bxe7 Qxe7 O-O Nxc3 Rxc3 e5 Qc2 exd4 exd4 Nf6 Re1 Qd6' },
  { name: 'London System', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3 b6 Ne5 Bb7 f4 Ne7 Qf3 Nf5 Bxf5 exf5 O-O Ne4' },
  { name: 'Caro-Kann Defense', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nd7 O-O Ne7 c4 dxc4 Na3 Nd5 Nxc4 Be7 Rc1 O-O dxc5 Nxe3 Nxe3 Bg6' },
  { name: 'Scandinavian Defense', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bc4 e6 Bd2 c6 Nd5 Qd8 Nxf6+ gxf6 Bb3 Nd7 Qe2 Qc7 O-O-O O-O-O' },
  { name: "King's Indian Defense", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Be3 f5 f3 f4 Bf2 g5 Nd3 Ng6 c5 Nf6 Rc1 Rf7' },
  { name: 'Ruy Lopez', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 Nbd2 cxd4 cxd4 Nc6 Nb3 a5 Be3 a4' },
  { name: 'Philidor Defense', moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#' },
  { name: "Bishop's Opening", moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#' },
  { name: 'Italian Game', moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#' },
  { name: 'Scotch Game', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Nb6 Nd2 Qe6 b3 a5 Bb2 Bb4 a3 Bxd2+ Qxd2 d5' },
]

export function demoGames(): NGame[] {
  let seed = 42
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const out: NGame[] = []
  let rating = 1180
  const now = Date.now()
  for (let i = 0; i < 90; i++) {
    const color = rnd() < 0.5 ? 'w' : 'b'
    // repertório: de brancas Italiana/Londres/Escocesa/Ruy; de pretas Siciliana/Francesa/Caro/Escandinava/Índia/GDR
    const pool = color === 'w' ? [0, 4, 12, 8, 3, 0, 4, 11] : [1, 2, 5, 6, 7, 1, 9, 10]
    const line = LINES[pool[Math.floor(rnd() * pool.length)]]
    const tc: TimeClass = rnd() < 0.55 ? 'blitz' : rnd() < 0.75 ? 'rapid' : 'bullet'
    const oppRating = Math.round(rating + (rnd() - 0.5) * 320)
    let p = 0.5 + (rating - oppRating) / 900 + (color === 'w' ? 0.06 : -0.08)
    if (line.name === 'Sicilian Defense') p -= 0.16
    if (line.name === 'London System') p += 0.1
    const r = rnd()
    const trapLine = line.moves.endsWith('#')
    const result: Result = trapLine ? ((line.moves.split(' ').length % 2 === 1) === (color === 'w') ? 'win' : 'loss') : r < p - 0.04 ? 'win' : r < p + 0.04 ? 'draw' : 'loss'
    const term: Term = trapLine ? 'mate' : result === 'draw' ? (rnd() < 0.5 ? 'repetition' : 'agreed') : rnd() < (tc === 'bullet' ? 0.45 : 0.22) ? 'time' : rnd() < 0.35 ? 'mate' : 'resign'
    const all = line.moves.split(' ')
    const trap = all[all.length - 1].endsWith('#')
    const len = trap ? all.length : Math.max(14, Math.floor(all.length * (0.6 + rnd() * 0.4)))
    const moves = all.slice(0, len)
    const ini = tc === 'bullet' ? 60 : tc === 'blitz' ? 300 : 600
    const clocks: number[] = []
    let cw = ini, cb = ini
    moves.forEach((_, k) => {
      const use = Math.max(0.5, rnd() * ini * 0.035 * (k < 20 ? 0.4 : 1.3))
      if (k % 2 === 0) cw = Math.max(0.5, cw - use)
      else cb = Math.max(0.5, cb - use)
      clocks.push(k % 2 === 0 ? cw : cb)
    })
    const back = 90 - i
    const date = now - Math.floor(back / 4) * 20 * 3600e3 - (back % 4) * 25 * 60e3
    rating += result === 'win' ? 8 : result === 'loss' ? -7 : 0
    out.push({
      site: rnd() < 0.6 ? 'chesscom' : 'lichess',
      id: 'demo' + i,
      url: 'https://lichess.org/analysis',
      date,
      timeClass: tc,
      rated: true,
      color,
      me: 'AlunoDoZug',
      opp: 'Adversario' + Math.floor(rnd() * 900),
      myRating: rating,
      oppRating,
      result,
      term,
      eco: '',
      opening: line.name,
      family: openingPt(line.name),
      moves,
      clocks,
      initial: ini,
      increment: tc === 'rapid' ? 5 : 0,
      accuracy: Math.round((62 + rnd() * 25) * 10) / 10,
    })
  }
  return out
}
