import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { grade, ownGame, fill, type MasterGame } from '../src/lib/masters'
import { understand, answer } from '../src/lib/ask'
import { sample, precision } from '../src/lib/checks'
import { SKILLS, LEVEL_TOP, UP_N, CHALLENGE_N, DIVISIONS, bandOf, draw, placed, weekId, challenge, rival, nextOpp, tourPoints, type Tour } from '../src/lib/skills'
import { sanitizeState } from '../src/lib/sanitize'
import type { BankPuzzle } from '../src/lib/bank'
import type { GameRecord, MyMove } from '../src/lib/record'

const json = (f: string) => JSON.parse(readFileSync(new URL('../src/data/' + f, import.meta.url), 'utf8'))
const raw = json('banco.json')
const bank: BankPuzzle[] = raw.p.map(([id, fen, moves, rating, t]: [string, string, string, number, number[]]) => ({ id: 'lb:' + id, fen, moves: moves.split(' '), rating, themes: t.map((i) => raw.temas[i]) }))

test('partidas de mestres: lances legais, custo do mestre coerente e momentos marcados', () => {
  const games = json('mestres.json') as MasterGame[]
  assert.equal(games.length, 8)
  for (const g of games) {
    const ch = new Chess()
    const by = new Map(g.turns.map((t) => [t.ply, t]))
    g.moves.forEach((san, ply) => {
      const fen = ch.fen()
      const m = ch.move(san)
      const t = by.get(ply)
      if (!t) return
      assert.equal(m.color, g.color, g.id)
      const uci = m.from + m.to + (m.promotion ?? '')
      const c = t.cands.find((x) => x[0] === uci)
      if (c) assert.equal(c[1], t.loss, `${g.id} ${san}`)
      assert.equal(t.line[0] ?? uci, uci)
      for (const [u] of t.cands) assert.ok(new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), `${g.id} ${u}`)
      if (t.key) assert.ok(t.loss < 8)
    })
    const keys = g.turns.filter((t) => t.key).length
    assert.ok(keys >= 5 && keys <= 8, g.id)
    if (g.end === 'Mate') assert.ok(ch.isCheckmate(), g.id)
  }
})
test('nota do lance: tão bom quanto o do mestre vale igual', () => {
  assert.equal(grade('e2e4', 'e2e4', 30, 30), 'mestre')
  assert.equal(grade('d2d4', 'e2e4', 4, 0), 'igual')
  assert.equal(grade('d2d4', 'e2e4', 12, 15), 'igual')
  assert.equal(grade('d2d4', 'e2e4', 7, 0), 'bom')
  assert.equal(grade('d2d4', 'e2e4', 10, 0), 'fraco')
})
test('partida trazida: precisa ser completa; análise preenche o lance', async () => {
  const g0 = (json('mestres.json') as MasterGame[])[0]
  const text = (l: string[]) => '[White "A"]\n[Black "B"]\n\n' + l.map((s, i) => (i % 2 ? s : `${i / 2 + 1}. ${s}`)).join(' ') + ' *'
  assert.equal(ownGame(text(g0.moves.slice(0, 10)), 'w'), null)
  assert.equal(ownGame('nada', 'w'), null)
  const g = ownGame(text(g0.moves), 'b')!
  assert.deepEqual(g.moves, g0.moves)
  assert.ok(g.turns.length && g.turns.every((t) => t.ply % 2 === 1 && t.ply >= 14))
  const fen = new Chess().fen()
  const line = (uci: string, cp: number) => ({ pv: [uci], cp, mate: undefined, depth: 13, multipv: 1 })
  const fake = (async (f: string) => ({ lines: f === fen ? [line('e2e4', 50), line('d2d4', 40)] : [line('e7e5', -400)] })) as never
  const t = await fill({ ply: 0, loss: -1, wp: 50, cands: [], line: [], best: [], h: [-1, -1, -1] }, fen, 'g2g4', fake)
  assert.ok(t.loss > 20, String(t.loss))
  assert.equal((await fill(t, fen, 'e2e4', fake)).loss, 0)
})

const mv = (ply: number, o: Partial<MyMove> = {}): MyMove => ({ ply, uci: 'e2e4', san: 'e4', loss: 0, wp: 50, phase: 'meio-jogo', st: 0, mat: 0, ...o })
const rec = (i: number, o: Partial<GameRecord> = {}): GameRecord => ({ v: 1, key: 'k' + i, site: 'lichess', user: 'x', url: '', date: i, color: 'w', tc: 'rapid', result: 'win', myRating: 1500, oppRating: 1500, family: i % 2 ? 'Defesa Siciliana' : 'Defesa Francesa', initial: 600, moves: ['e4', 'e5'], my: [mv(1, { phase: 'abertura' }), mv(21)], ...o })
test('perguntas: entende o assunto e não inventa quando não entende', () => {
  const recs = Array.from({ length: 6 }, (_, i) => rec(i))
  assert.deepEqual(understand('por que eu perco na siciliana?', recs), { topic: 'abertura', family: 'Defesa Siciliana' })
  assert.equal(understand('Estou melhorando?', recs)?.topic, 'evolucao')
  assert.equal(understand('o relógio me atrapalha', recs)?.topic, 'relogio')
  assert.equal(understand('o que treino hoje', recs)?.topic, 'hoje')
  assert.equal(understand('por que eu perco?', recs)?.topic, 'derrotas')
  assert.equal(understand('qual a capital da França', recs), null)
})
test('respostas: pouca amostra é avisada e a comparação exige 20 partidas', () => {
  const six = Array.from({ length: 6 }, (_, i) => rec(i))
  assert.ok(answer('vantagem', six).text.join(' ').includes('não chegou a 80%'))
  assert.ok(answer('derrotas', six).few)
  assert.ok(answer('evolucao', six).text[0].includes('20 partidas'))
  assert.ok(answer('fraqueza', []).text[0].includes('nenhuma'))
  const won = answer('vantagem', [rec(1, { my: [mv(21, { wp: 90, loss: 40 })], result: 'loss' }), rec(2, { my: [mv(21, { wp: 90 })] })])
  assert.ok(won.text[0].includes('em 2 partidas e venceu 1: 50%'))
  assert.equal(won.spots?.length, 1)
})
test('conferência: amostra estável, com rótulos raros, e precisão sem contar dúvida', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
  const err = { fen, best: 'g1f3', line: ['g1f3'], reply: [], motif: 'posicional' as const, why: '' }
  const recs = Array.from({ length: 50 }, (_, i) => rec(i, { my: [mv(41, { phase: 'final', loss: 12, err, uci: 'd1h5', san: 'Qh5', left: i === 7 ? 10 : 300, wp: 65 })] }))
  const a = sample(recs)
  assert.equal(a.length, 30)
  assert.deepEqual(a.map((x) => x.id), sample([...recs].reverse()).map((x) => x.id))
  assert.equal(a.filter((x) => x.label === 'r:apuro').length, 1)
  const [p] = precision({ a: { v: 'certo', l: 'f:final', n: '', at: 1 }, b: { v: 'errado', l: 'f:final', n: '', at: 1 }, c: { v: 'duvida', l: 'f:final', n: '', at: 1 } })
  assert.deepEqual([p.ok, p.bad, p.doubt], [1, 1, 1])
  assert.ok(p.lo > 0 && p.lo < 50 && p.hi > 50 && p.hi < 100)
})
test('competências: há posições para todos os assuntos e níveis', () => {
  for (const k of SKILLS) for (let b = 1; b <= LEVEL_TOP; b++) {
    const l = draw(bank, k, b, UP_N, {}, new Set())
    assert.equal(l.length, UP_N, `${k.id} ${b}`)
    assert.ok(l.every((p) => bandOf(p.rating) === b))
  }
  assert.equal(placed([{ band: 2, ok: true }, { band: 3, ok: true }, { band: 4, ok: false }, { band: 3, ok: true }]), 3)
  assert.equal(placed([{ band: 2, ok: false }, { band: 1, ok: false }, { band: 1, ok: false }, { band: 1, ok: false }]), 1)
  assert.equal(placed([{ band: 3, ok: true }, { band: 4, ok: true }, { band: 5, ok: true }, { band: 5, ok: true }]), 5)
})
test('desafio: igual para todos na mesma semana, diferente na outra', () => {
  assert.equal(weekId(Date.UTC(2026, 11, 24)), '2026-52')
  assert.equal(weekId(Date.UTC(2027, 0, 1)), '2026-53')
  assert.equal(weekId(Date.UTC(2027, 0, 4)), '2027-01')
  for (const d in DIVISIONS) {
    const a = challenge(bank, '2026-52', d).map((p) => p.id)
    assert.equal(new Set(a).size, CHALLENGE_N)
    assert.deepEqual(a, challenge([...bank].reverse(), '2026-52', d).map((p) => p.id))
    assert.notDeepEqual(a, challenge(bank, '2026-53', d).map((p) => p.id))
  }
  assert.deepEqual(rival('8-242'), { ok: 8, secs: 242 })
  assert.equal(rival('99-1'), null)
  assert.equal(rival('<b>'), null)
})
test('torneio: vitória sobe o adversário, derrota desce', () => {
  const L = [1000, 1100, 1200]
  const t: Tour = { at: 1, level: 1100, games: [] }
  assert.equal(nextOpp(t, L), 1100)
  t.games.push({ opp: 1100, r: 'win', color: 'w' })
  assert.equal(nextOpp(t, L), 1200)
  t.games.push({ opp: 1200, r: 'win', color: 'b' })
  assert.equal(nextOpp(t, L), 1200)
  t.games.push({ opp: 1200, r: 'loss', color: 'w' }, { opp: 1100, r: 'draw', color: 'b' })
  assert.equal(nextOpp(t, L), 1100)
  assert.equal(tourPoints(t), 2.5)
})
test('campos novos passam pela conferência do backup', () => {
  const s = sanitizeState({ version: 1, xp: 0, checks: { a: { v: 'certo', l: 'x', n: 5 }, b: 3 }, skills: { mate: { level: 99, at: 1 } }, challenge: { w: { ok: 50, secs: -1 } }, tour: { at: 1, level: 1200, games: [{ opp: 1200, r: 'hack', color: 'b' }] } })
  assert.deepEqual(Object.keys(s.checks), ['a'])
  assert.equal(s.checks.a.n, '')
  assert.equal(s.skills.mate.level, 5)
  assert.equal(s.challenge.w.ok, 10)
  assert.equal(s.tour!.games[0].r, 'draw')
  assert.equal(sanitizeState({}).tour, undefined)
})
