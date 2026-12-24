/** Regressão das falhas M1 a M4 da auditoria de 24/12/2026. Rode com `npm test`. */
import test from 'node:test'
import assert from 'node:assert/strict'
import LZ from 'lz-string'
import { sanitizeState, readBackup, writeBackup, restore, webUrl } from '../src/lib/sanitize.ts'
import { viaProxy, validProxy } from '../src/lib/proxy.ts'
import { decodeStudy, encodeStudy, unpack } from '../src/lib/share.ts'
import { parsePgn, toPgn, mainline } from '../src/lib/pgn.ts'
import { STUDIES } from '../src/data/studies.ts'

const base = () => sanitizeState({})

test('M1: só o Chess.com passa pelo proxy', () => {
  const p = 'https://proxy.exemplo'
  for (const u of ['https://lichess.org/api/games/user/x', 'https://api.chess.com.mal.com/x']) assert.equal(viaProxy(u, p), u)
  assert.match(viaProxy('https://api.chess.com/pub/player/x', p + '/'), /^https:\/\/proxy\.exemplo\/\?url=https%3A/)
  assert.ok(validProxy(p) && validProxy('http://localhost:8787'))
  for (const u of ['http://mal.com', 'javascript:1', 'x', 'http://localhost.mal.com']) assert.ok(!validProxy(u), u)
})

test('M2: backup não leva login nem proxy, e o arquivo não os impõe', () => {
  const s = base()
  s.xp = 77
  s.settings.lichessToken = 'SEGREDO'
  s.settings.proxy = 'https://meu.proxy'
  const file = writeBackup(s)
  assert.ok(!/SEGREDO|lichessToken|proxy/.test(file))
  assert.equal(s.settings.lichessToken, 'SEGREDO')
  const bad = readBackup(JSON.stringify({ version: 1, xp: 5, settings: { proxy: 'https://mal.com', lichessToken: 'OUTRO' } })).state
  assert.deepEqual([restore(s, bad).settings.proxy, restore(s, bad).settings.lichessToken, restore(s, bad).xp], ['https://meu.proxy', 'SEGREDO', 5])
  assert.ok(!('proxy' in restore(base(), bad).settings) && !('lichessToken' in restore(base(), bad).settings))
})

test('M3: arquivo que não é backup é recusado', () => {
  for (const f of ['', 'oi', 'null', '[]', '{}', '{"version":1}', '{"version":2,"xp":1}']) assert.throws(() => readBackup(f), /arquivo/, f)
})

test('M3: qualquer campo adulterado vira um estado utilizável', () => {
  const ok = base()
  for (const k of Object.keys(ok)) for (const v of [null, 0, 'x', [], {}, [null], { a: null }, true]) {
    const s = sanitizeState({ [k]: v }) as unknown as Record<string, unknown>
    for (const [f, d] of Object.entries(ok)) assert.equal(Array.isArray(s[f]) ? 'lista' : typeof s[f], Array.isArray(d) ? 'lista' : typeof d, `${k}=${JSON.stringify(v)} em ${f}`)
  }
  const s = sanitizeState(JSON.parse('{"__proto__":{"pol":1},"xp":1e999,"srs":{"a":null,"__proto__":{"ease":1}},"own":[{"id":"a","fen":"x","best":"e2e4"},7],"studies":[{"id":"s","pgn":"1. e4","tags":[1,"ok"],"video":"javascript:alert(1)"}],"profile":{"report":{"plan":[{"route":"https://mal.com"}],"games":[{"url":"javascript:1"}]}}}'))
  assert.equal((s as unknown as { pol?: number }).pol, undefined)
  assert.equal(s.xp, 0)
  assert.deepEqual([s.srs, s.own, s.studies[0].tags, s.studies[0].video], [{}, [], ['ok'], undefined])
  const r = s.profile.report as { plan: { route: string }[]; games: { url: string }[] }
  assert.deepEqual([r.plan[0].route, r.games[0].url], ['#/inicio', ''])
})

test('M3: dados legítimos passam sem mudança', () => {
  const s = base()
  s.own = [{ id: 'a', fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1', best: 'h1h8', played: 'Rd1', bestSan: 'Th8', loss: 300, phase: 'final', date: 1, gameUrl: 'https://lichess.org/abc' }]
  s.studies = [{ id: 's1', title: 'T', pgn: '1. e4 *', author: 'eu', updated: 5, video: 'youtu.be/x', tags: ['a'] }]
  s.srs = { 'own:a': { ease: 2.5, interval: 0.0007, due: 9, reps: 1, lapses: 0 } }
  s.hang.seen = { f: -5 }
  assert.deepEqual(readBackup(writeBackup(s)).state, s)
})

test('endereços perigosos não viram link', () => {
  for (const u of ['javascript:alert(1)', ' JaVaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 5]) assert.equal(webUrl(u), undefined, String(u))
  assert.equal(webUrl('https://youtu.be/x'), 'https://youtu.be/x')
})

const knights = (n: number) => Array.from({ length: n }, (_, i) => ['Nf3', 'Nf6', 'Ng1', 'Ng8'][i % 4]).join(' ')
const attacks: Record<string, string> = {
  'muitos parênteses': knights(3000) + ' ' + '('.repeat(150_000),
  'pares de parênteses': knights(900) + ' ' + '()'.repeat(90_000),
  'partida sem fim': knights(40_000),
  'lances ilegais': 'Qh9 '.repeat(45_000),
  'variantes repetidas': 'e4 ' + '(d4) '.repeat(35_000),
  'nags': 'e4 ' + '$1'.repeat(95_000),
  'chaves abertas': '{'.repeat(195_000),
  'linhas em branco': '\n'.repeat(195_000),
  'cabeçalho aberto': '[A "' + 'x\\'.repeat(95_000),
  'cabeçalhos abertos': '[A "\n'.repeat(39_000),
  'setas abertas': 'e4 {' + '[%cal '.repeat(32_000) + '}',
  'setas com espaços': 'e4 {[%cal' + ' '.repeat(195_000) + '}',
  'relógio com espaços': 'e4 {' + '[%clk  '.repeat(27_000) + '}',
  'palavra gigante': 'N' + 'a'.repeat(195_000),
  'fen gigante': '[FEN "' + '8/'.repeat(95_000) + '"]\n\ne4',
}
for (const [name, pgn] of Object.entries(attacks)) test('M4: não trava com ' + name, () => {
  const t0 = performance.now()
  const t = parsePgn(pgn)
  toPgn(t)
  structuredClone(t)
  JSON.stringify(t)
  const ms = performance.now() - t0
  assert.ok(ms < 4000, `${Math.round(ms)} ms`)
})

test('M4: links grandes ou malformados são recusados', () => {
  assert.equal(unpack(LZ.compressToEncodedURIComponent('a'.repeat(2_000_000))), null)
  assert.equal(unpack('A'.repeat(20_000)), null)
  const z = (x: unknown) => LZ.compressToEncodedURIComponent(JSON.stringify(x))
  for (const x of [null, {}, { t: 'a', c: 5 }, { t: 'a', c: [] }, { t: {}, c: [{ t: 'a', p: '' }] }, { t: 'a', c: [null] }]) assert.equal(decodeStudy(z(x)), null, JSON.stringify(x))
  assert.equal(decodeStudy(z({ t: 'a', c: [{ t: 'a', p: '' }], v: 'javascript:1' }))?.v, undefined)
})

test('M4: os estudos da biblioteca continuam iguais', () => {
  for (const s of STUDIES) {
    const shared = { t: s.title, c: s.chapters.map((c) => ({ t: c.title, p: c.pgn })), v: s.video }
    assert.deepEqual(decodeStudy(encodeStudy(shared))?.c, shared.c, s.id)
    for (const c of s.chapters) {
      const t = parsePgn(c.pgn)
      assert.ok(!t.truncated && mainline(t.root).length > 0)
      assert.equal(toPgn(parsePgn(toPgn(t))), toPgn(t), s.id)
    }
  }
})

test('variantes, comentários e setas são lidos como antes', () => {
  const t = parsePgn('[Event "x"]\n\n1. e4 {ideia [%cal Ge2e4,Rd7d5] [%csl Yd5]} e5 (1... c5 2. Nf3 (2. c3 d5) 2... d6) (1... e6!?) 2. Nf3 $1 *')
  const e4 = t.root.children[0]
  assert.deepEqual([e4.comment, e4.shapes.length, e4.children.map((c) => c.san)], ['ideia', 3, ['e5', 'c5', 'e6']])
  assert.deepEqual(e4.children[1].children.map((c) => c.san), ['Nf3', 'c3'])
  assert.deepEqual([e4.children[2].nags, e4.children[0].children[0].nags], [[5], [1]])
})
