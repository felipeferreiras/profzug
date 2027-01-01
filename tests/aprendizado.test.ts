import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addOutcome, learned, outcomeOf, started, tally, totalOf } from '../src/lib/aprendizado'
import { whereAmI, SECTIONS } from '../src/lib/nav'
import { beats } from '../src/lib/useSequence'

import { sanitizeState } from '../src/lib/sanitize'

const DEFAULT = sanitizeState({})

test('desfecho: dica conta como ajuda mesmo depois de errar', () => {
  assert.equal(outcomeOf({ tries: 0, hint: false }), 'primeira')
  assert.equal(outcomeOf({ tries: 0, hint: true }), 'dica')
  assert.equal(outcomeOf({ tries: 2, hint: false }), 'nova')
  assert.equal(outcomeOf({ tries: 2, hint: true }), 'dica')
})
test('aprendizado: soma por área e período, e descarta o que passou de um ano', () => {
  let l = addOutcome({}, 'taticas', 'primeira', '2025-01-01')
  l = addOutcome(l, 'taticas', 'primeira', '2026-06-01')
  assert.deepEqual(Object.keys(l), ['2026-06-01'])
  l = addOutcome(l, 'taticas', 'solucao', '2026-06-10')
  l = addOutcome(l, 'finais', 'dica', '2026-06-10')
  assert.equal(totalOf(learned(l, '2026-06-10', 7)), 2)
  assert.equal(learned(l, '2026-06-10', 30, 'taticas').primeira, 1)
  assert.equal(learned(l, '2026-06-10', 30, 'taticas').solucao, 1)
  assert.deepEqual(tally(['erro', 'erro', 'nova']), { primeira: 0, dica: 0, nova: 2 - 1, solucao: 0, erro: 2 })
})
test('sequência: guarda origem e destino de cada lance e para no ilegal', () => {
  const b = beats('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', ['e2e4', 'e8e7', 'a1a8'])
  assert.equal(b.length, 3)
  assert.deepEqual(b[1].last, ['e2', 'e4'])
  assert.match(b[2].san, /^1… /)
})
test('menu: todo endereço cai numa seção só', () => {
  const t: [string, string][] = [['inicio', 'hoje'], ['treinador', 'hoje'], ['taticas/ciclos/treino', 'trilha'], ['trilha/prova/2', 'trilha'], ['taticas/erros', 'partidas'], ['treinador/treinar/x', 'partidas'], ['treinador/perguntar', 'partidas'], ['perfil', 'partidas'], ['analise/fen/x', 'partidas'], ['estudo/abc', 'explorar'], ['laboratorio/real', 'explorar'], ['treinos', 'explorar'], ['treinador/passaporte', 'partidas'], ['progresso', 'conta'], ['planos', 'conta'], ['config', 'conta']]
  for (const [r, s] of t) assert.equal(whereAmI(r.split('/')).section, s, r)
  assert.deepEqual(SECTIONS.map((s) => s.t), ['Hoje', 'Trilha', 'Minhas partidas', 'Explorar'])
})
test('backup: última posição quebrada some, e contagem torta vira número', () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const ok = sanitizeState({ ...structuredClone(DEFAULT), last: { fen, side: 'b', title: 'x', href: '#/finais', at: 1, done: false }, learn: { '2026-01-01': { taticas: [1, 'a', -3] } } })
  assert.equal(ok.last?.side, 'b')
  assert.deepEqual(ok.learn['2026-01-01'].taticas, [1, 0, 0, 0, 0])
  assert.equal(sanitizeState({ last: { fen, side: 'w', title: 'x', href: 'javascript:alert(1)', at: 1 } }).last, undefined)
  assert.equal(sanitizeState({ last: { fen: 'nada', href: '#/x' } }).last, undefined)
})
test('visitante: quem nunca treinou vê a apresentação', () => {
  assert.equal(started(DEFAULT), false)
  assert.equal(started({ ...DEFAULT, xp: 5 }), true)
})
