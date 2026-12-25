import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { MOTIFS } from '../src/data/motivos'
import { THEMES } from '../src/data/openings'
import { SAFE_SECS, forecast, gaveUp, paceOf, parts, solved, TARGETS, addDays, answer, buildSet, byTheme, cur, daysUsed, dayOf, diff, drawTest, extend, freeze, itemsOf, isTrapTurn, nextCycle, nextId, phase, reserved, restUntil, sizeFor, start, stats, stubborn, tooFast, type Campaign, type Item, type Trap } from '../src/lib/ciclos'
import { sanitizeState } from '../src/lib/sanitize'
import { buildPlan } from '../src/lib/plan'
import type { BankPuzzle } from '../src/lib/bank'

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const raw = read('../src/data/banco.json') as { temas: string[]; p: [string, string, string, number, number[]][] }
const bank: BankPuzzle[] = raw.p.map(([id, fen, moves, rating, t]) => ({ id: 'lb:' + id, fen, moves: moves.split(' '), rating, themes: t.map((i) => raw.temas[i]) }))
const traps = read('../src/data/armadilhas.json') as Trap[]
const all = itemsOf(bank, traps)
const map = new Map(all.map((x) => [x.id, x]))
const D0 = '2026-12-01'
const at = (d: string) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), 12).getTime()
const ids = Array.from({ length: 100 }, (_, i) => 'x' + i)
const make = (mode: Campaign['mode'] = 'fiel', order = ids) => start({ mode, minutes: 150, days: 5, level: 1200, order }, at(D0))
/** Resolve o que falta, n por dia. */
const run = (c: Campaign, day: string, per = 1000, miss: string[] = []) => {
  let d = day
  while (!cur(c).end && nextId(c)) {
    for (let i = 0; i < per && !cur(c).end && nextId(c); i++) { const id = nextId(c)!; c = answer(c, id, miss.includes(id) ? [0, 0, 2, 9] : [1, 2, 2, 5], 5, d) }
    d = addDays(d, 1)
  }
  return c
}

test('100 posições, uma errada: o ciclo 2 tem as mesmas 100, na mesma ordem', () => {
  let c = freeze(run(make(), D0, 10, ['x7']), addDays(D0, 9))
  assert.deepEqual(c.order, ids)
  c = nextCycle(c, restUntil(c))
  assert.equal(c.cycles.length, 2)
  assert.equal(nextId(c), 'x0')
  const seen: string[] = []
  while (nextId(c)) { seen.push(nextId(c)!); c = answer(c, nextId(c)!, [1, 2, 2, 3], 3, '2026-12-20') }
  assert.deepEqual(seen, ids)
})
test('prazos: metade, arredondada para cima', () => {
  assert.deepEqual([...TARGETS], [28, 14, 7, 4, 2, 1, 1])
  for (let i = 1; i < TARGETS.length; i++) assert.equal(TARGETS[i], Math.max(1, Math.ceil(TARGETS[i - 1] / 2)))
})
test('descanso: um dia inteiro no modo fiel; no flexível, até o dia seguinte', () => {
  const c = freeze(run(make('fiel'), D0), D0)
  assert.deepEqual(phase(c, D0), { k: 'descanso', until: addDays(D0, 2), n: 2 })
  assert.equal(phase(c, addDays(D0, 1)).k, 'descanso')
  assert.equal(nextCycle(c, addDays(D0, 1)), c)
  assert.equal(phase(c, addDays(D0, 2)).k, 'pronto')
  assert.equal(phase(freeze(run(make('livre'), D0), D0), addDays(D0, 1)).k, 'pronto')
})
test('termina quando cabe em um dia, ou no sétimo ciclo; o primeiro nunca encerra', () => {
  let c = freeze(run(make(), D0), D0)
  assert.equal(c.ended, undefined)
  // ciclos 2 e 3 em vários dias, 4 em um dia
  for (const per of [20, 40, 1000]) { c = nextCycle(c, restUntil(c)); c = run(c, cur(c).start, per) }
  assert.equal(c.cycles.length, 4)
  assert.equal(daysUsed(cur(c)), 1)
  assert.equal(c.ended, cur(c).end)
  let k = freeze(run(make(), D0, 10), addDays(D0, 9))
  while (!k.ended) { k = nextCycle(k, restUntil(k)); k = run(k, cur(k).start, 40) }
  assert.equal(k.cycles.length, 7)
})
test('responder duas vezes não muda o placar, e o conjunto fechado não aceita novas', () => {
  let c = answer(make(), 'x0', [0, 0, 2, 9], 9, D0)
  const again = answer(c, 'x0', [1, 2, 2, 1], 1, D0)
  assert.equal(again, c)
  c = freeze(run(c, D0), D0)
  assert.equal(extend(c, ['novo']), c)
  assert.equal(answer(c, 'x1', [1, 1, 1, 1], 1, D0), c)
})
test('fechar antes fica só com o que foi resolvido', () => {
  let c = make()
  for (let i = 0; i < 40; i++) c = answer(c, nextId(c)!, [1, 1, 1, 5], 5, D0)
  c = freeze(c, addDays(D0, 28))
  assert.equal(c.order.length, 40)
  assert.equal(cur(c).end, addDays(D0, 28))
})
test('meta do dia, atraso sem castigo e provas depois do fim', () => {
  let c = make()
  let p = phase(c, D0)
  assert.ok(p.k === 'ativo' && p.today === 5 && p.used === 1 && p.target === 28)
  for (let i = 0; i < 3; i++) c = answer(c, nextId(c)!, [1, 1, 1, 5], 5, D0)
  p = phase(c, D0)
  assert.ok(p.k === 'ativo' && p.doneToday === 3 && p.today === 5)
  p = phase(c, addDays(D0, 60))
  assert.ok(p.k === 'ativo' && p.done === 3 && p.used === 61)
  c = freeze(run(c, D0), D0)
  c = nextCycle(c, restUntil(c))
  c = run(c, cur(c).start)
  const e = c.ended!
  const k = (n: number, x = c) => { const q = phase(x, addDays(e, n)); return q.k === 'fim' ? [q.test, q.redo] : q.k }
  assert.deepEqual([k(0), k(1)], [[null, false], ['final', false]])
  const t = { day: e, ok: 1, n: 1, level: 1, secs: 1, traps: [0, 0] as [number, number], weak: [] }
  const f = { ...c, tests: [{ ...t, kind: 'final' as const }] }
  assert.deepEqual([k(6, f), k(7, f)], [[null, false], ['lembrar', false]])
  const g = { ...f, tests: [...f.tests, { ...t, kind: 'lembrar' as const }] }
  assert.deepEqual([k(20, g), k(30, g), k(42, { ...g, tests: [...g.tests, g.tests[1]] })], [[null, false], ['lembrar', false], ['novo', true]])
  // um mês depois, posições novas são medidas à parte da memória
  const h = { ...g, tests: [...g.tests, g.tests[1], { ...t, kind: 'novo' as const }] }
  assert.deepEqual([k(31, h), k(42, h)], [[null, false], [null, true]])
  // manutenção: refaz e volta a encerrar
  const r = nextCycle(c, addDays(e, 42))
  assert.equal(phase(r, addDays(e, 42)).k, 'ativo')
  assert.equal(run(r, addDays(e, 42), 60).ended, addDays(e, 43))
})
test('conjunto: sem repetir, sem posição de prova, armadilhas e defesa na medida', () => {
  // sorteio com semente: o teste mede a regra, não a sorte do dia
  let seed = 7
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (const [level, size] of [[900, 60], [1200, 150], [1600, 250], [2000, 400], [2300, 800]] as const) {
    const l = buildSet(all, level, size, {}, [], rnd)
    assert.equal(l.length, size, String(level))
    assert.equal(new Set(l).size, size)
    assert.ok(l.every((x) => !reserved(x)))
    const it = l.map((x) => map.get(x)!)
    const nt = it.filter((x) => x.trap).length
    assert.ok(nt >= Math.min(size * 0.14, 90), `${level} armadilhas ${nt}`)
    const def = it.filter((x) => x.themes.some((t) => ['defesa', 'igualar'].includes(t))).length / size
    assert.ok(def >= 0.12, `${level} defesa ${def}`)
    const w = it.filter((x) => x.fen.includes(' w ')).length / size
    assert.ok(w > 0.33 && w < 0.67, `${level} brancas ${w}`)
    // fáceis primeiro
    const r = it.filter((x) => !x.trap).map((x) => x.rating)
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
    assert.ok(avg(r.slice(0, r.length / 5)) < avg(r.slice(-r.length / 3)), String(level))
  }
  const a = buildSet(all, 1200, 100)
  assert.ok(buildSet(all, 1200, 50, {}, a).every((x) => !a.includes(x)))
})
test('prova: só reservadas, sem repetir, com armadilha em lugar fixo', () => {
  const used = new Set<string>()
  for (let i = 0; i < 24; i++) {
    const x: Item = drawTest(all, i, 1500, {}, used)
    assert.ok(reserved(x.id) && !used.has(x.id))
    assert.equal(!!x.trap, isTrapTurn(i))
    used.add(x.id)
  }
})
test('armadilhas: o golpe é legal, perde, e há resposta aceitável', () => {
  assert.ok(traps.length >= 120, String(traps.length))
  assert.equal(new Set(all.map((x) => x.id)).size, all.length)
  for (const t of traps) {
    assert.ok(t.ok.length && !t.ok.includes(t.t), t.f)
    for (const l of [[t.t, ...t.l], t.b, ...t.ok.map((u) => [u])]) {
      const c = new Chess(t.f)
      for (const u of l) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    }
  }
})
test('tamanho cabe no tempo e no plano', () => {
  assert.equal(sizeFor(150, 120, 1500), 255)
  assert.equal(sizeFor(600, 20, 1100), 180)
  assert.equal(sizeFor(600, 20, 1100, 50), 50)
  assert.equal(sizeFor(10, 300, 1100), 30)
})
test('números: precisão, linha, teimosas e aviso de pressa', () => {
  let c = freeze(run(make(), D0, 1000, ['x1', 'x2']), D0)
  c = nextCycle(c, restUntil(c))
  c = run(c, cur(c).start, 60, ['x1', ...ids.slice(10, 20)])
  const s = stats(c)
  assert.deepEqual([s[0].first, s[0].median, s[0].active, s[1].first, s[1].days], [98, 5, 500, 89, 2])
  assert.deepEqual(stubborn(c), ['x1'])
  assert.equal(tooFast(c), true)
  assert.deepEqual(byTheme(c, map), [])
})
test('estado: volta inteiro do armazenamento e resiste a lixo', () => {
  const c = freeze(run(make(), D0, 10), addDays(D0, 9))
  const s = sanitizeState(JSON.parse(JSON.stringify({ ciclos: { cur: c, past: [] } })))
  assert.deepEqual(JSON.parse(JSON.stringify(s.ciclos.cur)), JSON.parse(JSON.stringify(c)))
  assert.equal(sanitizeState({ ciclos: { cur: { order: 3 }, past: 'x' } }).ciclos.cur, undefined)
  assert.deepEqual(sanitizeState({}).ciclos.past, [])
})
test('plano do dia: ciclo em curso entra; no descanso fiel, nada de xadrez', () => {
  const plan = (c: Campaign, d: string) => buildPlan({ ...sanitizeState({}), ciclos: { cur: c, past: [] } }, [], 40, at(d))
  const a = plan(make(), D0)
  assert.equal(a[0].id, 'cic')
  assert.ok(!a.some((t) => t.id === 'tat'))
  const r = freeze(run(make('fiel'), D0), D0)
  assert.deepEqual(plan(r, addDays(D0, 1)).map((t) => t.id), ['desc'])
  assert.ok(plan(freeze(run(make('livre'), D0), D0), D0).length > 2)
})
test('datas locais e temas das ideias existem', () => {
  assert.equal(diff('2026-12-31', '2027-01-02'), 2)
  assert.equal(dayOf(at('2026-03-01')), '2026-03-01')
  for (const m of MOTIFS.flatMap((g) => g.list)) assert.ok(m.href || (THEMES[m.t!] && raw.temas.includes(m.t!)), m.name)
})
test('desistências: 30 trabalhadas, 2 resolvidas; o tempo só olha para o que foi respondido', () => {
  const set = (hit: number, n = 30) => { let c = make('fiel', ids.slice(0, n)); for (let i = 0; i < n; i++) c = answer(c, ids[i], i < hit ? [1, 2, 2, 20] : [0, 0, 2, 0, 1], 20, D0); return c }
  const s = stats(set(2))[0]
  assert.deepEqual([s.done, s.tried, s.solved, s.median, s.slow], [30, 2, 2, 20, 20])
  assert.deepEqual([stats(set(0))[0].tried, stats(set(0))[0].median], [0, 0])
  assert.deepEqual([stats(set(24, 24))[0].tried, stats(set(24, 24))[0].solved], [24, 24])
  // registro antigo, sem a marca; erro de verdade; e o registro inteiro sobrevive ao armazenamento
  assert.equal(gaveUp([0, 0, 1, 0]), true)
  assert.equal(gaveUp([0, 0, 1, 9]), false)
  assert.equal(solved([1, 2, 2, 5, 1]), false)
  const back = sanitizeState(JSON.parse(JSON.stringify({ ciclos: { cur: set(2), past: [] } }))).ciclos.cur!
  assert.deepEqual(stats(back), stats(set(2)))
  // previsão: dois dias e trinta posições, mas quase tudo sem resposta
  let f = make('livre'); for (let i = 0; i < 30; i++) f = answer(f, ids[i], [0, 0, 2, 0, 1], 1, i < 15 ? D0 : addDays(D0, 1))
  assert.equal(forecast(f, addDays(D0, 1)), null)
})
test('ritmo da prova: pouca resposta conta com folga e não aumenta o conjunto', () => {
  assert.deepEqual(paceOf({ secs: 0, n: 24, tried: 0 }), { secs: SAFE_SECS, sure: false })
  assert.deepEqual(paceOf({ secs: 3, n: 24, tried: 2 }), { secs: SAFE_SECS, sure: false })
  assert.deepEqual(paceOf({ secs: 35, n: 24, tried: 24 }), { secs: 35, sure: true })
  assert.deepEqual(paceOf({ secs: 35, n: 24 }), { secs: 35, sure: true })
  assert.ok(sizeFor(60, paceOf({ secs: 0, n: 24, tried: 0 }).secs + 12, 2000) < sizeFor(60, 12, 2000))
})
test('três de quatro lances não é o mesmo que duas de três posições', () => {
  let c = make('livre', ids.slice(0, 3))
  c = answer(answer(answer(c, 'x0', [1, 2, 2, 9], 9, D0), 'x1', [1, 1, 1, 9], 9, D0), 'x2', [0, 0, 1, 9], 9, D0)
  const s = stats(c)[0]
  assert.deepEqual([s.pts, s.max, s.full, s.solved, s.done], [3, 4, 75, 2, 3])
  const p = parts(c, new Map()).find((x) => x.id === 'precisao')!
  assert.deepEqual([p.ok, p.n, p.name], [2, 3, 'Posições resolvidas por inteiro'])
  assert.equal(parts(c, new Map()).find((x) => x.id === 'defesa')!.from, 'nenhuma questão desse tipo até aqui')
})
