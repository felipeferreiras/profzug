/** Missão do dia: três passos, treino de verdade e uma bandeira por dia. */
import test from 'node:test'
import assert from 'node:assert/strict'
import './navegador'
import { andamento, cumprida, feito, montar, nomear, passoDe, PREMIO, semMissao, somar, treinou } from '../src/lib/missao'
import { juntar } from '../src/lib/juntar'
import { buildPlan, type Task } from '../src/lib/plan'
import { sanitizeState } from '../src/lib/sanitize'
import { getState, setState, today } from '../src/lib/store'

const T = (id: string, href: string, min = 5, n?: number): Task => ({ id, href, min, n, title: 'T ' + id, why: 'porque ' + id, icon: 'alvo' })
const L = [T('rev', '#/taticas/revisao', 5, 4), T('pad:solta', '#/taticas/penduradas'), T('fin', '#/finais/tema/lucena'), T('real', '#/laboratorio/real')]
const nova = () => montar(semMissao(), L, '2026-12-31')

test('até três passos; o resto vira extra; o nome vem da dificuldade das partidas', () => {
  const m = nova()
  assert.deepEqual(m.passos.map((p) => p.id), ['rev', 'pad:solta', 'fin'])
  assert.deepEqual(m.extras.map((p) => p.id), ['real'])
  assert.equal(m.nome, 'Parar de deixar peça sem defesa')
  assert.equal(nomear([T('pad:chance', '#/x')]).nome, 'Punir o erro do adversário')
  assert.equal(montar(m, L, '2026-12-31'), m, 'sem mudança, é o mesmo objeto')
})
test('dia de descanso não tem missão nem bandeira', () => {
  const m = montar(semMissao(), [T('desc', '#/taticas/ciclos')], '2026-12-31')
  assert.equal(m.passos.length, 0)
  assert.equal(cumprida(m), false)
})
test('abrir não basta: exercícios ou tempo ativo fecham o passo', () => {
  let m = { ...nova(), cur: 'rev' }
  assert.equal(andamento(m.passos[0]), 0)
  m = somar(m, '#/taticas/revisao', 3, 0)
  assert.equal(feito(m.passos[0]), false)
  m = somar(m, '#/taticas/revisao', 1, 0)
  assert.equal(feito(m.passos[0]), true)
  m = somar(m, '#/finais/tema/lucena/prova', 0, 179)
  assert.equal(feito(m.passos[2]), false)
  assert.equal(feito(somar(m, '#/finais/tema/lucena', 0, 1).passos[2]), true)
})
test('o crédito vai para o passo da página; fora dele, para o último aberto na mesma área', () => {
  const m = { ...nova(), cur: 'pad:solta' }
  assert.equal(passoDe(m, '#/taticas/revisao?x=1')!.id, 'rev')
  assert.equal(passoDe(m, '#/taticas/p/abc')!.id, 'pad:solta')
  assert.equal(passoDe(m, '#/analise'), undefined)
  assert.equal(passoDe(m, '#/finais/tema/lucena2'), undefined)
})
test('depois do primeiro exercício a missão não muda; no dia seguinte, sim', () => {
  const m = somar(nova(), '#/taticas/revisao', 1, 0)
  const outro = [T('cic', '#/taticas/ciclos/treino', 10), ...L.slice(1)]
  const same = montar(m, outro, '2026-12-31')
  assert.deepEqual(same.passos, m.passos)
  assert.ok(same.extras.some((p) => p.id === 'cic'))
  assert.equal(montar(nova(), outro, '2026-12-31').passos[0].id, 'cic', 'sem treino feito, segue o plano novo')
  assert.equal(montar(m, L, '2027-01-01').passos[0].feitos, 0)
})
test('plano de verdade: a missão cabe no tempo escolhido', () => {
  for (const min of [15, 20, 40]) for (let d = 0; d < 10; d++) {
    const m = montar(semMissao(), buildPlan(sanitizeState({}), [], min, (30000 + d) * 864e5), 'x')
    assert.ok(m.passos.length >= 1 && m.passos.length <= 3 && m.nome)
    assert.ok(m.passos.reduce((a, p) => a + p.min, 0) <= min)
  }
})
test('missão cumprida dá uma bandeira e o prêmio uma vez só', () => {
  const d = today()
  const w = globalThis as unknown as { window: { location: { hash: string } } }
  w.window.location.hash = '#/taticas/revisao'
  setState((s) => { s.missao = montar(semMissao(), L.slice(0, 1), d); s.bandeiras = {} })
  const xp = getState().xp
  treinou(3)
  assert.deepEqual(getState().bandeiras, {})
  treinou(1)
  treinou(5)
  assert.deepEqual(getState().bandeiras, { [d]: 'T rev' })
  assert.equal(getState().xp, xp + PREMIO)
})
test('dois aparelhos: bandeiras se juntam e vale a missão que andou mais', () => {
  const a = { missao: somar(nova(), '#/taticas/revisao', 2, 0), bandeiras: { '2026-12-29': 'A' } }
  const b = { missao: nova(), bandeiras: { '2026-12-30': 'B' } }
  const r = juntar({ missao: semMissao(), bandeiras: {} }, b, a) as typeof a
  assert.equal(r.missao.passos[0].feitos, 2)
  assert.deepEqual(r.bandeiras, { '2026-12-29': 'A', '2026-12-30': 'B' })
})
test('estado de fora: passo com endereço estranho cai; dado antigo sem missão abre', () => {
  const s = sanitizeState({ version: 1, xp: 5, missions: { day: 'x', list: [] }, missao: { day: '2026-12-31', passos: [{ id: 'a', href: 'javascript:alert(1)' }, { id: 'b', href: '#/finais', icon: 'zzz', alvo: 0 }] }, bandeiras: { a: 1, b: 'ok' } })
  assert.deepEqual(s.missao.passos.map((p) => p.id), ['b'])
  assert.equal(s.missao.passos[0].alvo, 1)
  assert.deepEqual(s.bandeiras, { b: 'ok' })
  assert.equal(s.xp, 5)
})
