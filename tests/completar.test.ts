import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildItem, verdict, stepOf } from '../src/lib/calc'
import { coverage, deviations, hashPos, replies, type Book } from '../src/lib/coverage'
import { plannedMoves, lineStudy, posKey } from '../src/lib/lines'
import { repertoire } from '../src/lib/coach'
import { themesOf } from '../src/lib/themes'
import { sanitizeState } from '../src/lib/sanitize'
import { safeChess, START_FEN } from '../src/lib/chessutil'

const fenOf = (...sans: string[]) => { const c = safeChess(); sans.forEach((s) => c.move(s)); return c.fen() }
const book = (pos: [string[], Record<string, number>][]): Book => ({
  when: 'teste', bands: [900], games: { lichess: [100], chesscom: [0] }, plies: 16,
  pos: { chesscom: {}, lichess: Object.fromEntries(pos.map(([l, m]) => [hashPos(posKey(fenOf(...l))), Object.fromEntries(Object.entries(m).map(([k, n]) => [k, [n, n / 2]]))])) },
})
const game = (moves: string) => ({ color: 'w' as const, result: 'win', moves: moves.split(' '), url: '', family: 'x' })
const base = { site: 'lichess' as const, band: 0, color: 'w' as const, planned: new Map() }

test('cobertura: soma do que é coberto, lacuna, raro e sem dados dá 100%', () => {
  const { nodes } = repertoire([game('e4 e5 Nf3'), game('e4 e5 Nf3'), game('e4 c5 Nf3')], 'w')
  const c = coverage({ ...base, nodes, book: book([[['e4'], { e5: 60, c5: 30, '*': 10 }]]), moves: 2 })
  assert.ok(Math.abs(c.gap - 0.3) < 1e-9, 'c5 só foi visto uma vez: não é resposta')
  assert.ok(Math.abs(c.rare - 0.1) < 1e-9)
  assert.ok(Math.abs(c.covered + c.gap + c.rare + c.unknown - 1) < 1e-9)
  assert.deepEqual(c.gaps[0].path, ['e4', 'c5'])
  assert.equal(c.gaps[0].seen, 1)
})
test('cobertura: posição com poucos dados fica à parte, não vira cobertura', () => {
  const { nodes } = repertoire([game('e4 e5'), game('e4 e5')], 'w')
  const c = coverage({ ...base, nodes, book: book([[['e4'], { e5: 20 }]]), moves: 2 })
  assert.equal(c.unknown, 1)
  assert.equal(c.covered, 0)
})
test('cobertura: sem primeiro lance próprio, tudo é lacuna', () => {
  const c = coverage({ ...base, nodes: new Map(), book: book([]), moves: 3 })
  assert.equal(c.gap, 1)
  assert.equal(c.gaps[0].fen, START_FEN)
})
test('cobertura: a mesma lacuna por ordem trocada de lances é contada uma vez', () => {
  const l = ['d4 d5 c4 e6 Nc3', 'd4 e6 c4 d5 Nc3'].flatMap((m) => [m, m]).map((m) => game(m.split(' ').slice(0, 3).join(' ')))
  const { nodes } = repertoire(l, 'w')
  const c = coverage({ ...base, nodes, book: book([[['d4'], { d5: 50, e6: 50 }], [['d4', 'd5', 'c4'], { e6: 50 }], [['d4', 'e6', 'c4'], { d5: 50 }]]), moves: 3 })
  assert.equal(c.gaps.length, 1)
  assert.ok(Math.abs(c.gaps[0].p - 1) < 1e-9)
})
test('linha criada vira resposta planejada e o desvio é apontado', () => {
  const st = lineStudy(['e4', 'c5', 'Nf3', 'd6'], 'w', 'Siciliana', 1000)
  const planned = plannedMoves({ studies: [st], repertoire: {} }, 'w')
  assert.equal(planned.get(posKey(fenOf('e4', 'c5')))?.san, 'Nf3')
  const g = (m: string) => ({ color: 'w' as const, moves: m.split(' '), url: '', date: 1 })
  const d = deviations([g('e4 c5 Bc4'), g('e4 c5 Nf3'), g('d4 d5')], planned, 'w')
  assert.equal(d.length, 1, 'jogar 1.d4 é outra abertura, não um desvio')
  assert.equal(d[0].played, 'Bc4')
})
test('linha da casa só conta como planejada depois de treinada', () => {
  assert.equal(plannedMoves({ studies: [], repertoire: {} }, 'w').size, 0)
})

const line = (cp: number, ...pv: string[]) => ({ cp, mate: null, depth: 12, pv }) as never
test('cálculo: resposta do adversário com vários lances iguais não é perguntada', async () => {
  // 1.e4: respostas todas iguais; depois um único lance bom
  let n = 0
  const an = async () => (n++ === 0
    ? { lines: [line(0, 'e7e5'), line(0, 'c7c5'), line(0, 'e7e6'), line(0, 'c7c6'), line(0, 'd7d6')] }
    : { lines: [line(300, 'g1f3', 'b8c6'), line(0, 'd2d4')] }) as never
  const it = await buildItem({ id: 'x', fen: START_FEN, line: ['e2e4', 'e7e5', 'g1f3'], from: '' }, 1, an, () => 0.5)
  assert.ok(it)
  assert.equal(it.reply, undefined)
  assert.equal(it.mine[0].answer, 'Nf3')
  assert.equal(it.mine.length, 1)
})
test('cálculo: nenhuma distração é tão boa quanto a resposta certa', async () => {
  let n = 0
  const an = async () => (n++ === 0
    ? { lines: [line(0, 'e7e5'), line(10, 'c7c5'), line(400, 'f7f6'), line(500, 'g7g5'), line(600, 'a7a5')] }
    : { lines: [line(300, 'g1f3'), line(0, 'd2d4')] }) as never
  const it = await buildItem({ id: 'x', fen: START_FEN, line: ['e2e4', 'e7e5'], from: '' }, 1, an)
  assert.equal(it!.reply!.answer, 'e5')
  assert.ok(!it!.reply!.options.includes('c5'))
})
test('cálculo: testes antigos não contam nas etapas que não mediam', () => {
  const old = { at: 1, n: 5, ver: 4, calcular: 4, avaliar: 1 }
  assert.deepEqual(stepOf(old, 'escolher'), [0, 0])
  assert.deepEqual(stepOf(old, 'calcular'), [4, 5])
  const v = verdict([old, old])
  assert.equal(v.steps.resposta.n, 0)
  assert.equal(v.weak, 'avaliar')
  assert.equal(verdict([old]).weak, null, 'cinco posições é pouco')
})
test('temas: eliminação do defensor pede troca e outra peça capturando', () => {
  // Bxc6 tira o defensor de e5; bxc6; Nxe5
  const fen = fenOf('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'h6')
  assert.ok(themesOf(fen, ['b5c6', 'b7c6', 'f3e5']).includes('eliminacaoDefensor'))
  assert.ok(!themesOf(fen, ['b5c6', 'b7c6', 'd2d3']).includes('eliminacaoDefensor'))
})
test('diário e campos novos do cálculo sobrevivem ao backup; lixo é descartado', () => {
  const d = { at: 1, key: 'lichess:a:b', ply: 20, fen: START_FEN, cands: ['e4'], move: 'e4', band: 2, sure: 3, plan: 'x', best: 'e4', loss: 0, wp: 53 }
  const s = sanitizeState({ version: 1, diary: [d, { ...d, fen: 'lixo' }, 3], calc: [{ at: 1, n: 5, ver: 1, calcular: 1, avaliar: 1, escolher: 1, secs: 'x' }] })
  assert.deepEqual(s.diary, [d])
  assert.equal(s.calc[0].escolher, 1)
  assert.equal(s.calc[0].secs, undefined)
  assert.deepEqual(sanitizeState({ version: 1 }).diary, [])
})
test('livro: faixa com poucas partidas usa também as vizinhas', () => {
  const b: Book = { when: '', bands: [900, 1200, 1500], games: { lichess: [], chesscom: [] }, plies: 16, pos: { chesscom: {}, lichess: { [hashPos(posKey(START_FEN))]: { e4: [40, 10, 5, 20], d4: [0, 5, 60, 30] } } } }
  assert.deepEqual(replies(b, 'lichess', 0, START_FEN), { total: 40, moves: [{ san: 'e4', n: 40 }] })
  assert.equal(replies(b, 'lichess', 1, START_FEN).total, 120)
})
