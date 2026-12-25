/** Prova sem confirmação antecipada, componentes separados, passaporte, efeito nas partidas e importação de backup. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { answer, cur, forecast, freeze, gap, gradeLine, parts, reasons, start, type Item, type Test } from '../src/lib/ciclos'
import { COMPS, effect, familyThemes, levelOf, passport, type Proof } from '../src/lib/passaporte'
import { compareBackup, readBackup, restore, sanitizeState, writeBackup } from '../src/lib/sanitize'
import { buildPlan } from '../src/lib/plan'
import { blank } from '../src/lib/finais'
import type { GameRecord, MyMove } from '../src/lib/record'

const DAY = 864e5
const no = () => false
const it = (o: Partial<Item> = {}): Item => ({ id: 'lb:x', fen: '', line: ['a1a2', 'h8h7', 'a2a3', 'h7h6', 'a3a4'], rating: 1500, themes: ['garfo'], ...o })

test('prova: a linha confirmada é corrigida inteira, sem revelar nada antes', () => {
  const full = it().line
  assert.deepEqual(gradeLine(it(), full, false, no), { st: 'certo', good: 3, at: 5 })
  // o começo certo não vira acerto da linha
  assert.deepEqual(gradeLine(it(), ['a1a2', 'h8h7', 'b1b2'], false, no), { st: 'erro', good: 1, at: 2, bad: 2 })
  assert.deepEqual(gradeLine(it(), ['b1b2'], false, no), { st: 'erro', good: 0, at: 0, bad: 0 })
  // linha curta ou outra defesa: segue pela resposta do banco, sem ponto a mais
  assert.deepEqual(gradeLine(it(), ['a1a2'], false, no), { st: 'segue', good: 1, at: 2 })
  assert.deepEqual(gradeLine(it(), ['a1a2', 'g8g7', 'c1c2'], false, no), { st: 'segue', good: 1, at: 2 })
  assert.deepEqual(gradeLine(it(), ['a1a2', 'h8h7'], false, no), { st: 'segue', good: 1, at: 2 })
  // só o primeiro lance, no teste de memória
  assert.deepEqual(gradeLine(it(), ['a1a2'], true, no), { st: 'certo', good: 1, at: 1 })
  // outro mate e outra solução conferida valem a linha inteira
  assert.equal(gradeLine(it(), ['b1b8'], false, (k) => k === 0).st, 'certo')
  assert.equal(gradeLine(it({ alt: ['c1c2'] }), ['c1c2'], false, no).st, 'certo')
  // solução extra só vale como primeiro lance
  assert.equal(gradeLine(it({ alt: ['c1c2'] }), ['a1a2', 'h8h7', 'c1c2'], false, no).st, 'erro')
  const trap = it({ trap: { f: '', t: 'd1d8', ok: ['a1a2'], l: [], b: [] } })
  assert.equal(gradeLine(trap, ['d1d8'], false, no).st, 'erro')
  assert.equal(gradeLine(trap, ['a1a2'], false, no).st, 'certo')
})

const T = (kind: Test['kind'], ok: number, n: number): Test => ({ kind, day: '2026-03-01', ok, n, level: 1500, secs: 20, traps: [2, 4], weak: [] })
const ids = Array.from({ length: 40 }, (_, i) => 'lb:' + i)
const items = new Map(ids.map((id, i) => [id, it({ id, themes: i % 4 ? ['garfo'] : ['defesa'] })]))
test('componentes: separados, com n, e ausente nunca vira zero', () => {
  let c = start({ mode: 'livre', minutes: 90, days: 5, level: 1500, order: ids }, Date.UTC(2026, 0, 5, 12))
  assert.ok(parts(c, items).every((p) => p.n === 0 && /aparece/.test(p.from)))
  assert.equal(forecast(c, '2026-01-05'), null)
  for (const [i, id] of ids.slice(0, 10).entries()) c = answer(c, id, [1, i % 2 ? 3 : 1, 3, 20], 30, i < 5 ? '2026-01-05' : '2026-01-06')
  const f = forecast(c, '2026-01-06')!
  assert.deepEqual([f.left, f.days, f.secs, f.late], [30, 6, 900, false])
  const p = Object.fromEntries(parts(c, items).map((x) => [x.id, x]))
  assert.deepEqual([p.precisao.ok, p.precisao.n, p.reconhecer.n, p.defesa.n], [5, 10, 0, 3])
  // reconhecer do 6º ciclo em diante não se mistura com a linha inteira
  c = freeze(c, '2026-01-06')
  c = { ...c, ended: '2026-02-01', cycles: [...Array(5).fill(cur(c)), { ...cur(c), log: Object.fromEntries(c.order.map((id) => [id, [1, 1, 1, 4]])) as never }], tests: [T('final', 10, 24), T('lembrar', 19, 20)] }
  const q = Object.fromEntries(parts(c, items).map((x) => [x.id, x]))
  assert.deepEqual([q.reconhecer.ok, q.reconhecer.n, q.precisao.from], [10, 10, 'ciclo 5'])
  assert.ok(gap(parts(c, items)), 'memória alta com posição nova baixa é lacuna')
  assert.ok(!gap(parts({ ...c, tests: [T('final', 20, 24), T('lembrar', 19, 20)] }, items)))
  assert.deepEqual(reasons({ ...c, why: { a: 'Parei cedo', b: 'Parei cedo', c: 'Não vi a defesa' } }).map((x) => [x.n, x.of]), [[2, 3], [1, 3]])
  const keep = sanitizeState({ ciclos: { cur: { ...c, tests: [{ ...T('novo', 5, 24), whole: [3, 9] }] }, past: [] } }).ciclos.cur!
  assert.deepEqual([keep.tests[0].kind, keep.tests[0].whole], ['novo', [3, 9]])
})

const P = (kind: Proof['kind'], ok: boolean | null, n = 20): Proof => ({ kind, ok, n, text: kind })
test('passaporte: aula não dá domínio; memória que falha pede reforço', () => {
  assert.equal(levelOf([]), 'sem')
  assert.equal(levelOf([P('partidas', null)]), 'diagnosticada')
  assert.equal(levelOf([P('teoria', true)]), 'compreendida')
  assert.equal(levelOf([P('teoria', true), P('pratica', true)]), 'praticada')
  assert.equal(levelOf([P('pratica', true), P('prova', true)]), 'dominada')
  assert.equal(levelOf([P('prova', true), P('memoria', true)]), 'consolidada')
  assert.equal(levelOf([P('prova', true), P('memoria', false)]), 'reforco')
  assert.equal(levelOf([P('memoria', true)]), 'sem')
  assert.equal(new Set(COMPS.map((c) => c.id)).size, COMPS.length)
  for (const c of COMPS) for (const r of c.req) assert.ok(COMPS.findIndex((x) => x.id === r) < COMPS.indexOf(c), `${c.id} vem antes de ${r}`)
})
test('passaporte: sem dados nada é inventado; lições concluídas param em compreendida', () => {
  const s = sanitizeState({})
  for (const e of passport(s, [])) { assert.equal(e.level, 'sem', e.comp.id); assert.match(e.next.href, /^#\//) }
  s.lessons = Object.fromEntries(['l01', 'l02', 'l03', 'l04', 'l05', 'l06'].map((id) => [id, { done: true, score: 100 }]))
  assert.equal(passport(s, []).find((e) => e.comp.id === 'estrategia')!.level, 'compreendida')
})
test('passaporte: falhar numa revisão reabre só aquela família e aponta o tema; prova travada manda para a base', () => {
  const s = sanitizeState({})
  s.finalsCourse.level = 1500
  const ok = (id: string) => ({ ...blank(), total: 10, ok: 9, best: 8, passed: 5, srs: { ease: 2.5, interval: 9, due: 9e15, reps: 2, lapses: 0, kept: 1 }, runs: Array.from({ length: 5 }, (_, i) => [id + i, 1] as [string, 1]) })
  for (const f of ['finais-mates', 'finais-peoes', 'finais-torres']) for (const t of familyThemes(f, 1500)) s.finals[t.id] = ok(t.id)
  const at = (id: string) => passport(s, []).find((e) => e.comp.id === id)!
  assert.deepEqual(['finais-mates', 'finais-peoes', 'finais-torres'].map((id) => at(id).level), ['consolidada', 'consolidada', 'consolidada'])
  s.finals.lucena.reopen = 7
  assert.deepEqual([at('finais-torres').level, at('finais-peoes').level], ['reforco', 'consolidada'])
  assert.equal(at('finais-torres').next.href, '#/finais/tema/lucena')
  // a base nunca foi praticada: o próximo passo é ela
  for (const t of familyThemes('finais-peoes', 1500)) delete s.finals[t.id]
  assert.match(at('finais-torres').next.label, /Finais de peões/)
})

const game = (date: number, tc: GameRecord['tc'], n: number, errs: number, wp = 50): GameRecord => ({ v: 1, key: `${tc}${date}`, site: 'lichess', user: 'x', url: '', date, color: 'w', tc, result: 'win', myRating: 1500, oppRating: 1500, family: '', initial: 600, moves: [], my: Array.from({ length: n }, (_, i) => ({ ply: i, uci: 'a1a2', san: 'Ra2', loss: i < errs ? 20 : 0, wp, phase: 'meio-jogo', st: 0, mat: 0 }) as MyMove) })
test('efeito nas partidas: ritmos separados, denominador e amostra mínima', () => {
  const since = 1000 * DAY, now = 1040 * DAY
  const l = [
    ...Array.from({ length: 10 }, (_, i) => game(since - (i + 1) * DAY, 'rapid', 40, 6)), ...Array.from({ length: 10 }, (_, i) => game(since + (i + 1) * DAY, 'rapid', 40, 2)),
    game(since - DAY, 'blitz', 40, 1), game(since + DAY, 'blitz', 40, 1),
    // fora da janela e com a partida decidida: não contam
    game(since - 400 * DAY, 'rapid', 40, 40), game(since + 2.5 * DAY, 'rapid', 40, 40, 99),
  ]
  const r = Object.fromEntries(effect(l, since, 10, now).map((x) => [x.tc, x]))
  assert.deepEqual([r.rapid.before.rate, r.rapid.after.rate, r.rapid.before.n, r.rapid.after.n, r.rapid.status], [15, 5, 400, 400, 'caiu'])
  assert.equal(r.blitz.status, 'poucas')
})

test('backup: mostra o que muda, não soma e pode ser repetido', () => {
  const now = sanitizeState({ version: 1, xp: 900, puzzle: { rating: 1500, attempts: 50, solved: 30 } })
  now.finals.lucena = { ...blank(), best: 8, passed: 5 }
  const file = readBackup(writeBackup(sanitizeState({ version: 1, xp: 100, activity: { '2026-05-02': 5, '2026-05-01': 4 } })))
  const c = compareBackup(now, file.state, 12, 12)
  assert.ok(c.less)
  assert.equal(c.last, '2026-05-02')
  assert.deepEqual(c.rows.find((x) => x.label === 'XP'), { label: 'XP', now: 900, file: 100 })
  const once = restore(now, file.state)
  assert.deepEqual(restore(once, file.state), once)
  assert.ok(!compareBackup(once, file.state, 12, 12).less)
})
test('plano do dia: soma dentro do tempo e nenhum destino repetido, em qualquer nível', () => {
  for (const level of [900, 1100, 1500, 1700, 2100]) for (const min of [15, 20, 40]) for (let d = 0; d < 12; d++) {
    const s = sanitizeState({ finalsCourse: { level, steps: {} } })
    const l = buildPlan(s, [], min, (30000 + d) * DAY)
    assert.ok(l.reduce((a, t) => a + t.min, 0) <= min && l.length, `${level} ${min}`)
    assert.equal(new Set(l.map((t) => t.href)).size, l.length)
  }
})

test('S4: dois cavalos não forçam mate, bispo da cor errada empata e há promoção menor aceita', () => {
  const drills = JSON.parse(readFileSync(new URL('../src/data/finais.json', import.meta.url), 'utf8')) as Record<string, { f: string; r: string; ok: string[] }[]>
  const all = Object.values(drills).flat()
  const only = (f: string, w: string) => { const b = f.split(' ')[0]; const up = b.replace(/[^A-Z]/g, '').replace('K', ''), lo = b.replace(/[^a-z]/g, '').replace('k', ''); return [up, lo.toUpperCase()].sort().join('') === w }
  const nn = drills['material-minimo'].filter((x) => only(x.f, 'NN'))
  assert.ok(nn.length && nn.every((x) => x.r === 'e'), 'dois cavalos contra rei sozinho é empate')
  const rb = drills['bispo-errado']
  assert.ok(rb.some((x) => x.r === 'e') && rb.some((x) => x.r !== 'e'), 'o tema mostra a exceção e a regra')
  assert.ok(all.some((x) => x.ok.some((m) => /[nrb]$/.test(m) && m.length === 5)), 'promoção menor que mantém o resultado é aceita')
})
test('W9: a prova de entrada não gasta a cota de puzzles novos', () => {
  const src = readFileSync(new URL('../src/pages/cycles/Cycles.tsx', import.meta.url), 'utf8') + readFileSync(new URL('../src/pages/cycles/Solve.tsx', import.meta.url), 'utf8')
  assert.ok(!/\bspend\(/.test(src))
})
