/** Plano de evolução: temas, evidências, revisão espaçada, estágios, vantagens, finais, visão e plano do dia. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { flipped } from '../src/lib/explain'
import { themesOf } from '../src/lib/themes.ts'
import { evidenceOf, labelsOf, labelRows } from '../src/lib/evidence.ts'
import { wilson, trustOf, bootstrap } from '../src/lib/stats.ts'
import { srsReview, type SrsItem } from '../src/lib/srs.ts'
import { masteryOf, nextAction, PATTERN_THEMES } from '../src/lib/mastery.ts'
import { advantageReport } from '../src/lib/advantage.ts'
import { eligible, parseTable } from '../src/lib/tablebase.ts'
import { formationsOf, formationReport } from '../src/lib/formations.ts'
import { heatmap, clockReport, habits, seen } from '../src/lib/habits.ts'
import { makeQ, listPieces } from '../src/lib/vision.ts'
import { buildPlan } from '../src/lib/plan.ts'
import { PATTERNS, criticalReport, patterns, spots } from '../src/lib/coach.ts'
import { ownId } from '../src/lib/scan.ts'
import { sanitizeState, sanitizeRecords } from '../src/lib/sanitize.ts'
import { THEMES } from '../src/data/openings.ts'
import type { GameRecord, MyMove } from '../src/lib/record.ts'

const json = (f: string) => JSON.parse(readFileSync(new URL('../src/data/' + f, import.meta.url), 'utf8'))
const DAY = 864e5
const mv = (o: Partial<MyMove> = {}): MyMove => ({ ply: 21, uci: 'e2e4', san: 'e4', loss: 1, wp: 50, phase: 'meio-jogo', st: 0, mat: 0, ...o })
const bad = (o: Partial<MyMove> = {}) => mv({ loss: 25, err: { fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', best: 'e1e2', line: ['e1e2'], reply: [], motif: 'peca-solta', piece: 'n', why: 'x' }, ...o })
const game = (i: number, my: MyMove[], o: Partial<GameRecord> = {}): GameRecord => ({ v: 1, key: 'k' + i, site: 'lichess', user: 'eu', url: '', date: i, color: 'w', tc: 'blitz', result: 'loss', myRating: 1500, oppRating: 1500, family: 'A' + (i % 3), initial: 300, moves: [], my, ...o })
const times = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))

test('temas: um erro pode ter vários, e posição sem tática não tem nenhum', () => {
  // cavalo dá xeque em c7 atacando rei e torre
  assert.deepEqual(themesOf('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', ['d5c7', 'e8d7', 'c7a8']), ['garfo'])
  assert.deepEqual(themesOf('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', ['a1a8']).sort(), ['mate', 'primeiraFileira'])
  assert.deepEqual(themesOf('6rk/6pp/8/4N3/8/8/8/4K3 w - - 0 1', ['e5f7']).sort(), ['mate', 'mateAbafado'])
  assert.deepEqual(themesOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e2e4', 'e7e5']), [])
  assert.deepEqual(themesOf('lixo', ['x']), [])
})

test('incerteza: Wilson, confiança e reamostragem', () => {
  assert.deepEqual(wilson(0, 0), [0, 100])
  assert.deepEqual(wilson(5, 10), [24, 76])
  assert.equal(wilson(0, 10)[0], 0)
  assert.deepEqual([trustOf(14), trustOf(15), trustOf(40)], ['baixa', 'média', 'alta'])
  const f = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length
  assert.deepEqual(bootstrap([3, 3, 3], f), [3, 3])
  assert.ok(Number.isNaN(bootstrap([1], f)[0]))
  assert.deepEqual(bootstrap([1, 2, 9], f), bootstrap([1, 2, 9], f))
})

test('evidência: denominador, posições distintas e tendência só com 20 partidas', () => {
  const few = times(5, (i) => game(i, [bad(), bad(), mv()]))
  const e = evidenceOf(spots(few).filter((s) => s.move.err), few)
  assert.deepEqual([e.n, e.distinct, e.games, e.total, e.share, e.trend, e.trust], [10, 1, 5, 5, 100, null, 'baixa'])
  const many = times(40, (i) => game(i, [i < 20 ? bad() : mv(), mv()]))
  assert.equal(evidenceOf(spots(many).filter((s) => s.move.err), many).trend, 'caindo')
  assert.equal(evidenceOf([], []).rate, 0)
})

test('rótulos vêm de fatos: relógio, vantagem, final, ameaça', () => {
  const m = bad({ wp: 90, loss: 45, phase: 'final', left: 10, threat: { k: 'peca', o: 'ignorada', uci: 'e8e7' } as never })
  assert.deepEqual(labelsOf({ game: game(1, [m]), move: m }).sort(), ['d:ameaca', 'f:final', 'r:apuro', 'v:ganha'])
  const ok = mv()
  assert.deepEqual(labelsOf({ game: game(1, [ok]), move: ok }), [])
  assert.deepEqual(labelRows([]), [])
})

test('FSRS: erro volta logo, acerto espaça, item antigo é aproveitado e retenção exige outro dia', () => {
  const t = 1e12
  const a = srsReview(undefined, 0, t)
  assert.ok(a.due - t < 2 * 60e3 && a.lapses === 1)
  const b = srsReview(a, 2, a.due)
  assert.equal(b.kept, undefined) // acertar um minuto depois não prova memória
  const c = srsReview(b, 2, b.due)
  assert.equal(c.kept, 1)
  assert.ok(c.interval > b.interval)
  assert.equal(srsReview(b, 1, b.due).kept, undefined) // com dica não conta
  const old: SrsItem = { ease: 2.5, interval: 8, due: t, reps: 3, lapses: 0 }
  const n = srsReview(old, 2, t)
  assert.ok(n.interval > 8 && n.interval < 120, String(n.interval))
  assert.equal(old.s, undefined) // não altera o original
})

test('estágios de domínio: cada um exige a sua prova', () => {
  const now = 100 * DAY
  const recs = times(5, (i) => game(i, [bad(), ...times(9, () => mv())]))
  const [p] = patterns(recs)
  const at = (srs: Record<string, SrsItem>, logs: never[] | object[], g = recs) => masteryOf(p, g, logs as never, srs, now)
  assert.equal(at({}, []).stage, 'nao-treinado')
  const items = (o: Partial<SrsItem>) => Object.fromEntries(p.spots.slice(0, 3).map((s) => ['own:' + ownId(s.game, s.move.ply), { ease: 2.5, interval: 1, due: now + DAY, reps: 1, lapses: 0, ...o }]))
  assert.equal(at(items({ reps: 0 }), []).stage, 'correcao')
  const kept = at(items({}), [])
  assert.equal(kept.stage, 'retencao')
  assert.match(nextAction(p, kept)!.href, /novas$/) // nada vencido: adianta a etapa seguinte
  assert.match(nextAction(p, at(items({ due: now - 1 }), []))!.href, /treinar\/solta$/)
  assert.equal(at(items({ kept: 1 }), []).stage, 'generalizacao')
  const log = (ok: number) => [{ p: 'solta', at: 50, ok, total: 8, k: 'new' }]
  assert.equal(at(items({ kept: 1 }), log(5)).stage, 'generalizacao')
  assert.equal(at(items({ kept: 1 }), log(6)).stage, 'observacao')
  const after = [...recs, ...times(20, (i) => game(60 + i, times(10, () => mv())))]
  assert.equal(at(items({ kept: 1 }), log(8), after).stage, 'consolidado')
  const worse = [...times(20, (i) => game(i, times(10, () => mv()))), ...times(12, (i) => game(60 + i, [bad(), ...times(9, () => mv())]))]
  assert.equal(at(items({ kept: 1 }), log(8), worse).stage, 'reincidente')
})

test('vantagens: uma por partida, só se durar, e sem contar duas vezes', () => {
  const up = (wp: number, o = {}) => mv({ wp, ...o })
  const won = game(1, [up(80), up(85), up(90)], { result: 'win' })
  const blip = game(2, [up(80), up(50), up(80)])
  const lost = game(3, [up(80), up(82), up(85, { loss: 40, left: 5 }), up(20), up(15), up(10)])
  const saved = game(4, [up(20), up(15), up(10)], { result: 'draw' })
  const r = advantageReport([won, blip, lost, saved])
  assert.deepEqual([r.wins.length, r.converted, r.saves.length, r.saved], [2, 1, 1, 1])
  assert.deepEqual(r.causes, [['Pouco tempo no relógio', 1]])
})

test('tabela de finais: até 7 peças, sem roque, e ponto de vista do aluno', () => {
  assert.ok(eligible('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1'))
  assert.ok(!eligible('r3k3/8/8/8/8/8/8/4K2R w K - 0 1'))
  assert.ok(!eligible('4k3/pppp4/8/8/8/8/PPPP4/4K3 w - - 0 1'))
  const t = parseTable({ category: 'win', moves: [{ uci: 'e2e4', san: 'e4', category: 'loss' }, { uci: 'e1d1', san: 'Kd1', category: 'draw' }, { uci: 'e1f1', san: 'Kf1', category: 'unknown' }] })
  assert.deepEqual([t.v, ...t.moves.map((m) => m.v)], ['vitória', 'vitória', 'empate', null])
})

test('formações pelos peões, com cores trocadas', () => {
  const french = '4k3/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/4K3 w - - 0 1'
  assert.deepEqual(formationsOf(french, 'w'), [{ id: 'francesa', side: 'a' }])
  assert.deepEqual(formationsOf(french, 'b'), [{ id: 'francesa', side: 'b' }])
  assert.deepEqual(formationsOf('4k3/pp3ppp/2p5/3p4/3P4/4P3/PP3PPP/4K3 w - - 0 1', 'w'), [{ id: 'carlsbad', side: 'a' }])
  assert.deepEqual(formationsOf('4k3/pp2pp1p/3p2p1/8/2P1P3/8/PP3PPP/4K3 w - - 0 1', 'b').map((x) => x.id), ['maroczy'])
  assert.deepEqual(formationsOf(new Chess().fen(), 'w'), [])
  assert.deepEqual(formationReport([]), [])
})

test('mapa de casas gira para as pretas; relógio e hábitos aceitam falta de dados', () => {
  assert.deepEqual([seen('e2', 'w'), seen('e7', 'b'), seen('a8', 'b')], ['e2', 'd2', 'h1'])
  const h = heatmap([game(1, [bad(), mv()], { color: 'b' })])
  assert.deepEqual(h.cells.map((c) => [c.sq, c.n, c.errs.length]), [['d5', 2, 1]])
  assert.equal(heatmap([]).base, 0)
  assert.equal(clockReport([game(1, [mv()])]).n, 0)
  assert.ok(!habits([]).some((f) => /NaN|Infinity/.test(f.v)))
})

test('momentos críticos da abertura aparecem sem entrar na comparação', () => {
  const r = criticalReport([game(1, [mv({ phase: 'abertura', crit: 2, wp: 30, loss: 20 }), mv({ crit: 1, wp: 70 })])])
  assert.equal(r.total, 2)
  assert.deepEqual(r.kinds.map((k) => k.n), [1, 0, 1])
  assert.equal(sanitizeRecords([game(1, [mv({ crit: 2 })], { moves: ['e4'] })])[0]?.my[0]?.crit, 2)
})

test('visão: respostas conferidas no tabuleiro', () => {
  const p = (fen: string, moves = ['a1a8']) => ({ id: 'x', fen, moves, rating: 1000, themes: [] })
  assert.deepEqual(makeQ('xeques', p('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1'))!.squares, ['a8'])
  assert.deepEqual(makeQ('fuga', p('7k/8/8/8/8/8/8/K6r w - - 0 1'))!.squares!.sort(), ['a2', 'b2'])
  assert.deepEqual(makeQ('contar', p('4k3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1'))?.counts ?? null, null)
  assert.deepEqual(makeQ('contar', p('4k3/8/4p3/3n4/8/8/3R4/4K3 w - - 0 1'))!.counts, [1, 1])
  const q = makeQ('cegas', p('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1'))!
  assert.equal(q.answer, 'Ra8#')
  assert.ok(q.options!.includes('Ra8#') && q.options!.length === 4)
  assert.deepEqual(listPieces('6k1/5p2/8/8/8/8/8/R3K3 w - - 0 1'), ['Re1, Ta1', 'Rg8, f7'])
})

test('plano do dia respeita o tempo e não quebra sem dados', () => {
  const s = sanitizeState({})
  for (const m of [15, 20, 40]) {
    const t = buildPlan(s, [], m)
    assert.ok(t.length && t.reduce((x, y) => x + y.min, 0) <= m)
    assert.equal(new Set(t.map((x) => x.id)).size, t.length)
  }
  const t = buildPlan(s, times(5, (i) => game(i, [bad()])), 20)
  assert.ok(t.some((x) => x.id === 'pad:solta'))
})

test('estado novo passa pela conferência do backup', () => {
  const s = sanitizeState({ labs: { real: { ok: 3, total: 5, level: 9 } }, plan: { minutes: 40, day: '2026-12-24', done: ['rev', 5] }, training: [{ p: 'solta', at: 1, ok: 1, total: 2, k: 'new' }, { p: 'solta', at: 1, ok: 1, total: 2, k: '<b>' }], srs: { a: { ease: 2.5, interval: 1, due: 1, reps: 1, lapses: 0, s: 3, d: 5, last: 1, kept: 2 } } })
  assert.ok(s.labs.real.level <= 3)
  assert.equal(s.plan.minutes, 40)
  assert.deepEqual(s.training.map((l) => l.k), ['new', undefined])
  assert.equal(s.srs.a.kept, 2)
  assert.deepEqual(sanitizeState({}).missao.passos, [])
})

test('dados: todo puzzle e toda posição são legais e usam temas conhecidos', () => {
  const { temas, p } = json('banco.json') as { temas: string[]; p: [string, string, string, number, number[]][] }
  assert.ok(p.length > 2000)
  assert.equal(new Set(p.map((x) => x[0])).size, p.length)
  for (const t of temas) assert.ok(THEMES[t], t)
  for (const [id, l] of Object.entries(PATTERN_THEMES)) {
    assert.ok(PATTERNS[id], id)
    for (const t of l) assert.ok(temas.includes(t), t)
  }
  for (const id of Object.keys(PATTERNS)) assert.ok(PATTERN_THEMES[id], id)
  const play = (fen: string, l: string[]) => {
    const ch = new Chess(fen)
    for (const u of l) ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
  }
  for (const x of p) play(x[1], x[2].split(' '))
  for (const x of json('posicoes.json') as { k: string; fen: string; uci?: string; line?: string[]; best?: string }[]) {
    if (x.k === 'ameaca' || x.k === 'calma') {
      // a linha é do adversário, com a vez passada a ele, e já começa pelo lance dele
      assert.equal(x.line![0], x.uci)
      play(flipped(new Chess(x.fen)).fen(), x.line!)
    } else play(x.fen, [...(x.uci ? [x.uci] : []), ...(x.line ?? [])])
    if (x.best) play(x.fen, [x.best])
  }
})
