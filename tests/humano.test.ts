import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { encode, decode, difficulty, sample, category, levelName, calibrate, trained, INDEX, type Guess } from '../src/lib/human'
import { hashPos } from '../src/lib/coverage'
import { posKey } from '../src/lib/lines'
import { mirrorMove, EMPTY } from '../src/lib/mirror'

const FIX = JSON.parse(readFileSync('tests/maia.json', 'utf8')) as { fen: string; on: number[] }[]
test('Maia: posição codificada igual ao código original, de brancas e de pretas', () => {
  for (const f of FIX) assert.deepEqual([...encode(f.fen)].flatMap((v, i) => (v ? [i] : [])), f.on, f.fen)
})
test('Maia: só lances legais, soma 1, lance das pretas lido no tabuleiro espelhado', () => {
  assert.equal(INDEX.size, 1880)
  for (const f of FIX) {
    const g = decode(f.fen, new Float32Array(1880))
    assert.ok(Math.abs(g.reduce((a, m) => a + m.p, 0) - 1) < 1e-6)
    assert.ok(g.every((m) => m.p > 0), f.fen)
  }
  const z = new Float32Array(1880)
  z[INDEX.get('g1f3')!] = 9
  assert.equal(decode(FIX[1].fen, z)[0].uci, 'g8f6')
})
test('Maia: faixas de rating', () => {
  assert.deepEqual([800, 1099, 1100, 1550, 1999, 2000, 2700].map(category), [0, 0, 1, 5, 9, 10, 10])
  assert.equal(levelName(1550), '1500 a 1599')
})
const FEN = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1'
const guess: Guess[] = [{ uci: 'a1a8', san: 'Ra8+', p: 0.6 }, { uci: 'a1a2', san: 'Ra2', p: 0.3 }, { uci: 'e1e2', san: 'Ke2', p: 0.1 }]
const analyse = async (fen: string) => ({ fen, depth: 1, bestmove: 'a1a8', lines: [{ multipv: 1, depth: 1, cp: 300, mate: null, pv: ['a1a8'] }, { multipv: 2, depth: 1, cp: 0, mate: null, pv: ['a1a2'] }] })
test('dificuldade: soma as chances por custo; lance que o motor não listou custa ao menos o do último', async () => {
  const d = (await difficulty(FEN, 1500, async () => [guess], analyse))!
  assert.ok(Math.abs(d.good - calibrate.good(0.6)) < 1e-9 && Math.abs(d.err - calibrate.err(0.4)) < 1e-9)
  assert.equal(d.moves[2].loss, d.moves[1].loss)
})
test('calibração: cresce sempre, fica entre 0 e 1 e as duas somam no máximo 1', () => {
  for (let i = 0; i <= 100; i++) {
    const g = i / 100
    assert.ok(calibrate.good(g) <= 1 && calibrate.good(g) + calibrate.err(1 - g) <= 1.03)
    if (i) assert.ok(calibrate.good(g) > calibrate.good(g - 0.01) || g === 1)
  }
})
test('sorteio respeita as chances e ignora lances quase impossíveis', async () => {
  assert.equal(sample(guess, () => 0)?.uci, 'a1a8')
  assert.equal(sample(guess, () => 0.95)?.uci, 'e1e2')
  assert.equal(sample([guess[0], { ...guess[1], p: 0.001 }], () => 0.9999)?.uci, 'a1a8')
  const m = await mirrorMove(FEN, 40, EMPTY, analyse, () => 0.7, { rating: 1500, predict: async () => [guess], book: async () => ({ when: '', bands: [900], games: { lichess: [], chesscom: [] }, plies: 16, pos: { lichess: {}, chesscom: {} } }) })
  assert.deepEqual([m?.uci, m?.from], ['a1a2', 'humano'])
})
test('abertura: vem do livro da faixa, não do modelo, que não aprendeu os primeiros lances', async () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const book = async () => ({ when: '', bands: [900, 1200], games: { lichess: [], chesscom: [] }, plies: 16, pos: { lichess: {}, chesscom: { [hashPos(posKey(start))]: { e4: [0, 30, 15], d4: [30, 0, 15] } } } })
  const m = await mirrorMove(start, 0, EMPTY, analyse, () => 0.5, { rating: 1500, book, predict: async () => { throw new Error('não deveria usar o modelo') } })
  assert.deepEqual([m?.uci, m?.from], ['e2e4', 'livro'])
  assert.equal(trained(start), false)
  assert.equal(trained('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 6'), true)
})
