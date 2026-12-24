/** Lógica do Treinador: estruturas, trocas, ameaças, repertório, padrões e memória. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { structureMask, STRUCTURES } from '../src/lib/structure.ts'
import { tradeOf, defenceOf, recordGame, type GameRecord, type MyMove } from '../src/lib/record.ts'
import { patterns, learning, binomTail, repertoire, breaks, criticalReport, structureReport, tradeReport, type RepGame } from '../src/lib/coach.ts'
import { sanitizeRecords, readBackup, writeBackup, sanitizeState } from '../src/lib/sanitize.ts'
import type { NGame } from '../src/lib/profile.ts'
import type { Analyse } from '../src/lib/review.ts'

const names = (fen: string, c: 'w' | 'b') => STRUCTURES.filter((_, i) => structureMask(fen, c) & (1 << i)).map((s) => s.id)

test('estruturas de peões, vistas dos dois lados', () => {
  // brancas com o peão d isolado; pretas com e6
  const iqp = '4k3/pp3ppp/4p3/8/3P4/8/PP3PPP/4K3 w - - 0 1'
  assert.deepEqual(names(iqp, 'w'), ['iqp', 'ilhas'])
  assert.deepEqual(names(iqp, 'b'), [])
  assert.deepEqual(names('4k3/8/8/3P4/8/8/8/4K3 w - - 0 1', 'w'), ['iqp', 'passado'])
  assert.deepEqual(names('4k3/8/8/3P4/8/8/8/4K3 w - - 0 1', 'b'), ['passado-adv'])
  assert.deepEqual(names('4k3/8/8/8/8/2P5/2P5/4K3 w - - 0 1', 'w'), ['isolado', 'dobrado', 'passado'])
  assert.ok(names('4k3/p4ppp/4p3/8/2PP4/8/P4PPP/4K3 w - - 0 1', 'w').includes('pendentes'))
  const french = '4k3/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/4K3 w - - 0 1'
  assert.deepEqual([names(french, 'w'), names(french, 'b')], [['fechado'], ['fechado']])
  // um peão preto na frente ou ao lado impede o passado; atrás, não
  assert.ok(!names('4k3/3p4/8/4P3/8/8/8/4K3 w - - 0 1', 'w').includes('passado'))
  assert.ok(names('4k3/8/8/4P3/3p4/8/8/4K3 w - - 0 1', 'w').includes('passado'))
})

test('troca só conta quando há retomada e a decisão foi do aluno', () => {
  const fen = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'
  assert.equal(tradeOf(fen, 'b5c6', 'd7c6', undefined), 'bn')
  assert.equal(tradeOf(fen, 'b5c6', 'g8f6', undefined), undefined)
  const after = 'r1bqkbnr/1ppp1ppp/p1B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4'
  assert.equal(tradeOf(after, 'd7c6', 'f3e5', { uci: 'b5c6', fenBefore: fen } as never), undefined)
})

test('tipo de defesa', () => {
  // torre preta em e8 ataca o cavalo em e4
  const fen = '4r1k1/8/8/8/4N3/8/3P1P2/4K2R w K - 0 1'
  assert.equal(defenceOf(fen, 'e4c3', 'e8e4'), 'mover')
  assert.equal(defenceOf(fen, 'd2d3', 'e8e4'), 'proteger')
  assert.equal(defenceOf('4r1k1/8/8/8/4N3/8/3P1P2/4R1K1 w - - 0 1', 'e1a1', 'e8e4'), 'outra')
  assert.equal(defenceOf('4r1k1/8/5N2/8/8/8/8/4K3 w - - 0 1', 'f6e8', 'e8e1'), 'capturar')
})

const mv = (o: Partial<MyMove> = {}): MyMove => ({ ply: 21, uci: 'e2e4', san: 'e4', loss: 1, wp: 50, phase: 'meio-jogo', st: 0, mat: 0, ...o })
const bad = (o: Partial<MyMove> = {}) => mv({ loss: 25, err: { fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', best: 'e1e2', line: ['e1e2'], reply: [], motif: 'peca-solta', piece: 'n', why: 'x' }, ...o })
const game = (i: number, my: MyMove[], o: Partial<GameRecord> = {}): GameRecord => ({ v: 1, key: 'k' + i, site: 'lichess', user: 'eu', url: '', date: i, color: 'w', tc: 'blitz', result: 'loss', myRating: 1500, oppRating: 1500, family: 'A' + (i % 3), initial: 300, moves: [], my, ...o })
const times = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))

test('padrão recorrente exige 3 partidas e junta aberturas diferentes', () => {
  assert.equal(patterns([game(1, [bad(), bad(), bad()]), game(2, [bad()])]).length, 0)
  const [p] = patterns(times(5, (i) => game(i, [...times(9, () => mv({ left: 200, t: 9 })), bad({ left: 10, t: 9 })])))
  assert.deepEqual([p.id, p.games, p.openings], ['solta', 5, 3])
  assert.match(p.when.join(), /100% com cavalo/)
  assert.match(p.when.join(), /menos de 10% do relógio/)
})

test('memória: só afirma melhora com partidas suficientes e diferença clara', () => {
  const log = [{ p: 'solta', at: 100, ok: 5, total: 6 }]
  const clean = () => times(30, () => mv())
  const before = times(20, (i) => game(i, [...clean(), bad()]))
  assert.equal(learning(before, [], 'solta').status, 'sem-treino')
  assert.equal(learning([...before, ...times(5, (i) => game(200 + i, clean()))], log, 'solta').status, 'aguardando')
  assert.equal(learning([...before, ...times(15, (i) => game(200 + i, clean()))], log, 'solta').status, 'zerou')
  assert.equal(learning([...before, ...times(15, (i) => game(200 + i, [...clean(), bad()]))], log, 'solta').status, 'igual')
  assert.equal(learning([...before, ...times(15, (i) => game(200 + i, [...clean(), bad(), bad(), bad()]))], log, 'solta').status, 'subiu')
  // um único erro antes e nenhum depois não prova nada
  const rare = times(20, (i) => game(i, i ? clean() : [...clean(), bad()]))
  assert.equal(learning([...rare, ...times(12, (i) => game(200 + i, clean()))], log, 'solta').status, 'igual')
  assert.ok(Math.abs(binomTail(2, 4, 0.5) - 11 / 16) < 1e-9)
})

test('repertório aponta o primeiro lance ruim de cada variante e junta transposições', () => {
  const g = (moves: string, result: string, losses: [number, number][] = []): RepGame => ({ color: 'w', result, moves: moves.split(' '), url: '', family: 'X', losses: new Map(losses) })
  const rep = repertoire([
    ...times(3, () => g('e4 e5 Qh5 Nc6 Bc4 g6 Qf3', 'loss', [[1, 0], [3, 8], [5, 9]])),
    ...times(3, () => g('e4 c5 Nf3 d6', 'win', [[1, 0], [3, 0]])),
  ], 'w')
  assert.deepEqual(breaks(rep).map((b) => [b.path.join(' '), b.san, b.kind, b.loss]), [['e4 e5', 'Qh5', 'lance', 8]])
  const t = repertoire([g('d4 d5 Nf3 Nf6', 'win'), g('Nf3 Nf6 d4 d5', 'win')], 'w')
  assert.ok([...t.nodes.values()].some((n) => n.n === 2 && n.key.startsWith('rnbqkb1r/ppp1pppp/5n2/3p4/3P4/5N2')))
  // lance bom, resultado ruim
  const r2 = repertoire([...times(6, () => g('e4 e5 f4', 'loss', [[1, 0], [3, 1]])), ...times(6, () => g('e4 e5 Nf3', 'win', [[1, 0], [3, 0]]))], 'w')
  assert.deepEqual(breaks(r2).map((b) => [b.san, b.kind]), [['f4', 'resultado']])
})

test('gambito que rende é aposta e não esconde o problema seguinte', () => {
  const g = (moves: string, result: string, losses: [number, number][]): RepGame => ({ color: 'w', result, moves: moves.split(' '), url: '', family: 'X', losses: new Map(losses) })
  const rep = repertoire([
    ...times(6, () => g('e4 e5 f4 exf4 Nf3', 'win', [[1, 0], [3, 9], [5, 0]])),
    ...times(3, () => g('e4 e5 f4 d5 fxe5', 'loss', [[1, 0], [3, 9], [5, 15]])),
  ], 'w')
  assert.deepEqual(breaks(rep).map((b) => [b.san, b.kind]), [['fxe5', 'lance'], ['f4', 'aposta']])
})

test('relatórios não quebram sem dados', () => {
  for (const l of [[], [game(1, [])]]) {
    assert.equal(criticalReport(l).total, 0)
    assert.equal(structureReport(l).rows.length, 0)
    assert.equal(tradeReport(l).total, 0)
  }
})

test('registro completo com motor simulado: ameaça de mate ignorada', async () => {
  // 1.e4 e5 2.Bc4 Nc6 3.Qh5 (ameaça Qxf7#) Nf6?? 4.Qxf7#
  const analyse: Analyse = async (fen) => {
    const line = (cp: number | null, mate: number | null, ...pv: string[]) => ({ fen, depth: 10, bestmove: pv[0], lines: [{ multipv: 1, depth: 10, cp, mate, pv }] })
    if (/^r1bqkb1r\/pppp1ppp\/2n2n2/.test(fen)) return line(null, 1, 'h5f7')
    if (/^r1bqkbnr\/pppp1ppp\/2n5\/4p2Q/.test(fen)) return / w /.test(fen) ? line(null, 1, 'h5f7') : line(0, null, 'g7g6', 'h5f3')
    return line(20, null, 'a2a3')
  }
  const ng = { site: 'lichess', id: 'x', me: 'Eu', color: 'b', moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'.split(' '), clocks: [300, 300, 299, 298, 297, 296, 295], initial: 300, increment: 0, timeClass: 'blitz', result: 'loss', url: '', date: 1, myRating: 1, oppRating: 1, family: 'F' } as unknown as NGame
  const none = await recordGame({ ...ng, moves: ['e4'] }, { analyse })
  assert.equal(none, null)
  const r = (await recordGame(ng, { analyse }))!
  assert.equal(r.key, 'lichess:x:eu')
  const last = r.my[2]
  assert.equal(last.err?.motif, 'mate')
  assert.equal(last.err?.kind, 'sofrido')
  assert.deepEqual([last.t, last.left], [2, 298])
  assert.deepEqual(sanitizeRecords(JSON.parse(JSON.stringify([r]))), [r])
})

test('partidas do backup são conferidas', () => {
  const g = game(1, [bad(), mv({ threat: { k: 'garfo', o: 'ok', uci: 'e2e4' }, crit: 1, trade: 'bn' })])
  assert.deepEqual(readBackup(writeBackup(sanitizeState({}), [g])).records, [g])
  assert.equal(readBackup('{"version":1,"xp":1}').records, null)
  const evil = sanitizeRecords([{ key: 'a', url: 'javascript:1', my: [{ uci: 'e2e4', err: { fen: 'x', best: 'e2e4' }, threat: { uci: 5 }, trade: '<b>' }, { uci: 'zz' }, null] }, null, { my: 1 }, 7])
  assert.equal(evil.length, 1)
  assert.deepEqual([evil[0].url, evil[0].my.length, evil[0].my[0].err, evil[0].my[0].threat, evil[0].my[0].trade], ['', 1, undefined, undefined, undefined])
})
