import assert from 'node:assert/strict'
import test from 'node:test'
import banco from '../src/data/banco.json'
import { whereAmI } from '../src/lib/nav'
import { sanitizeState } from '../src/lib/sanitize'
import { getState } from '../src/lib/store'
import { comecar, ETAPAS, etapaAtual, etapaDoNivel, INTERESSES, NIVEIS, PROVA, sortear, vencer } from '../src/lib/trilha'
import { THEMES as FINAIS } from '../src/data/finais-temas'

// o estado grava no navegador; aqui basta uma janela que não faz nada
Object.assign(globalThis, { window: globalThis })
const DEFAULT = sanitizeState({})
const { p: bank, temas } = banco as unknown as { p: [string, string, string, number, number[]][]; temas: string[] }
test('trilha: cada etapa tem treinos, e todo endereço existe no site', () => {
  assert.equal(ETAPAS.length, 5)
  for (const h of [...ETAPAS.flatMap((e) => e.itens), ...INTERESSES].map((i) => i.href)) {
    assert.ok(whereAmI(h.slice(2).split('/')).section, h)
    const f = /^#\/finais\/tema\/(.+)$/.exec(h)
    if (f) assert.ok(FINAIS.some((t) => t.id === f[1]), h)
  }
})
test('trilha: o nível sugere a etapa, e a prova vencida não volta atrás', () => {
  assert.deepEqual([0, 900, 1100, 1500, 1900].map(etapaDoNivel), [2, 2, 3, 4, 5])
  comecar(0)
  assert.equal(etapaAtual(getState()), 1)
  assert.equal(getState().puzzle.rating, NIVEIS[0].puzzle)
  vencer(3)
  assert.equal(etapaAtual(getState()), 4)
  vencer(1)
  assert.equal(etapaAtual(getState()), 4)
})
test('trilha: toda prova tem posições de sobra na faixa dela', () => {
  assert.ok(bank.length > 2000)
  const l = bank.map((x) => ({ id: x[0], rating: x[3], themes: x[4].map((i) => temas[i]) }))
  for (const e of ETAPAS) if (e.prova) assert.equal(sortear(l as never, e, {}).length, PROVA, e.nome)
})
test('trilha: backup quebrado volta ao padrão', () => {
  assert.deepEqual(sanitizeState({ ...structuredClone(DEFAULT), trilha: { etapa: 99, provas: { 1: 3, 2: '2027-01-01' }, primeiro: 'x' } }).trilha, { etapa: 5, provas: { 2: '2027-01-01' }, primeiro: false })
  assert.deepEqual(sanitizeState({}).trilha, { etapa: 0, provas: {}, primeiro: false })
})
