/** Semana com prova e patentes. */
import test from 'node:test'
import assert from 'node:assert/strict'
import './navegador'
import { loadBank } from '../src/lib/bank'
import { addDays, reserved } from '../src/lib/ciclos'
import { juntar } from '../src/lib/juntar'
import { patenteDe, PATENTES, pisoDoXp } from '../src/lib/patentes'
import { buildPlan } from '../src/lib/plan'
import { sanitizeState } from '../src/lib/sanitize'
import { comecar, comProva, passou, responder, semanaDe, situacao, sortear, temaDe } from '../src/lib/semana'
import { getState, setState, today, type State } from '../src/lib/store'

const D = (n: number) => addDays(today(), n)
const flags = (...n: number[]) => Object.fromEntries(n.map((x) => [D(x), 'm']))
const zera = (p: Partial<State>) => setState((s) => Object.assign(s, sanitizeState({}), p))

test('começa com um tema e o mantém; o plano treina esse tema', () => {
  const s = sanitizeState({})
  const w = semanaDe(s, [], D(0))
  assert.ok(temaDe(w.tema) && w.ini === D(0))
  assert.equal(semanaDe({ ...s, semana: w }, [], D(9)), w, 'faltar não troca nem zera a semana')
  assert.ok(buildPlan({ ...s, semana: w }, [], 20).some((t) => t.href === '#/taticas/tema/' + w.tema))
})
test('a prova abre na missão seguinte à quarta bandeira, com folgas no meio', () => {
  const semana = { ini: D(-20), tema: 'garfo', provas: [] }
  const at = (b: Record<string, string>) => situacao({ semana, selos: {}, bandeiras: b }, D(0))
  assert.equal(at(flags(-20, -15, -3)).aberta, false)
  assert.equal(at(flags(-20, -15, -3, 0)).aberta, false, 'a bandeira de hoje vale para amanhã')
  assert.equal(at(flags(-20, -15, -3, -1)).aberta, true)
  assert.equal(at(flags(-30, -25, -3, -1)).aberta, false, 'bandeira de antes da semana não conta')
})
test('a prova vem primeiro e o resto cabe no tempo; descanso continua descanso', () => {
  const p = comProva(buildPlan(sanitizeState({}), [], 15), 'garfo', 15)
  assert.equal(p[0].id, 'prova')
  assert.ok(p.reduce((a, t) => a + t.min, 0) <= 15)
  assert.equal(comProva([{ id: 'desc', min: 5, title: '', why: '', href: '#/x', icon: 'check' }], 'garfo', 15)[0].id, 'desc')
})
test('dez posições sem repetir: seis do tema, nenhuma vista nem reservada', async () => {
  const bank = await loadBank()
  const vista = bank.filter((p) => p.themes.includes('garfo')).slice(0, 40).map((p) => p.id)
  zera({ semana: { ini: D(-5), tema: 'garfo', provas: [] } })
  setState((s) => { for (const id of vista) s.puzzle.seen[id] = 1 })
  for (let k = 0; k < 20; k++) {
    const ids = sortear(bank, 'garfo')
    assert.equal(new Set(ids).size, 10)
    assert.equal(ids.filter((i) => bank.find((p) => p.id === i)!.themes.includes('garfo')).length, 6)
    assert.ok(!ids.some((i) => reserved(i) || vista.includes(i)))
  }
})
const fazer = async (certas: number) => {
  const bank = await loadBank()
  comecar(bank)
  const { ids } = getState().semana.provas.at(-1)!
  ids.forEach((id, i) => responder(id, i < certas))
  return ids
}
test('reprovou: a resposta não se refaz, treina mais duas missões e vêm outras posições', async () => {
  zera({ semana: { ini: D(-9), tema: 'garfo', provas: [] }, bandeiras: flags(-9, -8, -7, -6) })
  const ids = await fazer(6)
  responder(ids[9], true)
  assert.equal(passou(getState().semana.provas[0]), false)
  assert.deepEqual(getState().selos, {})
  comecar(await loadBank())
  assert.equal(getState().semana.provas.length, 1, 'não dá para tentar de novo no mesmo dia')
  const s = getState()
  assert.equal(situacao({ ...s, bandeiras: { ...s.bandeiras, ...flags(0, 1) } }, D(2)).aberta, false, 'a bandeira do dia da prova não conta')
  assert.equal(situacao({ ...s, bandeiras: { ...s.bandeiras, ...flags(0, 1, 3) } }, D(4)).aberta, true)
  assert.ok(!sortear(await loadBank(), 'garfo').some((i) => ids.includes(i)))
})
test('passou com sete: um selo, e o tema muda na próxima missão', async () => {
  zera({ semana: { ini: D(-9), tema: 'garfo', provas: [] }, bandeiras: flags(-9, -8, -7, -6) })
  await fazer(7)
  const s = getState()
  assert.deepEqual(s.selos, { [D(-9)]: 'garfo' })
  assert.equal(semanaDe(s, [], D(0)), s.semana)
  const nova = semanaDe(s, [], D(1))
  assert.notEqual(nova.tema, 'garfo')
  assert.equal(nova.ini, D(1))
})
test('prova interrompida continua de onde parou, até em outro dia', async () => {
  zera({ semana: { ini: D(-9), tema: 'garfo', provas: [] }, bandeiras: flags(-9, -8, -7, -6) })
  comecar(await loadBank())
  const { ids } = getState().semana.provas[0]
  responder(ids[0], false)
  responder(ids[0], true)
  assert.deepEqual(getState().semana.provas[0].r, [0])
  comecar(await loadBank())
  assert.deepEqual(getState().semana.provas.map((p) => p.ids), [ids])
  assert.deepEqual(sanitizeState(JSON.parse(JSON.stringify(getState()))).semana, getState().semana, 'recarregar mantém as respostas')
  assert.equal(situacao(getState(), D(3)).aberta, true)
})
test('patente pede bandeiras e provas; nunca desce', () => {
  const S = (b: number, p: number, piso = 0) => ({ bandeiras: Object.fromEntries(Array.from({ length: b }, (_, i) => ['b' + i, 'x'])), selos: Object.fromEntries(Array.from({ length: p }, (_, i) => ['p' + i, 'x'])), patente: { piso, vista: 0 } })
  assert.equal(patenteDe(S(0, 0)).nome, 'Peão')
  assert.equal(patenteDe(S(50, 0)).nome, 'Peão')
  assert.equal(patenteDe(S(10, 1)).nome, 'Cavalo')
  assert.equal(patenteDe(S(500, 50)).nome, 'Rei')
  assert.equal(patenteDe(S(500, 50)).progress, 1)
  assert.equal(patenteDe(S(0, 0, 3)).nome, 'Torre')
  for (const x of PATENTES) assert.ok(x.p <= x.b / 5, 'uma prova a cada cinco missões alcança ' + x.nome)
})
test('XP antigo vira patente equivalente uma vez só', () => {
  assert.deepEqual([0, 499, 500, 1200, 2500, 5000, 9000, 99999].map(pisoDoXp), [0, 0, 1, 2, 3, 4, 5, 5])
  assert.deepEqual(sanitizeState({ xp: 2600 }).patente, { piso: 3, vista: 3 })
  assert.deepEqual(sanitizeState({ xp: 2600, patente: { piso: 0, vista: 0 } }).patente, { piso: 0, vista: 0 })
})
test('dois aparelhos: selos se juntam, a prova que andou mais vale, a maior patente fica', () => {
  const p = (r: number[]) => ({ ini: '2026-12-01', tema: 'garfo', provas: [{ day: '2026-12-10', ids: ['a', 'b'], r }] })
  const r = juntar({ selos: {}, patente: { piso: 0, vista: 0 } }, { semana: p([1]), selos: { a: 'garfo' }, patente: { piso: 1, vista: 1 } }, { semana: p([1, 0]), selos: { b: 'espeto' }, patente: { piso: 2, vista: 0 } }) as State
  assert.deepEqual(r.semana, p([1, 0]))
  assert.deepEqual(r.selos, { a: 'garfo', b: 'espeto' })
  assert.deepEqual(r.patente, { piso: 2, vista: 1 })
})
