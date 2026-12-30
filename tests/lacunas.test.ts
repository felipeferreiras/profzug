import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { calibration } from '../src/lib/calibra'
import { closedTitle, freeze, placeOf, type Campaign } from '../src/lib/ciclos'
import { lossText } from '../src/lib/coach'
import { PLAN_Q, squares } from '../src/data/estruturas'
import { FORMATIONS, formationsOf, structureQuiz } from '../src/lib/formations'
import { fromBlack, readBoard } from '../src/lib/foto'
import { MODELS, modelFor, type MasterGame } from '../src/lib/masters'
import { build, castles, cellSq, fromCells, fromFen, placement, spin } from '../src/lib/montar'
import { parsePgn, mainline, toPgn } from '../src/lib/pgn'
import { buildPlan, hasFocus, postponed } from '../src/lib/plan'
import { diagnose, type Report } from '../src/lib/profile'
import { addTime, clock, keptOf, rhythm } from '../src/lib/ritmo'
import { sanitizeState } from '../src/lib/sanitize'
import { START_FEN } from '../src/lib/chessutil'
import { fmtEval, winPct } from '../src/lib/engine'
import masters from '../src/data/mestres.json'
import positions from '../src/data/posicoes.json'
import bank from '../src/data/banco.json'

/* Z002: amostra pequena não vira ponto forte */
const rep = (moves: number): Report => ({
  wdl: { w: 3, d: 0, l: 3 }, shortLosses: 0, score: 50, total: 6, openings: [{ family: 'Defesa Francesa', color: 'b', games: 4, w: 4, d: 0, l: 0, score: 100, avgOpp: 1500 }],
  byColor: { w: { n: 3, score: 50 }, b: { n: 3, score: 50 } }, timeTrouble: { pctLossesOnTime: 0, gamesWithClock: 0, lowClockLosses: 0 }, afterLoss: { n: 0, score: 0 }, afterWin: { n: 0, score: 0 },
  vsStrength: Array.from({ length: 5 }, () => ({ label: '', n: 0, score: 0 })),
  deep: { games: 4, moves, phaseAcc: { abertura: 95, 'meio-jogo': 90 }, phaseMoves: { abertura: moves / 2, 'meio-jogo': moves / 2 }, phaseGames: { abertura: 4, 'meio-jogo': 4 }, blundersPerGame: 0, errorsByPhase: {}, missedTactics: 0, conversion: { winningPositions: 0, converted: 0 } },
} as unknown as Report)
test('nota com poucos lances aparece como indício, com o que falta', () => {
  const r = rep(100)
  diagnose(r)
  const skill = r.strengths.filter((s) => /nota/.test(s))
  assert.ok(skill.length && skill.every((s) => s.startsWith('Indício')), skill.join())
  assert.ok(skill.some((s) => /Faltam \d+ lances para confirmar/.test(s)))
  assert.ok(!r.strengths.some((s) => s.startsWith('Sua arma')), 'quatro partidas não fazem uma arma')
  const big = rep(2400)
  diagnose(big)
  assert.ok(big.strengths.some((s) => /é um ponto forte/.test(s)))
})

/* Z025 */
test('a perda média diz de quantas partidas veio', () => {
  assert.match(lossText({ loss: 8.2, lossN: 3, n: 14, score: 40 }), /medidos em 3 partidas analisadas.*14 partidas passaram por aqui, com 40%.*nas outras 11, só o resultado.*indício/)
  assert.doesNotMatch(lossText({ loss: 8, lossN: 6, n: 6, score: 40 }), /outras|indício/)
})

/* Z053 e Z118 */
test('cinquenta revisões vencidas: o dia mostra dez e o foco adiado diz com quanto tempo entra', () => {
  const s = sanitizeState({ srs: Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['lb:x' + i, { ease: 2.5, interval: 1, due: 1, reps: 1, lapses: 0 }])) })
  const f = { title: 'Treino de relógio', why: '', route: '#/taticas/corrida' }
  s.profile.report = { plan: [f] }
  const at = (m: number) => buildPlan(s, [], m)
  const t = at(15)
  assert.match(t.find((x) => x.id === 'rev')!.title, /Revisar 10 /)
  assert.ok(t.reduce((a, x) => a + x.min, 0) <= 15)
  assert.ok(!hasFocus(t, f))
  const txt = postponed(t, f, 15, at)
  assert.match(txt, /^Adiado: os 15 minutos de hoje foram para /)
  const fit = [20, 40].find((m) => hasFocus(at(m), f))
  assert.equal(/Com (\d+) minutos/.exec(txt)?.[1], fit ? String(fit) : undefined)
})

/* Z067 */
test('conjunto fechado antes da meta: o título guardado não aponta mais para a meta', () => {
  const order = Array.from({ length: 60 }, (_, i) => 'p' + i)
  const c = { mode: 'livre', order, cycles: [{ start: '2026-12-01', log: Object.fromEntries(order.slice(0, 30).map((k) => [k, [1, 1, 1, 5]])), days: {} }] } as unknown as Campaign
  assert.match(placeOf(c, 1, 'p29'), /posição 30 \(meta inicial de 60\)/)
  const f = freeze(c, '2026-12-10')
  assert.equal(closedTitle(f), 'Ciclo 1, conjunto fechado com 30 posições')
  assert.match(placeOf(f, 2, 'p29'), /posição 30 de 30/)
})

/* Z045 e Z046 */
test('os lances citados nas partidas modelo existem na partida', () => {
  const all = masters as unknown as MasterGame[]
  for (const m of Object.values(MODELS)) assert.equal(all.find((g) => g.id === m.id)!.moves[m.ply], m.san, m.id)
  // a estrutura prometida aparece mesmo do lado do mestre
  for (const k of Object.keys(MODELS).filter((x) => x.includes(':'))) {
    const g = all.find((x) => x.id === MODELS[k].id)!
    const ch = new Chess()
    assert.ok(g.moves.some((san) => { ch.move(san); return formationsOf(ch.fen(), g.color).some((f) => f.id + ':' + f.side === k) }), k)
  }
})
test('partida modelo: estrutura fraca primeiro, depois a nota mais baixa, e nada quando não há', () => {
  assert.equal(modelFor([{ key: 'india:a', label: 'x', games: 6 }], [])!.id, 'karpov')
  assert.equal(modelFor([], [{ k: 'Tática', v: 40, low: true }])!.id, 'kasparov99')
  assert.equal(modelFor([], [{ k: 'Finais', v: 30, low: false }, { k: 'Tática', v: 40, low: false }]), null)
  assert.equal(modelFor([], [{ k: 'Tática', v: 90, low: false }]), null)
})
test('estruturas: toda posição do exercício tem plano, e os lances errados são errados no tabuleiro', () => {
  const quiz = structureQuiz([...(positions as { fen: string }[]).map((p) => p.fen), ...(bank as unknown as { p: string[][] }).p.map((p) => p[1])])
  const kinds = new Set(quiz.map((q) => q.id + ':' + q.side))
  assert.ok(quiz.length >= 100 && kinds.size >= 8, `${quiz.length} posições, ${kinds.size} lados`)
  for (const q of quiz) {
    const plan = PLAN_Q[q.id + ':' + q.side]
    assert.ok(plan, q.id + q.side)
    const me = q.fen.split(' ')[1] as 'w' | 'b'
    const aWhite = (me === 'w') === (q.side === 'a')
    const at = fromFen(q.fen)
    const files = (c: 'w' | 'b') => new Set(Object.entries(at).filter(([, p]) => p === c + 'P').map(([s]) => s[0]))
    for (const [, why] of plan.no) {
      const blocked = /A casa (\S+) está ocupada/.exec(squares(why, aWhite))
      if (blocked) assert.equal(at[blocked[1]], (me === 'w' ? 'b' : 'w') + 'P', `${q.fen} ${blocked[1]}`)
      const gone = /^O peão (\S) já foi trocado/.exec(why)
      if (gone) assert.ok(!files(me).has(gone[1]), `${q.fen} peão ${gone[1]}`)
    }
  }
  assert.equal(FORMATIONS.length, 6)
  assert.equal(squares('{b4} e {b5}', false), 'b5 e b4')
})

/* Z060 e Z062 */
test('calibragem: só conclui com amostra e conta o falso alarme', () => {
  const few = calibration({ 'certeza-3': { ok: 1, total: 3, level: 1 } })
  assert.equal(few.rows[2].pct, null)
  assert.match(few.text, /Faltam 7/)
  const over = calibration({ 'certeza-3': { ok: 5, total: 12, level: 1 }, 'real-calma': { ok: 6, total: 10, level: 1 } })
  assert.match(over.text, /erra 7 de 12/)
  assert.deepEqual(over.alarm, { n: 4, of: 10, pct: 40 })
})

/* Z059 */
test('ritmo: soma por período e só divide por hora com amostra', () => {
  let t = addTime({}, '2026-12-30', 15, 1)
  t = addTime(t, '2026-12-30', 15, -3)
  assert.deepEqual(t, { '2026-12-30': [30, 1] })
  assert.equal(rhythm(t, '2026-12-30', 7).perHour, null)
  assert.equal(rhythm({ '2026-12-29': [7200, 15], '2026-10-01': [9999, 99] }, '2026-12-30', 7).perHour, 7.5)
  assert.equal(clock(3900), '1h05')
  assert.equal(Object.keys(addTime({ '2020-01-01': [1, 1] }, '2026-12-30', 1, 0)).length, 1)
  assert.deepEqual(sanitizeState({ time: { a: [5, 2], b: 'x', c: [-1, 1e99] } }).time, { a: [5, 2], c: [0, 100000] })
  assert.equal(keptOf({ srs: { a: { kept: 2 } }, repertoire: {}, finals: {} } as never), 2)
})

/* Z097: imagem e montagem */
test('montar: FEN certo, roque só onde cabe e posição impossível explicada', () => {
  const p = fromFen(START_FEN)
  assert.equal(build(p, 'w', 'KQkq').fen, START_FEN)
  assert.equal(castles({ e1: 'wK', a1: 'wR', e8: 'bK' }), 'Q')
  assert.deepEqual(spin(spin(p)), p)
  assert.equal(cellSq(0, false) + cellSq(0, true) + cellSq(63, false), 'a8h1h1')
  assert.match(build({ e1: 'wK' }, 'w', '').error!, /Falta o rei preto/)
  assert.match(build({ e1: 'wK', e8: 'bK', a8: 'wP' }, 'w', '').error!, /peão/)
  assert.match(build({ e1: 'wK', e8: 'bK', e5: 'wR' }, 'w', '').error!, /rei preto está em xeque/)
  assert.equal(build({ e1: 'wK', e8: 'bK', e5: 'wR' }, 'b', '').error, undefined)
  assert.equal(placement(fromCells(Array(64).fill(null).map((_, i) => (i === 0 ? 'wR' : null)), true)), '8/8/8/8/8/8/8/7R')
})
test('imagem sem tabuleiro não vira posição', () => {
  const w = 300, h = 200
  const plain = { data: new Uint8Array(w * h * 4).fill(200), w, h }
  assert.equal(readBoard(plain), null)
  const noise = { data: Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 7919 + ((i * i) % 251)) % 256), w, h }
  assert.equal(readBoard(noise), null)
  const cells = Array<string | null>(64).fill(null)
  cells[4] = 'wK'; cells[60] = 'bK'
  assert.equal(fromBlack(cells), true)
})

/* Z096: PGN fora do comum */
test('PGN com variante, comentário, promoção e NAG sobrevive à ida e volta', () => {
  const pgn = '[Event "x"]\n[SetUp "1"]\n[FEN "8/P6k/8/8/8/8/7K/8 w - - 0 1"]\n\n1. a8=N $1 {vira cavalo} (1. a8=Q Kg7) Kg7 *'
  const t = parsePgn(pgn)
  assert.deepEqual(mainline(t.root).slice(1).map((n) => n.san), ['a8=N', 'Kg7'])
  assert.equal(t.root.children.length, 2)
  const back = parsePgn(toPgn(t))
  assert.deepEqual(mainline(back.root).slice(1).map((n) => n.san), ['a8=N', 'Kg7'])
  assert.equal(back.root.children[1].san, 'a8=Q')
  assert.match(mainline(back.root)[1].comment, /cavalo/)
})
/* Z022, Z023: mate das pretas */
test('mate a favor das pretas é negativo para as brancas', () => {
  assert.equal(winPct({ cp: null, mate: -2 }), 0)
  assert.equal(fmtEval({ cp: null, mate: -2 }), '#-2')
})

/* Z047 */
test('abertura e tema juntos: cada puzzle tem os dois, e as contagens batem', async () => {
  const { loadBank, loadOrigins, openingCounts, both } = await import('../src/lib/bank')
  const [b, from] = [await loadBank(), await loadOrigins()]
  assert.ok(b.filter((p) => from.has(p.id)).length >= 2400)
  const all = openingCounts(b, from, null)
  const theme = b.find((p) => p.themes.length)!.themes[0]
  const some = openingCounts(b, from, theme)
  assert.ok(all.length > 50 && some.length > 5)
  for (const [o, n] of some.slice(0, 10)) {
    const l = both(b, from, theme, o)
    assert.equal(l.length, n)
    assert.ok(l.every((p) => p.themes.includes(theme) && from.get(p.id) === o))
    assert.ok(n <= all.find(([x]) => x === o)![1])
  }
  assert.ok(!all.some(([o]) => /Defense|Opening|Attack|Gambit\b/.test(o)), all.map(([o]) => o).filter((o) => /Defense|Opening|Attack|Gambit\b/.test(o)).join())
})

/* Z006 */
test('baixar de novo com sobreposição: cada partida uma vez, e ficam as mais recentes', async () => {
  const { recentOnly } = await import('../src/lib/scan')
  const g = (site: string, id: string, date: number) => ({ site, id, date }) as never
  const l = recentOnly([g('lichess', 'a', 1), g('lichess', 'b', 2), g('chesscom', 'a', 3), g('lichess', 'b', 2), g('lichess', 'c', 4)], 3) as unknown as { site: string; id: string }[]
  assert.deepEqual(l.map((x) => x.site + x.id), ['lichessb', 'chesscoma', 'lichessc'])
})
test('PGN sem sentido não trava nem inventa lances', () => {
  assert.equal(mainline(parsePgn('isto não é uma partida').root).length, 1)
  assert.deepEqual(mainline(parsePgn('1. e4 e5 2. Ke4 Nc6').root).slice(1).map((n) => n.san).slice(0, 2), ['e4', 'e5'])
})
