/** Regressões da auditoria: diagnóstico com evidência, demonstração, ciclos (W1 a W8), finais (S1 a S7), cotas e backup. */
import './navegador'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { buildReport, diagnose, type NGame, type Report } from '../src/lib/profile'
import { evidenceOf, ranked } from '../src/lib/evidencia'
import { firstSlip, focusOf } from '../src/lib/desvio'
import { demoGames } from '../src/data/demo'
import { addDays, answer, cur, freeze, guard, itemsOf, limitFor, live, nextCycle, nextId, phase, restDays, sigOf, start, stats, stockOf, verdicts, type Campaign, type Item } from '../src/lib/ciclos'
import { EXAM_N, EXAM_NEED, EXEC, REVIEW_N, REVIEW_NEED, RUNS, addRun, blank, closeExam, closeExec, closeStep, execLeft, execPosition, masters, pick, playList, ratingRef, ratingRefs, levelGuess, reserved, stageOf, stepItems, stepStage, type Drills, type Pair } from '../src/lib/finais'
import { IDEAS, STEPS, THEMES } from '../src/data/finais-temas'
import { parseTable, probe, local } from '../src/lib/tablebase'
import { buildPlan, weekFocus } from '../src/lib/plan'
import { sanitizeState, readBackup, writeBackup, restore } from '../src/lib/sanitize'
import { dropDemo, getState, gainXp, liveStreak, setDemo, setState, streakHolds, today } from '../src/lib/store'
import { leftOf, spend } from '../src/lib/usage'
import { pending, recentOnly } from '../src/lib/scan'
import { keyOf, type GameRecord } from '../src/lib/record'
import { validate } from '../tools/validar_conteudo'

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const drills = read('../src/data/finais.json') as Drills
const pairs = read('../src/data/finais-pares.json') as Record<string, Pair[]>
const same = read('../src/data/finais-iguais.json') as Record<string, Pair[]>
const D0 = '2026-12-07' // segunda-feira
const seq = (n: number) => Array.from({ length: n }, (_, i) => 'x' + i)
const camp = (o: Partial<Campaign> & { order: string[] }): Campaign => ({ ...start({ mode: 'livre', minutes: 150, days: 5, level: 1500, ...o }, new Date(2026, 11, 7, 12).getTime()), ...o })
const solve = (c: Campaign, day: string, wrong: string[] = [], n = Infinity) => {
  for (let i = 0; i < n && nextId(c); i++) { const id = nextId(c)!; c = answer(c, id, [wrong.includes(id) ? 0 : 1, wrong.includes(id) ? 0 : 2, 2, 20], 20, day) }
  return c
}
const report = () => buildReport(demoGames(), { chesscom: 'demo', lichess: 'demo' }, [{ site: 'chesscom', tc: 'blitz', rating: 1087 }, { site: 'lichess', tc: 'rapid', rating: 1420 }])
const deep = (o: Partial<NonNullable<Report['deep']>>) => ({ games: 10, moves: 95, phaseAcc: {}, blundersPerGame: 1, errorsByPhase: {}, missedTactics: 0, conversion: { winningPositions: 0, converted: 0 }, ...o })

/* ---------- P0-01 ---------- */
test('sem final observado não há nota de finais, nem ponto fraco, nem posição no ranking', () => {
  const r = report()
  r.deep = deep({ phaseAcc: { abertura: 80, 'meio-jogo': 60 }, phaseMoves: { abertura: 60, 'meio-jogo': 35, final: 0 }, phaseGames: { abertura: 10, 'meio-jogo': 6, final: 0 } })
  diagnose(r)
  assert.equal(r.skills.Finais, undefined)
  assert.equal(r.evidence!.Finais.v, undefined)
  assert.match(r.evidence!.Finais.miss!, /Ainda sem finais suficientes/)
  assert.ok(!ranked(r.evidence!).some(([k]) => k === 'Finais'))
  assert.ok(!r.weaknesses.some((w) => w.startsWith('Finais')))
  const p = r.plan.find((x) => x.route.startsWith('#/finais'))
  assert.ok(p && /prova/i.test(p.title), 'oferece a prova, não um diagnóstico')
})
test('três lances de final em uma partida ainda não viram nota; vinte viram, com confiança baixa', () => {
  const r = report()
  r.deep = deep({ phaseAcc: { final: 20 }, phaseMoves: { final: 3 }, phaseGames: { final: 1 } })
  assert.equal(evidenceOf(r).Finais.v, undefined)
  r.deep = deep({ phaseAcc: { final: 20 }, phaseMoves: { final: 20 }, phaseGames: { final: 4 } })
  assert.deepEqual([evidenceOf(r).Finais.v, evidenceOf(r).Finais.conf], [20, 'baixa'])
})
test('sem relógio e sem partidas após derrota, nada de nota', () => {
  const r = report()
  r.timeTrouble = { ...r.timeTrouble, gamesWithClock: 0 }
  r.afterLoss = { n: 0, score: 0 }
  diagnose(r)
  assert.equal(r.skills.Relógio, undefined)
  assert.equal(r.skills.Resiliência, undefined)
  assert.ok(![...r.strengths, ...r.weaknesses].some((x) => /relógio/i.test(x) && /administra|Relógio/.test(x)))
})
/* ---------- P1-01 ---------- */
test('a abertura fraca leva às partidas dela, na cor certa', () => {
  const g = (i: number, moves: string, result: NGame['result']): NGame => ({ ...demoGames()[0], id: 'p' + i, color: 'b', result, family: 'Defesa Philidor', opening: 'Defesa Philidor', moves: moves.split(' ') })
  const games = Array.from({ length: 8 }, (_, i) => g(i, 'e4 e5 Nf3 d6 d4 ' + (i < 6 ? 'f5 exf5 e4' : 'exd4 Nxd4 Nf6'), i < 6 ? 'loss' : 'win'))
  const r = buildReport(games, { chesscom: 'x' }, [])
  diagnose(r)
  const p = r.plan.find((x) => x.title.includes('Philidor'))!
  assert.equal(p.route, '#/perfil/abertura/b/' + encodeURIComponent('Defesa Philidor'))
  const f = focusOf(games.map((x) => ({ color: x.color, result: x.result, moves: x.moves, url: '', family: x.family })), [], 'b')!
  assert.equal(f.kind, 'resultado')
  assert.equal(f.san, 'f5')
  assert.deepEqual(f.path, ['e4', 'e5', 'Nf3', 'd6', 'd4'])
  assert.equal(focusOf([], [], 'b'), null)
})
test('linha única que acaba em mate: treina o primeiro erro, nunca a posição já perdida', async () => {
  const line = 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#'.split(' ')
  const f = focusOf(Array(6).fill({ color: 'b', result: 'loss', moves: line, url: '', family: 'x' }), [], 'b')!
  assert.ok(!new Chess(f.fen).isGameOver())
  const win = [50, 50, 50, 50, 50, 50, 55, 55, 80, 80, 99, 99, 99]
  const seen: string[] = []
  const hit = await firstSlip(line, 'b', async (fen) => { seen.push(fen); return { win: win[seen.length - 1], best: 'g8f6' } })
  assert.deepEqual([hit!.san, hit!.loss, hit!.path.length], ['g6', 25, 7])
  assert.equal(await firstSlip(['e4'], 'b', async () => ({ win: 50 })), null)
})
/* ---------- P1-02 ---------- */
test('o treino do dia tem um total só: focos da semana e revisões cabem nele', () => {
  const s = sanitizeState({ version: 1, xp: 0 })
  const r = report()
  r.deep = deep({ phaseAcc: { abertura: 50, 'meio-jogo': 50 }, phaseMoves: { abertura: 60, 'meio-jogo': 35 }, phaseGames: { abertura: 10, 'meio-jogo': 6 } })
  diagnose(r)
  s.profile.report = r
  for (const min of [15, 20, 40]) for (let d = 0; d < 7; d++) {
    const t = buildPlan(s, [], min, new Date(2026, 11, 7 + d, 12).getTime())
    assert.ok(t.reduce((a, x) => a + x.min, 0) <= min)
    assert.equal(new Set(t.map((x) => x.href)).size, t.length, 'nada repetido')
    assert.ok(t.filter((x) => x.id.startsWith('foco:')).length <= 1)
  }
  const w = weekFocus(r.plan, D0)
  assert.equal(w.length, 7)
  assert.ok(w.every((x) => x.focus))
})
test('descanso integral: sem focos nem tarefas, e a ofensiva continua', () => {
  let c = solve(camp({ mode: 'fiel', order: seq(30) }), D0)
  c = freeze(c, D0)
  assert.deepEqual(restDays(c), [addDays(D0, 1)])
  const s = { ...sanitizeState({}), ciclos: { cur: c, past: [] } }
  assert.deepEqual(buildPlan(s, [], 40, new Date(2026, 11, 8, 12).getTime()).map((t) => t.id), ['desc'])
  assert.ok(weekFocus([{ title: 'a', why: '', route: '#/x' }], D0, c)[1].rest)
  assert.ok(streakHolds(D0, addDays(D0, 2), s.ciclos))
  assert.ok(!streakHolds(D0, addDays(D0, 3), s.ciclos))
  assert.ok(!streakHolds(D0, addDays(D0, 2), { past: [] }))
  assert.equal(liveStreak({ streak: { days: 9, last: D0 }, ciclos: { past: [] } }, addDays(D0, 5)), 0)
})
/* ---------- P0-03 ---------- */
test('demonstração e perfil do aluno guardam histórico, cota e ofensiva em separado', () => {
  setState((s) => { s.name = 'Aluno'; s.xp = 500; s.streak = { days: 4, last: today() } })
  spend('puzzles', 3)
  setDemo(true)
  assert.deepEqual([getState().xp, getState().streak.days, getState().name], [0, 0, ''])
  assert.equal(getState().usage.puzzles, undefined)
  setState((s) => { s.xp = 40; s.finals.dama = { ok: 1, total: 1, seen: [1], best: 0 } })
  setDemo(false)
  assert.deepEqual([getState().xp, getState().streak.days, getState().usage.puzzles!.n], [500, 4, 3])
  assert.deepEqual(getState().finals, {})
  setDemo(true)
  assert.equal(getState().xp, 40)
  assert.ok(getState().finals.dama)
  setDemo(false)
  assert.equal(getState().name, 'Aluno')
})
test('versões antigas misturavam a demonstração: ela sai do progresso pessoal', () => {
  const s = sanitizeState({ version: 1, xp: 10, own: [{ id: 'chesscom:1:demo-3', fen: '8/8/8/8/8/8/8/K1k5 w - - 0 1', best: 'a1a2' }, { id: 'chesscom:1:ana-3', fen: '8/8/8/8/8/8/8/K1k5 w - - 0 1', best: 'a1a2' }] })
  s.profile = { chesscom: 'ana', lichess: '', report: { users: { chesscom: 'demo' } } }
  const d = dropDemo(s)
  assert.deepEqual(d.own.map((o) => o.id), ['chesscom:1:ana-3'])
  assert.equal(d.profile.report, undefined)
  assert.equal(d.xp, 10)
})
test('rating de referência: um site e um ritmo, nunca o maior nem a média', () => {
  const games = [...Array(5).fill({ site: 'chesscom', timeClass: 'blitz' }), { site: 'lichess', timeClass: 'rapid' }]
  const s = { profile: { report: { ratings: [{ site: 'chesscom', tc: 'blitz', rating: 1087 }, { site: 'lichess', tc: 'rapid', rating: 1420 }], games } }, puzzle: { rating: 1200, attempts: 0 } }
  assert.equal(ratingRef(s)!.key, 'chesscom:blitz')
  assert.equal(levelGuess(s), 1087)
  assert.equal(levelGuess({ ...s, finalsCourse: { ref: 'lichess:rapid' } }), 1420)
  assert.deepEqual(ratingRefs(s).map((x) => x.rating).sort(), [1087, 1420])
})
test('importar a mesma amostra duas vezes não muda os totais', () => {
  const g = demoGames()
  assert.deepEqual(recentOnly([...g, ...g], 300).map((x) => x.id), recentOnly(g, 300).map((x) => x.id))
})

/* ---------- ciclos ---------- */
test('W1: 100 posições, 99 certas: o ciclo 2 tem as mesmas, na mesma ordem e versão', () => {
  const items = new Map(seq(100).map((id, i) => [id, { id, fen: 'f' + i, line: ['a'], rating: 1, themes: [] } as Item]))
  let c = guard(camp({ order: seq(100) }), items)
  const sig = c.sig
  c = freeze(solve(c, D0, ['x7']), addDays(D0, 9))
  c = guard(nextCycle(c, addDays(D0, 10)), items)
  assert.deepEqual(c.order, seq(100))
  assert.deepEqual(c.sig, sig)
  assert.equal(cur(c).log.x7, undefined)
  assert.equal(phase(c, addDays(D0, 10)).k, 'ativo')
})
test('posição que mudou no banco é anulada com registro e sai de todos os ciclos', () => {
  const mk = (line: string) => new Map(seq(40).map((id) => [id, { id, fen: id, line: [id === 'x3' ? line : 'a'], rating: 1, themes: [] } as Item]))
  let c = freeze(solve(guard(camp({ order: seq(40) }), mk('a')), D0, ['x3']), D0)
  assert.equal(stats(c)[0].done, 40)
  c = guard(c, mk('b'))
  assert.deepEqual(c.out, { x3: 'mudou' })
  assert.equal(c.order.length, 40)
  assert.equal(live(c).length, 39)
  assert.equal(stats(c)[0].first, 100)
  c = guard(c, new Map([...mk('b')].filter(([k]) => k !== 'x5')))
  assert.equal(c.out!.x5, 'saiu')
  assert.equal(guard(c, mk('b')).out!.x5, 'saiu', 'não volta sozinha')
})
test('anular a última pendente fecha o ciclo', () => {
  const items = new Map(seq(30).map((id) => [id, { id, fen: id, line: ['a'], rating: 1, themes: [] } as Item]))
  let c = freeze(solve(guard(camp({ order: seq(30) }), items), D0), D0)
  c = solve(nextCycle(c, addDays(D0, 1)), addDays(D0, 1), [], 29)
  items.delete('x29')
  c = guard(c, items, addDays(D0, 2))
  assert.equal(cur(c).end, addDays(D0, 2))
})
test('W2: fecha na segunda às 22h: terça livre, ciclo 2 na quarta à 0h, no horário do aluno', () => {
  const night = new Date(2026, 11, 7, 22).getTime()
  const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const c = freeze(solve(camp({ mode: 'fiel', order: seq(40) }), day(night)), day(night))
  assert.equal(phase(c, day(night + 2 * 36e5)).k, 'descanso')
  assert.equal(phase(c, day(new Date(2026, 11, 8, 23, 59).getTime())).k, 'descanso')
  assert.equal(phase(c, day(new Date(2026, 11, 9, 0, 0).getTime())).k, 'pronto')
  assert.equal(today(), day(Date.now()))
})
test('W3: ciclo 4 inteiro em um dia encerra: prova com posições novas, sem ciclo 5', () => {
  let c = freeze(solve(camp({ order: seq(40) }), D0), D0)
  let d = D0
  for (let n = 2; n <= 4; n++) {
    d = addDays(cur(c).end!, 1)
    c = nextCycle(c, d)
    if (n < 4) { c = solve(c, d, [], 20); d = addDays(d, 1) }
    c = solve(c, d)
  }
  assert.equal(c.cycles.length, 4)
  assert.equal(c.ended, d)
  const p = phase(c, addDays(d, 1))
  assert.equal(p.k === 'fim' && p.test, 'final')
  assert.equal(nextCycle(c, addDays(d, 1)).cycles.length, 4)
})
test('W4: nunca cabe em um dia: o ciclo 7 encerra com tudo feito, sem ciclo 8 e sem perder o histórico', () => {
  let c = freeze(solve(camp({ order: seq(40) }), D0), D0)
  for (let n = 2; n <= 7; n++) {
    const d = addDays(cur(c).end!, 1)
    c = solve(solve(nextCycle(c, d), d, [], 20), addDays(d, 1))
  }
  assert.equal(c.cycles.length, 7)
  assert.ok(c.ended)
  assert.ok(c.cycles.every((y) => Object.keys(y.log).length === 40))
  assert.equal(nextCycle(c, addDays(c.ended!, 2)).cycles.length, 7)
})
test('W5: reenviar a resposta não muda a primeira tentativa nem soma tempo', () => {
  let c = answer(camp({ order: seq(40) }), 'x0', [0, 0, 2, 12], 12, D0)
  const once = structuredClone(c)
  c = answer(c, 'x0', [1, 2, 2, 3], 3, D0)
  assert.deepEqual(c, once)
})
test('W6: soluções equivalentes ficam no item; o banco não traz a mesma posição com solução reprovada', () => {
  const extra = read('../src/data/banco-extra.json') as { alt: Record<string, string[]>; fora: string[] }
  const bank = read('../src/data/banco.json') as { p: [string, string, string][] }
  const by = new Map(bank.p.map((x) => [x[0], x]))
  for (const [id, l] of Object.entries(extra.alt)) for (const u of l) {
    const c = new Chess(by.get(id)![1])
    assert.ok(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), id + u)
    assert.notEqual(u, by.get(id)![2].split(' ')[0])
  }
  const it = itemsOf([{ id: 'lb:a', fen: 'f', moves: ['e2e4'], rating: 1, themes: [] }], [], { a: ['d2d4'] })[0]
  assert.deepEqual(it.alt, ['d2d4'])
  // aceitar uma solução a mais não muda a versão da posição
  assert.equal(sigOf(it), sigOf({ ...it, alt: undefined }))
})
test('W7: do Pro ao Grátis no meio da campanha: as 250 posições continuam', () => {
  setState((s) => { s.settings.plan = 'pro'; s.ciclos.cur = solve(camp({ order: seq(250) }), D0, [], 60) })
  setState((s) => { s.settings.plan = 'gratis' })
  const c = getState().ciclos.cur!
  assert.equal(c.order.length, 250)
  const p = phase(freeze(solve(c, addDays(D0, 5)), addDays(D0, 20)), addDays(D0, 21))
  assert.equal(p.k, 'pronto')
  setState((s) => { s.settings.plan = undefined; s.ciclos.cur = undefined })
})
test('W8: tudo certo de memória e prova nova ruim: protocolo concluído, transferência não', () => {
  const t = (kind: 'entrada' | 'final', level: number, ok: number) => ({ kind, day: D0, ok, n: 24, level, secs: 60, traps: [0, 4] as [number, number], weak: [] })
  const c = { ...camp({ order: seq(40) }), ended: D0 }
  assert.deepEqual(verdicts(c, t('entrada', 1500, 12)), { protocol: 'concluido', general: 'pendente', memory: 'pendente' })
  assert.equal(verdicts({ ...c, tests: [t('final', 1300, 6)] }, t('entrada', 1500, 12)).general, 'nao')
  assert.equal(verdicts({ ...c, tests: [t('final', 1550, 13)] }, t('entrada', 1500, 12)).general, 'incerto')
})
test('tamanho: 150 minutos e 120 segundos dão 255; o que limita é dito', () => {
  assert.deepEqual(limitFor(150, 120, 1700), { size: 255, by: 'tempo' })
  assert.deepEqual([50, 200, 255].map((c) => limitFor(150, 120, 1700, c).size), [50, 200, 255])
  assert.equal(limitFor(150, 120, 1200).by, 'nivel')
  assert.deepEqual(limitFor(600, 30, 2400, Infinity, 320), { size: 320, by: 'estoque' })
  const bank = read('../src/data/banco.json') as { temas: string[]; p: [string, string, string, number, number[]][] }
  const all = itemsOf(bank.p.map(([id, fen, m, rating, t]) => ({ id: 'lb:' + id, fen, moves: m.split(' '), rating, themes: t.map((i) => bank.temas[i]) })), read('../src/data/armadilhas.json'))
  for (const l of [900, 1300, 1700]) assert.ok(stockOf(all, l) >= 300, `${l}: ${stockOf(all, l)}`)
})

/* ---------- finais ---------- */
test('S1: mate e afogamento são decididos sem consulta', async () => {
  const f = globalThis.fetch
  globalThis.fetch = () => { throw new Error('não deveria consultar') }
  try {
    assert.equal((await probe('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).v, 'empate')
    assert.equal((await probe('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')).v, 'derrota')
    assert.equal(local('8/8/8/8/8/8/8/K1k1N3 w - - 0 1')!.v, 'empate')
  } finally { globalThis.fetch = f }
})
test('S2: a oposição depende da vez; peão central e de torre têm finais diferentes', () => {
  const by = pairs.oposicao.filter((p) => p.w === 'vez')
  assert.ok(by.length && by.every((p) => p.a.r !== p.b.r))
  assert.ok(drills['peao-torre'].some((d) => d.r === 'e') && drills.oposicao.some((d) => d.r === 'v'))
})
test('S3: Lucena e Philidor aceitam caminhos diferentes', () => {
  assert.ok(drills.lucena.some((d) => d.r === 'v' && d.ok.length > 1))
  assert.ok(drills.philidor.some((d) => d.r === 'e' && d.ok.length > 1))
})
test('S5: a tabela responde do lado de quem vai jogar; a regra dos 50 lances vira empate', () => {
  const t = parseTable({ category: 'win', moves: [{ uci: 'a1a2', san: 'Ka2', category: 'loss' }, { uci: 'a1b1', san: 'Kb1', category: 'blessed-loss' }] })
  assert.deepEqual([t.v, t.moves[0].v, t.moves[1].v], ['vitória', 'vitória', 'empate'])
  assert.equal(parseTable({ category: 'cursed-win' }).v, 'empate')
  assert.equal(parseTable({ category: 'maybe-win' }).v, null)
})
test('S6: tabela fora do ar avisa e não guarda resultado', async () => {
  const f = globalThis.fetch
  const fen = '8/8/8/8/8/2k5/2p5/2K4R w - - 0 1'
  try {
    globalThis.fetch = () => Promise.reject(new TypeError('sem rede'))
    await assert.rejects(probe(fen), /Resultado exato indisponível/)
    globalThis.fetch = () => Promise.resolve(new Response('', { status: 503 }))
    await assert.rejects(probe(fen), /indisponível/)
    globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({ category: 'unknown', moves: [] })))
    assert.equal((await probe(fen)).v, null)
    globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({ category: 'win', moves: [] })))
    assert.equal((await probe(fen)).v, 'vitória', 'a falta de cobertura não ficou guardada')
  } finally { globalThis.fetch = f }
})
test('S7: treino, exemplos e pares não repetem nada das provas', () => {
  const key = (f: string) => f.split(' ').slice(0, 2).join(' ')
  const exam = new Set(Object.values(drills).flatMap((l) => l.filter((_, i) => reserved(i)).map((d) => key(d.f))))
  const train = Object.values(drills).flatMap((l) => l.filter((_, i) => !reserved(i)).map((d) => key(d.f)))
  assert.deepEqual(train.filter((f) => exam.has(f)), [])
  for (const [name, set] of [['pares', pairs], ['iguais', same]] as const) for (const [id, l] of Object.entries(set)) for (const p of l) assert.ok(!exam.has(key(p.a.f)) && !exam.has(key(p.b.f)), `${name} ${id} ${p.a.f}`)
  for (const t of THEMES) for (const f of [t.ex.fen, ...(t.play ?? [])]) assert.ok(!exam.has(key(f)), `${t.id} ${f}`)
  for (const s of STEPS) assert.ok(stepItems(drills, s, {}).every((x) => reserved(x.i)))
  for (const t of THEMES) assert.equal(pick(drills, t.id, true, EXAM_N, []).length, EXAM_N)
})
test('todos os temas têm pares, também com o mesmo resultado', () => {
  for (const t of THEMES) {
    assert.ok(pairs[t.id]?.length >= 6, t.id)
    assert.ok(same[t.id]?.length >= 3, t.id)
    assert.ok(same[t.id].every((p) => p.a.r === p.b.r && p.a.f !== p.b.f), t.id)
  }
  for (const id of ['dama', 'torre', 'duas-torres', 'afogamento']) assert.ok(pairs[id].some((p) => new Chess(p.a.f).isStalemate() && new Chess(p.b.f).isCheckmate()), id)
})
test('concluir não é dominar: 9 de 10 com um afogamento não domina os mates', () => {
  let c = closeStep({ steps: {} }, 'mates', [...Array(9).fill({ theme: 'dama', ok: true }), { theme: 'afogamento', ok: false }])
  assert.equal(stepStage(c, 'mates'), 'concluida')
  for (const id of EXEC) if (id !== 'afogamento') c = closeExec(c, id, true)
  c = closeExec(c, 'afogamento', false, 'Afogamento')
  assert.deepEqual(execLeft(c), ['afogamento'])
  assert.equal(stepStage(c, 'mates'), 'concluida')
  assert.ok(c.exec!.dama.ok, 'o que já foi feito continua')
  c = closeExec(c, 'afogamento', true)
  assert.equal(stepStage(c, 'mates'), 'dominada')
  c = closeExec(c, 'dama', false, 'x')
  assert.equal(stepStage(c, 'mates'), 'dominada', 'repetir por treino não tira o que foi provado')
  assert.equal(stepStage(closeStep({ steps: {} }, 'mates', Array(10).fill(0).map((_, i) => ({ theme: 'dama', ok: i < 8 }))), 'mates'), 'concluida')
})
test('posições de execução: legais, ganhas e novas a cada vez', () => {
  for (const id of EXEC) {
    const used: string[] = []
    for (let i = 0; i < 15; i++) {
      const f = execPosition(drills, id, used)
      assert.ok(!used.includes(f))
      used.push(f)
      const c = new Chess(f)
      assert.equal(c.turn(), 'w')
      assert.ok(!c.isGameOver())
      if (id !== 'afogamento') assert.ok(!new Chess(f.replace(' w ', ' b ')).isCheck())
    }
  }
})
test('domínio do tema: 7 de 8 e quatro de cinco posições diferentes sem ajuda; revisão falha reabre só o tema', () => {
  assert.ok(REVIEW_NEED / REVIEW_N >= 0.8)
  let f = closeExam({ ...blank(), total: 8 }, EXAM_NEED, false, 1e12)
  assert.equal(stageOf(f), 'passou')
  f = closeExam(f, 7, false, 1e12)
  const l = playList(drills, THEMES.find((t) => t.id === 'lucena')!)
  assert.equal(new Set(l.map((x) => x.fen)).size, RUNS)
  l.forEach((x, i) => { f = addRun(f, x.fen, i > 0) })
  assert.ok(masters(f))
  // repetir a que falhou não vale como posição nova
  assert.deepEqual(addRun(f, l[0].fen, true).runs, f.runs)
  assert.ok(!playList(drills, THEMES.find((t) => t.id === 'lucena')!, f).some((x) => l.some((y) => y.fen === x.fen)))
  const bad = closeExam(f, 1, true, 2e12)
  assert.equal(stageOf(bad), 'rever')
  assert.ok(bad.passed)
  assert.equal(stageOf(closeExam(bad, 4, true, 2e12 + 864e5)), 'firme')
})

/* ---------- cotas e backup ---------- */
test('cotas no limite: uma antes, exatamente e uma depois; viram no dia e no mês', () => {
  const s = sanitizeState({ settings: { plan: 'gratis' } })
  const max = leftOf(s, 'puzzles', '2026-12-31')
  for (const [used, want] of [[max - 1, 1], [max, 0], [max + 1, 0]]) {
    s.usage.puzzles = { p: '2026-12-31', n: used }
    assert.equal(leftOf(s, 'puzzles', '2026-12-31'), want)
  }
  assert.equal(leftOf(s, 'puzzles', '2027-01-01'), max)
  const month = leftOf(s, 'deep', '2026-12-31')
  s.usage.deep = { p: '2026-12', n: month }
  assert.equal(leftOf(s, 'deep', '2026-12-31'), 0)
  assert.equal(leftOf(s, 'deep', '2027-01-01'), month)
})
test('restaurar um backup no meio do ciclo 3 devolve tudo, sem duplicar nem perder', () => {
  let c = freeze(solve(camp({ order: seq(40) }), D0), D0)
  c = solve(nextCycle(c, addDays(D0, 1)), addDays(D0, 1), [], 20)
  c = solve(c, addDays(D0, 2))
  c = solve(nextCycle(c, addDays(D0, 3)), addDays(D0, 3), ['x2'], 17)
  const s = sanitizeState({ version: 1, xp: 77 })
  s.ciclos = { cur: { ...c, sig: { x0: 'a1' }, out: { x9: 'saiu' } }, past: [] }
  s.srs = { 'lb:a': { ease: 2.5, interval: 1, due: 5, reps: 1, lapses: 0 } }
  s.finals.lucena = addRun(closeExam(blank(), 7, false, 1e12), '8/8/8/8/8/8/8/K1k5 w - - 0 1', true)
  s.finalsCourse = closeExec(s.finalsCourse, 'dama', true, '', 5)
  const back = restore(sanitizeState({}), readBackup(writeBackup(s)).state)
  const plain = (x: unknown) => JSON.parse(JSON.stringify(x))
  for (const k of ['ciclos', 'srs', 'finals', 'finalsCourse', 'xp'] as const) assert.deepEqual(plain(back[k]), plain(s[k]), k)
  assert.equal(nextId(back.ciclos.cur!), nextId(s.ciclos.cur!))
})
test('XP e ofensiva contam uma vez por dia', () => {
  setState((s) => { s.streak = { days: 2, last: addDays(today(), -1) }; s.activity = {} })
  gainXp(5)
  gainXp(5)
  assert.equal(getState().streak.days, 3)
})
test('conteúdo publicado: nenhuma resposta inválida', () => {
  assert.deepEqual(validate().filter((r) => r.erros.length).map((r) => `${r.id}: ${r.erros}`), [])
})
test('análise interrompida em 12 de 40 retoma só as outras 28', () => {
  const games = Array.from({ length: 40 }, (_, i) => ({ ...demoGames()[0], id: 'g' + i, date: i + 1 }))
  const r = { ...report(), games }
  const recs = games.slice(0, 12).map((g) => ({ key: keyOf(g) }) as GameRecord)
  const l = pending(r, recs)
  assert.equal(l.length, 28)
  assert.ok(l.every((g) => !recs.some((x) => x.key === keyOf(g))))
})
test('decisões: um só lance vence, os lances existem e a posição não está nas provas', () => {
  const table = read('../src/data/finais-tabela.json') as Record<string, string>
  const exam = new Set(Object.values(drills).flatMap((l) => l.filter((_, i) => reserved(i)).map((d) => d.f)))
  for (const x of IDEAS) {
    assert.equal(table[x.try.fen], 'v', x.name)
    assert.ok(!exam.has(x.try.fen))
    assert.equal(x.try.opts.filter(([, f]) => table[f] === 'd').length, 1, x.name)
    for (const [san, f] of x.try.opts) { const c = new Chess(x.try.fen); c.move(san); assert.equal(c.fen().split(' ')[0], f.split(' ')[0]) }
    assert.ok(x.try.why[x.try.right])
  }
})
