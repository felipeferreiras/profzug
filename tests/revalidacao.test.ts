/** Terceira revalidação do site: fim de partida, XP que não se repete e busca. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import './navegador'
import { endOf } from '../src/lib/chessutil'
import { gainOnce, getState } from '../src/lib/store'
import { openings } from '../src/components/Buscar'
import { buildReport } from '../src/lib/profile'
import { demoGames } from '../src/data/demo'

test('fim de partida: mate, afogamento e posição que continua', () => {
  assert.equal(endOf('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')!.t, 'Afogamento: empate.')
  assert.deepEqual(endOf('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'), { t: 'Xeque-mate. As brancas venceram.', score: '1-0', wp: 100 })
  assert.equal(endOf('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')!.score, '0-1')
  assert.equal(endOf('7k/8/6K1/8/8/8/8/8 w - - 0 1')!.score, '½')
  assert.equal(endOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), null)
})
test('XP: a mesma partida paga uma vez; outra paga; Raio-X só com partida mais nova', () => {
  const a = getState().xp
  assert.deepEqual([gainOnce('rev:a', 1, 30, 'review'), gainOnce('rev:a', 1, 30, 'review'), gainOnce('rev:b', 1, 30, 'review')], [true, false, true])
  assert.equal(getState().xp - a >= 60, true)
  assert.deepEqual([gainOnce('rx:x|', 100, 40), gainOnce('rx:x|', 100, 40), gainOnce('rx:x|', 101, 40), gainOnce('rx:z|', 0, 40)], [true, false, true, false])
})
test('busca: abertura da pessoa leva às partidas dela; sem Raio-X, diz o que falta', () => {
  const ph = (l: ReturnType<typeof openings>) => l.filter((x) => x.t === 'Defesa Philidor')
  assert.deepEqual(ph(openings()).map((x) => x.href), ['#/perfil'])
  const r = buildReport(demoGames().map((g) => ({ ...g, color: 'b' as const, family: 'Defesa Philidor' })), { chesscom: 'demo' }, {} as never)
  assert.deepEqual(ph(openings(r)).map((x) => x.href), ['#/perfil/abertura/b/Defesa%20Philidor'])
})
