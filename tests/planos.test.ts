import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLANS, PLAN_IDS, type Limits } from '../src/config/plans'
import { leftOf, limitsOf, planOf, usedOf } from '../src/lib/usage'
import { recentOnly } from '../src/lib/scan'
import { sanitizeState } from '../src/lib/sanitize'
import type { NGame } from '../src/lib/profile'

test('planos: cada um inclui pelo menos o que o anterior inclui', () => {
  const l = PLAN_IDS.map((p) => PLANS[p].limits)
  for (const k of Object.keys(l[0]) as (keyof Limits)[]) for (let i = 1; i < l.length; i++) assert.ok(+l[i][k] >= +l[i - 1][k], k)
  assert.deepEqual(l.map((x) => x.xray), [15, 100, 300])
  assert.deepEqual(l.map((x) => x.tempo), [false, false, true])
})
test('uso: conta por dia ou por mês e zera na virada', () => {
  const s = sanitizeState({ settings: { plan: 'gratis' }, usage: { puzzles: { p: '2026-12-25', n: 9 }, deep: { p: '2026-12', n: 5 } } })
  assert.equal(planOf(s), 'gratis')
  assert.equal(leftOf(s, 'puzzles', '2026-12-25'), 1)
  assert.equal(leftOf(s, 'puzzles', '2026-12-26'), PLANS.gratis.limits.puzzles)
  assert.equal(leftOf(s, 'deep', '2026-12-31'), 0)
  assert.equal(usedOf(s, 'deep', '2027-01-01'), 0)
  assert.equal(leftOf(s, 'finals', '2026-12-25'), 3)
})
test('em teste, sem simulação, vale o nível mais alto; valor estranho é ignorado', () => {
  assert.equal(limitsOf(sanitizeState({})).xray, 300)
  assert.equal(planOf(sanitizeState({ settings: { plan: 'x' } })), 'pro')
  assert.deepEqual(sanitizeState({ usage: { puzzles: 3 } }).usage.puzzles, undefined)
})
test('raio-x: o limite vale para a soma dos sites e fica com as mais recentes', () => {
  const g = [5, 1, 9, 3].map((date) => ({ date, site: 'lichess', id: 'j' + date }) as NGame)
  assert.deepEqual(recentOnly(g, 2).map((x) => x.date), [5, 9])
})
