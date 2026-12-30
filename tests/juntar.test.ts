import './navegador'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { igual, juntar } from '../src/lib/juntar'
import { impressao, paraNuvem } from '../src/lib/nuvem'
import { sanitizeState } from '../src/lib/sanitize'
import type { State } from '../src/lib/store'

const base = (): any => paraNuvem(sanitizeState({ version: 1, xp: 100, puzzle: { rating: 1500, attempts: 10, solved: 7, byTheme: { garfo: { ok: 2, total: 3 } }, seen: { a: 1000 }, best: { rush: 5 } }, activity: { '2026-12-01': 30 }, name: 'Ana', srs: { p1: { ease: 2.5, interval: 1, due: 5, reps: 1, lapses: 0, last: 1000 } }, studies: [{ id: 'e1', title: 'Um', pgn: '1. e4', updated: 1 }, { id: 'e2', title: 'Dois', pgn: '1. d4', updated: 1 }] })) // oxlint-disable-line
const com = (f: (s: any) => void) => { const s = structuredClone(base()); f(s); return s } // oxlint-disable-line
const j = (a: any, b: any) => juntar(base(), a, b) as any // oxlint-disable-line

test('treinou nos dois aparelhos: soma o que cada um fez, sem contar a base duas vezes', () => {
  const r = j(com((s) => { s.xp = 130; s.puzzle.attempts = 13; s.puzzle.rating = 1530; s.puzzle.byTheme.garfo = { ok: 4, total: 6 }; s.activity['2026-12-01'] = 60 }), com((s) => { s.xp = 150; s.puzzle.attempts = 15; s.puzzle.rating = 1490; s.puzzle.byTheme.garfo.total = 5; s.puzzle.byTheme.mate = { ok: 1, total: 1 }; s.puzzle.best.rush = 9 }))
  assert.equal(r.xp, 180)
  assert.equal(r.puzzle.attempts, 18)
  assert.equal(r.puzzle.rating, 1520)
  assert.deepEqual(r.puzzle.byTheme, { garfo: { ok: 4, total: 8 }, mate: { ok: 1, total: 1 } })
  assert.equal(r.activity['2026-12-01'], 60)
  assert.equal(r.puzzle.best.rush, 9)
})
test('juntar é estável: repetir não muda nada, e a ordem dos aparelhos não perde contas', () => {
  const a = com((s) => { s.xp = 130; s.puzzle.seen.b = -2000 }), b = com((s) => { s.xp = 110; s.puzzle.seen.a = -3000 })
  const r = j(a, b)
  assert.ok(igual(juntar(r, r, r), r))
  assert.ok(igual(j(b, a), r))
  assert.deepEqual(r.puzzle.seen, { a: -3000, b: -2000 })
  assert.ok(igual(paraNuvem(sanitizeState({ ...r, version: 1 })), r), 'o resultado passa inteiro pela conferência')
})
test('revisão espaçada: fica a última revisão, inteira', () => {
  const novo = { ease: 2.5, interval: 9, due: 99, reps: 2, lapses: 0, last: 5000, s: 9, d: 5 }
  assert.deepEqual(j(com((s) => { s.srs.p1.last = 3000; s.srs.p1.lapses = 4 }), com((s) => { s.srs.p1 = novo })).srs.p1, novo)
})
test('estudo apagado num aparelho some; editado no outro, fica', () => {
  const apagou = com((s) => { s.studies = [s.studies[1]] })
  assert.deepEqual(j(apagou, com((s) => { s.xp = 101 })).studies.map((x: { id: string }) => x.id), ['e2'])
  const r = j(apagou, com((s) => { s.studies[0] = { ...s.studies[0], title: 'Um novo', updated: 9 } })).studies
  assert.deepEqual(r.map((x: { title: string }) => x.title).sort(), ['Dois', 'Um novo'])
})
test('sem base em comum, contagens não viram o dobro do rating e nada se perde', () => {
  const r = juntar({}, com((s) => { s.puzzle.rating = 1700 }), com((s) => { s.puzzle.rating = 1600; s.name = '' }), '', true) as any // oxlint-disable-line
  assert.equal(r.puzzle.rating, 1700)
  assert.equal(r.name, 'Ana')
  assert.equal(r.studies.length, 2)
})
test('conjunto de táticas: vale inteiro o que andou mais, e o mais novo ganha do antigo', () => {
  const c = (id: number, n: number) => ({ id, mode: 'livre', minutes: 30, days: 5, level: 1500, order: ['a', 'b', 'c'], frozen: true, cycles: [{ start: '2026-12-01', log: Object.fromEntries(['a', 'b', 'c'].slice(0, n).map((k) => [k, [1, 1, 1, 9]])), days: {} }], why: {}, tests: [] })
  assert.equal(Object.keys(j(com((s) => { s.ciclos.cur = c(1, 1) }), com((s) => { s.ciclos.cur = c(1, 3) })).ciclos.cur.cycles[0].log).length, 3)
  assert.equal(j(com((s) => { s.ciclos.cur = c(2, 1) }), com((s) => { s.ciclos.cur = c(1, 3) })).ciclos.cur.id, 2)
})
test('login do Lichess, proxy e simulação de plano nunca sobem', () => {
  const s = sanitizeState({ version: 1, xp: 1, settings: { lichessToken: 'segredo', proxy: 'https://x.y', plan: 'gratis', sound: false } }) as State
  const t = JSON.stringify(paraNuvem(s))
  assert.ok(!/segredo|x\.y|gratis/.test(t))
  assert.match(t, /"sound":false/)
  assert.notEqual(impressao({ a: 1 }), impressao({ a: 2 }))
})
