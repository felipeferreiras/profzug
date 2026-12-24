/**
 * Gera src/data/hanging.json (uma lista por nível, de 0 a 3): posições de partidas do Stockfish no nível mais fraco
 * contra ele mesmo, com capturas conferidas pelo motor em força normal.
 * O pacote é "module", então o motor precisa ser copiado para uma pasta fora dele:
 *   mkdir /tmp/sf && cp public/engine/stockfish* /tmp/sf/
 *   npx tsx tools/gen_hanging.ts /tmp/sf/stockfish-18-lite-single.js src/data/hanging.json
 */
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { inspect, hangingOf, levelOfPosition } from '../src/lib/hanging.ts'

const [, , enginePath, dst] = process.argv
const WANT = [20, 40, 45, 25] // por nível: 0 (nenhuma), 1, 2, 3
const sf = spawn('node', [enginePath], { stdio: ['pipe', 'pipe', 'inherit'] })
let onLine: (l: string) => void = () => {}
createInterface({ input: sf.stdout }).on('line', (l) => onLine(l))
const send = (s: string) => sf.stdin.write(s + '\n')

/** Avaliação em centipeões para quem joga, e o melhor lance. */
function go(fen: string, depth: number): Promise<{ cp: number; best: string }> {
  return new Promise((ok) => {
    let cp = 0
    onLine = (l) => {
      const m = l.match(/score (cp|mate) (-?\d+)/)
      if (m) cp = m[1] === 'cp' ? +m[2] : Math.sign(+m[2]) * 10000
      if (l.startsWith('bestmove')) ok({ cp, best: l.split(' ')[1] })
    }
    send('position fen ' + fen)
    send('go depth ' + depth)
  })
}

const flip = (fen: string, turn: string) => {
  const p = fen.split(' ')
  if (p[1] !== turn) p[3] = '-'
  p[1] = turn
  return p.join(' ')
}

/** A captura anunciada tem de render de verdade: melhor do que passar a vez. */
async function sound(fen: string): Promise<boolean> {
  for (const h of hangingOf(inspect(fen)!)) {
    const foe = h.color === 'w' ? 'b' : 'w'
    const pass = -(await go(flip(fen, h.color), 12)).cp
    const ch = new Chess(flip(fen, foe))
    ch.move({ from: h.by[0].sq, to: h.sq, promotion: 'q' })
    const after = ch.isCheckmate() ? 10000 : ch.isGameOver() ? 0 : -(await go(ch.fen(), 12)).cp
    if (after - pass < 50 * h.gain) return false
  }
  return true
}

const got: string[][] = [[], [], [], []]
const rejected = { captura: 0 }
send('uci')
for (let game = 0; game < 3000 && got.some((g, i) => g.length < WANT[i]); game++) {
  const ch = new Chess()
  const pick = 14 + Math.floor(Math.random() * 40)
  send('setoption name Skill Level value 0')
  while (!ch.isGameOver() && ch.history().length < pick) {
    const legal = ch.moves({ verbose: true })
    const random = ch.history().length < 4 || Math.random() < 0.06
    const mv = random ? legal[Math.floor(Math.random() * legal.length)].lan : (await go(ch.fen(), 2)).best
    ch.move({ from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] })
  }
  if (ch.isGameOver() || ch.inCheck()) continue
  const fen = ch.fen()
  const list = inspect(fen)
  if (!list || list.length < 6 || hangingOf(list).length > 4) continue
  const lv = levelOfPosition(list)
  if (got[lv].length >= WANT[lv]) continue
  // "nenhuma" só ensina se houver peças atacadas para conferir
  if (lv === 0 && list.filter((p) => p.attackers.length).length < 2) continue
  send('setoption name Skill Level value 20')
  if (!(await sound(fen))) {
    rejected.captura++
    continue
  }
  got[lv].push(fen)
}
send('quit')
writeFileSync(dst, JSON.stringify(got, null, 1) + '\n')
console.log('por nível', got.map((g) => g.length), 'rejeitadas pelo motor', rejected.captura)
