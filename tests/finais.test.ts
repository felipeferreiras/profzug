import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { STEPS, THEMES } from '../src/data/finais-temas'
import { EXAM_N, blank, closeExam, decided, dueFinals, gradeMove, levelGuess, nextTheme, pick, pickMixed, playList, record, reserved, shapesOf, stageOf, stepFor, themesFor, type Drill, type Drills } from '../src/lib/finais'
import { buildPlan } from '../src/lib/plan'
import { sanitizeState } from '../src/lib/sanitize'

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const drills = read('../src/data/finais.json') as Drills
const table = read('../src/data/finais-tabela.json') as Record<string, 'v' | 'e' | 'd'>
const mv = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
const legal = (f: string) => new Chess(f).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''))
const play = (f: string, l: string[]) => { const c = new Chess(f); for (const u of l) c.move(mv(u)); return c }
const DAY = 864e5

/** Mate forçado em até n lances, por força bruta. */
function mates(c: Chess, n: number): boolean {
  for (const m of c.moves({ verbose: true })) {
    c.move(m)
    let ok = c.isCheckmate()
    if (!ok && n > 1 && !c.isDraw()) {
      ok = c.moves({ verbose: true }).every((r) => { c.move(r); const x = mates(c, n - 1); c.undo(); return x })
    }
    c.undo()
    if (ok) return true
  }
  return false
}

test('exercícios: lances legais, todos classificados, linhas jogáveis e sem repetição', () => {
  assert.deepEqual(Object.keys(drills).sort(), THEMES.map((t) => t.id).sort())
  for (const [id, l] of Object.entries(drills)) {
    assert.ok(l.length >= 24, `${id}: ${l.length}`)
    assert.ok(l.filter((_, i) => reserved(i)).length >= EXAM_N, id)
    assert.equal(new Set(l.map((d) => d.f)).size, l.length, id)
    for (const d of l) {
      const all = legal(d.f)
      play(d.f, d.l)
      for (const u of d.ok) assert.ok(all.includes(u), `${id} ${d.f} ${u}`)
      for (const [u, r] of Object.entries(d.b ?? {})) { assert.ok(all.includes(u) && !d.ok.includes(u), `${id} ${u}`); play(d.f, [u, ...r]) }
      if (d.n) assert.ok(d.ok.length && play(d.f, d.l).isCheckmate(), `${id} ${d.f}`)
      else if (d.r !== 'd' && d.ok.length) assert.equal(d.ok.length + Object.keys(d.b ?? {}).length, all.length, `${id} ${d.f}`)
      if (d.r === 'd') assert.equal(d.ok.length, 0)
      if (d.r === 'v') assert.ok(d.ok.length)
    }
  }
})
test('exercícios: resultados variados, para o tema não entregar a resposta', () => {
  for (const [id, l] of Object.entries(drills)) {
    if (l[0].n || id === 'afogamento') continue
    const by = { v: 0, e: 0, d: 0 }
    for (const d of l) by[d.r]++
    assert.ok(Math.max(...Object.values(by)) <= l.length * 0.86, `${id} ${JSON.stringify(by)}`)
  }
})
test('mates em 1 e 2 conferidos por força bruta', () => {
  let n = 0
  for (const l of Object.values(drills)) for (const d of l) if (d.n && d.n <= 2) {
    n++
    assert.ok(mates(new Chess(d.f), d.n), d.f)
    if (d.n === 2) assert.ok(!mates(new Chess(d.f), 1), d.f)
    if (d.n === 1) assert.deepEqual([...d.ok].sort(), legal(d.f).filter((u) => play(d.f, [u]).isCheckmate()).sort(), d.f)
  }
  assert.ok(n >= 50, String(n))
})
test('temas: exemplos legais, marcas válidas e resultado como diz o texto', () => {
  const says: Record<string, string> = { afogamento: 'e', quadrado: 'e', oposicao: 'd', 'peao-torre': 'e', 'peca-peao': 'e', philidor: 'e', 'bispo-errado': 'e', 'bispos-opostos': 'e', bloqueados: 'd', corrida: 'e', 'bispos-iguais': 'e', 'torre-peca': 'e', 'peoes-torre': 'd' }
  assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length)
  for (const t of THEMES) {
    assert.equal(table[t.ex.fen], says[t.id] ?? 'v', t.id)
    for (const s of shapesOf(t.ex.marks)) assert.match(s.orig + (s.dest ?? ''), /^([a-h][1-8]){1,2}$/, t.id)
    const first = shapesOf(t.ex.marks).find((s) => s.brush === 'G' && s.dest)
    if (first) assert.ok(new Chess(t.ex.fen).get(first.orig as never), `${t.id}: seta sai de casa vazia`)
    const l = playList(drills, t)
    assert.ok(l.length >= 3, `${t.id} ${l.length}`)
    for (const f of t.play ?? []) assert.ok(table[f] && table[f] !== 'd', `${t.id} ${f}`)
    // nada de começar uma partida já resolvida
    for (const { fen: f, v } of l) assert.ok(v && v !== 'derrota' && (t.kind === 'Mates' || !decided(f, f, new Chess(f).turn()) || t.id === 'dama-peao'), `${t.id} ${f}`)
  }
  STEPS.reduce((m, s) => { assert.equal(s.min, m); return s.max }, 0)
})
test('treino e prova não compartilham posições; inéditas vêm primeiro', () => {
  for (const t of THEMES) {
    const a = pick(drills, t.id, false, 99, []).map((x) => x.i)
    const b = pick(drills, t.id, true, EXAM_N, []).map((x) => x.i)
    assert.equal(b.length, EXAM_N)
    assert.ok(!b.some((i) => a.includes(i)))
  }
  assert.ok(!pick(drills, 'lucena', false, 6, [0, 1, 3]).some((x) => [0, 1, 3].includes(x.i)))
  const m = pickMixed(drills, ['lucena', 'philidor', 'quadrado'], 8, {})
  assert.equal(new Set(m.map((x) => x.theme + x.i)).size, 8)
  assert.deepEqual(pickMixed(drills, [], 8, {}), [])
})
test('correção: aceita todo lance que mantém o resultado e separa a lentidão', () => {
  const d: Drill = { f: '', r: 'v', ok: ['a1a8'], l: [], b: { a1a7: [] }, n: 1, d: 0 }
  assert.equal(gradeMove(d, 'a1a8'), 'certo')
  assert.equal(gradeMove(d, 'a1a7'), 'errado')
  assert.equal(gradeMove(d, 'a1a2'), 'lento')
  assert.equal(gradeMove({ ...d, n: undefined }, 'a1a2'), 'errado')
})
test('prova, revisão e próximo tema', () => {
  const now = 1e12
  let f = closeExam(record(undefined, [{ i: 2, ok: true }]), 5, false, now)
  assert.equal(stageOf(f), 'treinando')
  assert.equal(f.passed, undefined)
  f = closeExam(f, 6, false, now)
  assert.equal(stageOf(f), 'dominado')
  assert.deepEqual(dueFinals({ lucena: f }, now), [])
  const later = f.srs!.due + DAY
  assert.deepEqual(dueFinals({ lucena: f }, later), ['lucena'])
  assert.deepEqual([nextTheme({ lucena: f }, 0, later)!.theme.id, nextTheme({ lucena: f }, 0, later)!.review], ['lucena', true])
  const kept = closeExam(f, 3, true, later)
  assert.equal(stageOf(kept), 'firme')
  assert.ok(kept.srs!.due - later > f.srs!.interval * DAY)
  assert.ok(closeExam(f, 2, true, later).srs!.due < later + DAY)
  assert.equal(closeExam(blank(), 4, true, now).srs, undefined)
  assert.equal(nextTheme({}, 0)!.theme.id, STEPS[0].themes[0].id)
  assert.equal(nextTheme({}, 1500)!.theme.id, 'lucena')
  assert.equal(nextTheme(Object.fromEntries(THEMES.map((t) => [t.id, { ...f, srs: { ...f.srs!, due: 9e15 } }])), 1500), null)
  assert.equal(stepFor(2700).id, 'mestre')
  assert.equal(levelGuess({ puzzle: { rating: 1200, attempts: 0 } }), 0)
  assert.equal(levelGuess({ skills: { finais: { level: 3 } }, puzzle: { rating: 1200, attempts: 0 } }), 1450)
})
test('plano do dia: revisão de final vencida entra; senão, o próximo tema', () => {
  const s = sanitizeState({ version: 1, xp: 0 })
  s.finals.lucena = { ok: 6, total: 8, seen: [], best: 6, passed: 1, srs: { ease: 2.5, interval: 1, due: 1, reps: 1, lapses: 0 } }
  assert.ok(buildPlan(s, [], 40).some((t) => t.href === '#/finais/tema/lucena/revisao'))
  assert.ok(buildPlan(sanitizeState({}), [], 120).some((t) => t.href.startsWith('#/finais/tema/')))
})
test('finais do aluno levam ao tema pelo material', () => {
  const id = (f: string) => themesFor(f).map((t) => t.id)
  assert.ok(id('8/5pk1/4p3/8/3r4/1P6/5PPP/3R2K1 w - - 0 1').includes('philidor'))
  assert.deepEqual(id('8/5k2/8/3BP3/4K3/8/1b6/8 b - - 0 1'), ['bispos-opostos'])
  assert.deepEqual(id('3k4/8/2KP4/8/8/5B1b/8/8 b - - 0 1'), ['bispos-iguais'])
  assert.ok(id('8/8/4k3/8/8/4K3/4P3/8 w - - 0 1').includes('oposicao'))
  assert.deepEqual(id('r3k3/8/8/8/8/8/8/QN2K3 w - - 0 1'), [])
})
test('estado do curso resiste a dados estranhos', () => {
  const s = sanitizeState({ finals: { lucena: { ok: 'x', total: 3, seen: [1, 'a', 4], best: 99, srs: { due: 5 } }, ruim: 7 } })
  assert.deepEqual(s.finals.lucena.seen, [1, 4])
  assert.equal(s.finals.lucena.best, 8)
  assert.equal(s.finals.lucena.srs!.due, 5)
  assert.ok(!s.finals.ruim)
  assert.deepEqual(sanitizeState({}).finals, {})
})
