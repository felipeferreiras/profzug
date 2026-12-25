import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { FLOWS, FUN, STEPS, THEMES } from '../src/data/finais-temas'
import { EXAM_N, STEP_N, blank, clearMiss, closeExam, closeStep, decided, dueFinals, finalsShare, gradeMove, levelGuess, nextFinal, pick, required, stepItems, transfer, pickMixed, playList, record, reserved, shapesOf, split, stageOf, stepFor, stepStage, themeOf, themesFor, type Drill, type Link, type Drills, type FinalsCourse, type Next, type Pair } from '../src/lib/finais'
import { buildPlan } from '../src/lib/plan'
import { sanitizeState } from '../src/lib/sanitize'

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const drills = read('../src/data/finais.json') as Drills
const pairs = read('../src/data/finais-pares.json') as Record<string, Pair[]>
const motor = read('../src/data/finais-motor.json') as Record<string, 'v' | 'e' | 'd'>
const table = { ...motor, ...(read('../src/data/finais-tabela.json') as Record<string, 'v' | 'e' | 'd'>) }
const links = read('../src/data/finais-ligacoes.json') as Link[]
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
  const says: Record<string, string> = { afogamento: 'e', quadrado: 'e', oposicao: 'd', 'peao-torre': 'e', 'peca-peao': 'e', philidor: 'e', 'bispo-errado': 'e', 'bispos-opostos': 'e', bloqueados: 'd', corrida: 'e', 'bispos-iguais': 'e', 'torre-peca': 'e', 'peoes-torre': 'd', 'bispos-dois-peoes': 'e', 'dama-torre': 'e', 'material-minimo': 'e', 'oposicao-distante': 'e', vancura: 'e', 'philidor-imperfeita': 'e', fortalezas: 'e', 'torres-dois-um': 'e', 'torres-tres-dois': 'e', 'torres-quatro-tres': 'e' }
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
test('demonstrações: seta verde é lance legal de quem joga; a linha é legal e toda jogada tem explicação', () => {
  for (const t of THEMES) {
    const all = legal(t.ex.fen).map((u) => u.slice(0, 4))
    for (const s of shapesOf(t.ex.marks)) if (s.brush === 'G' && s.dest) assert.ok(all.includes(s.orig + s.dest), `${t.id}: ${s.orig}${s.dest} não é lance de agora`)
    for (const [i, [, x]] of (t.demo ?? []).entries()) assert.ok(x.length > 3, `${t.id} ${i}`)
    play(t.ex.fen, (t.demo ?? []).map((x) => x[0]))
  }
  // a posição de Lucena precisa mostrar a ponte inteira
  const l = THEMES.find((t) => t.id === 'lucena')!
  assert.equal(play(l.ex.fen, l.demo!.map((x) => x[0])).get('b4')?.type, 'r')
  assert.ok(new Chess(l.ex.fen).moves().every((m) => m !== 'Kc7'))
})
test('acima de 7 peças: o tema diz que é o motor, fica fora da prova da etapa e nunca se passa por tabela', () => {
  const men = (f: string) => f.split(' ')[0].replace(/[^a-zA-Z]/g, '').length
  const exact = read('../src/data/finais-tabela.json')
  for (const f of Object.keys(motor)) assert.ok(men(f) > 7 && !(f in exact), f)
  for (const f of Object.keys(exact)) assert.ok(men(f) <= 7, f)
  for (const t of THEMES) {
    assert.equal(!!t.motor, drills[t.id].some((d) => men(d.f) > 7), t.id)
    if (t.motor) { assert.ok(t.optional && !t.play, t.id); assert.ok(drills[t.id].every((d) => men(d.f) > 7), t.id) }
  }
  for (const s of STEPS) assert.ok(required(s).every((t) => !t.motor), s.id)
})
test('demonstrações de torres se encaixam: 3 contra 2 vira 2 contra 1, que vira Philidor; bispo e cavalo termina em mate', () => {
  const end = (id: string) => { const t = themeOf(id)!; return play(t.ex.fen, t.demo!.map((x) => x[0])) }
  const n = (c: Chess, color: 'w' | 'b') => c.board().flat().filter((x) => x?.type === 'p' && x.color === color).length
  const a = end('torres-tres-dois')
  assert.deepEqual([n(a, 'w'), n(a, 'b')], [2, 1])
  const b = end('torres-dois-um')
  assert.deepEqual([n(b, 'w'), n(b, 'b')], [1, 0])
  assert.ok(end('bispo-cavalo').isCheckmate())
})
test('ligações: a linha chega à posição anunciada, sem usar posição de prova', () => {
  const exam = new Set(Object.values(drills).flatMap((l) => l.filter((_, i) => reserved(i)).map((d) => d.f.split(' ').slice(0, 2).join(' '))))
  assert.ok(links.length >= 8)
  for (const x of links) {
    assert.ok(themeOf(x.de) && themeOf(x.para) && x.de !== x.para)
    const end = play(x.f, x.l).fen().split(' ').slice(0, 2).join(' ')
    assert.equal(end, x.fim.split(' ').slice(0, 2).join(' '), `${x.de} ${x.para}`)
    assert.ok(!exam.has(end) && !exam.has(x.f.split(' ').slice(0, 2).join(' ')), x.de)
  }
})
test('tema novo não tira o domínio de quem já tinha fechado a etapa', () => {
  const id = 'basico'
  const f = Object.fromEntries(required(STEPS.find((s) => s.id === id)!).filter((t) => !t.since).map((t) => [t.id, { ...blank(), best: 8, passed: 5, runs: Array.from({ length: 5 }, (_, i) => ['p' + i, 1] as [string, 1]) }]))
  const c = (passed: number): FinalsCourse => ({ steps: { [id]: { tries: 1, best: 10, passed, miss: [] } } })
  assert.equal(stepStage(c(1e12), id, f), 'dominada')
  assert.equal(stepStage(c(Date.UTC(2030, 0)), id, f), 'concluida')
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
  assert.equal(stageOf(f), 'passou')
  assert.deepEqual(dueFinals({ lucena: f }, now), [])
  const later = f.srs!.due + DAY
  assert.deepEqual(dueFinals({ lucena: f }, later), ['lucena'])
  const r = nextFinal({ lucena: f }, { steps: {} }, 0, later)
  assert.equal(r.kind === 'revisao' && r.theme.id, 'lucena')
  const kept = closeExam(f, 4, true, later)
  assert.equal(kept.srs!.kept, 1)
  assert.ok(kept.srs!.due - later > f.srs!.interval * DAY)
  assert.ok(closeExam(f, 3, true, later).srs!.due < later + DAY)
  assert.equal(closeExam(blank(), 4, true, now).srs, undefined)
  assert.equal(stepFor(2700).id, 'conceitos')
  assert.equal(levelGuess({ puzzle: { rating: 1200, attempts: 0 } }), 0)
  assert.equal(levelGuess({ skills: { finais: { level: 3 } }, puzzle: { rating: 1200, attempts: 0 } }), 1450)
})
test('plano do dia: revisão de final vencida entra; senão, o próximo tema', () => {
  const s = sanitizeState({ version: 1, xp: 0 })
  s.finals.lucena = { ok: 6, total: 8, seen: [], best: 6, passed: 1, srs: { ease: 2.5, interval: 1, due: 1, reps: 1, lapses: 0 } }
  assert.ok(buildPlan(s, [], 40).some((t) => t.href === '#/finais/tema/lucena/revisao'))
  // iniciante recebe final novo em 3 de cada 10 dias, não todo dia
  const days = Array.from({ length: 20 }, (_, i) => buildPlan(sanitizeState({}), [], 20, (30000 + i) * DAY).some((t) => t.href.startsWith('#/finais/')))
  assert.equal(days.filter(Boolean).length, 6)
  // a divisão de tempo entre os dois cursos vale ao longo dos dias, em qualquer plano de tempo
  for (const [rating, share] of [[900, 0.15], [1100, 0.25], [1300, 0.25], [1500, 0.35], [1700, 0.4], [1900, 0.5], [2300, 0.5]]) {
    assert.equal(finalsShare(rating), share)
    for (const min of [15, 20, 40]) {
      const l = Array.from({ length: 200 }, (_, i) => split(min, rating, 30000 + i))
      const f = l.reduce((a, x) => a + x.finals, 0), t = l.reduce((a, x) => a + x.tactics, 0)
      assert.ok(Math.abs(f / (f + t) - share) < 0.01, `${rating} ${min}: ${f / (f + t)}`)
      assert.ok(l.every((x) => x.finals + x.tactics <= min && x.tactics >= 0), `${rating} ${min}`)
    }
  }
})
test('finais do aluno levam ao tema pelo material', () => {
  const id = (f: string) => themesFor(f).map((t) => t.id)
  assert.ok(id('8/5pk1/4p3/8/3r4/1P6/5PPP/3R2K1 w - - 0 1').includes('philidor'))
  assert.deepEqual(id('8/5k2/8/3BP3/4K3/8/1b6/8 b - - 0 1'), ['bispos-opostos'])
  assert.deepEqual(id('3k4/8/2KP4/8/8/5B1b/8/8 b - - 0 1'), ['bispos-iguais'])
  assert.ok(id('8/8/4k3/8/8/4K3/4P3/8 w - - 0 1').includes('oposicao'))
  assert.deepEqual(id('r3k3/8/8/8/8/8/8/QN2K3 w - - 0 1'), [])
  assert.equal(id('R7/6k1/P7/8/8/2K5/8/5r2 b - - 0 1')[0], 'vancura')
  assert.deepEqual(id('8/8/8/4k3/8/8/8/1N2K1N1 w - - 0 1'), ['material-minimo'])
  assert.deepEqual(id('5k2/8/8/8/3n4/8/4Q3/6K1 w - - 0 1'), ['dama-peca'])
})
test('estado do curso resiste a dados estranhos', () => {
  const s = sanitizeState({ finals: { lucena: { ok: 'x', total: 3, seen: [1, 'a', 4], best: 99, srs: { due: 5 } }, ruim: 7 } })
  assert.deepEqual(s.finals.lucena.seen, [1, 4])
  assert.equal(s.finals.lucena.best, 8)
  assert.equal(s.finals.lucena.srs!.due, 5)
  assert.ok(!s.finals.ruim)
  assert.deepEqual(sanitizeState({}).finals, {})
})

const say = (n: Next) => n.kind + ':' + ('theme' in n ? n.theme.id : n.step.id)
const pass = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { ...blank(), total: 8, ok: 8, best: 8, passed: 1, srs: { ease: 2.5, interval: 9, due: 9e15, reps: 1, lapses: 0 } }]))
const shut = (n: number): FinalsCourse => ({ steps: Object.fromEntries(STEPS.slice(0, n).map((s) => [s.id, { tries: 1, best: 10, passed: 1, miss: [] }])) })
test('método: de baixo para cima, prova o que já sabe, fecha a etapa e para', () => {
  // sem rating, começa do primeiro tema
  assert.equal(say(nextFinal({}, { steps: {} }, 0)), 'tema:' + STEPS[0].themes[0].id)
  // 1500: antes da etapa do nível, prova as de baixo
  assert.equal(say(nextFinal({}, { steps: {} }, 1500)), 'sondar:mates')
  assert.equal(say(nextFinal({}, shut(3), 1500)), 'tema:lucena')
  // errou dois temas na sondagem: estuda só esses, depois refaz
  let c = closeStep({ steps: {} }, 'rei', [...Array(7).fill({ theme: 'quadrado', ok: true }), { theme: 'oposicao', ok: false }, { theme: 'oposicao', ok: false }, { theme: 'peao-torre', ok: false }])
  c = { steps: { ...shut(1).steps, ...c.steps } }
  assert.equal(c.steps.rei.passed, undefined)
  assert.equal(say(nextFinal({}, c, 1100)), 'tema:oposicao')
  c = clearMiss(c, 'oposicao')
  assert.equal(say(nextFinal({}, c, 1100)), 'tema:peao-torre')
  assert.equal(say(nextFinal({}, clearMiss(c, 'peao-torre'), 1100)), 'fechar:rei')
  // todos os temas prontos: falta a prova; o opcional não segura
  assert.equal(say(nextFinal(pass(required(STEPS[1]).map((t) => t.id)), shut(1), 1100)), 'fechar:rei')
  assert.ok(!required(STEPS.find((s) => s.id === 'mestre')!).some((t) => t.id === 'bispo-cavalo'))
  // fechou a do nível: pausa, com no máximo uma acima
  const p = nextFinal({}, shut(2), 1100)
  assert.equal(say(p), 'pausa:rei')
  assert.equal(p.kind === 'pausa' && p.up?.id, 'basico')
  assert.equal(say(nextFinal({}, { ...shut(2), ahead: 'basico' }, 1100)), 'tema:casas-chave')
  const q = nextFinal({}, { ...shut(3), ahead: 'basico' }, 1100)
  assert.equal(say(q), 'pausa:basico')
  assert.equal(q.kind === 'pausa' && q.up, undefined)
  // rating subiu: o curso reabre sozinho
  assert.equal(say(nextFinal({}, shut(2), 1250)), 'tema:casas-chave')
  assert.equal(say(nextFinal({}, shut(STEPS.length), 2500)), 'pausa:conceitos')
  assert.equal(closeStep(shut(1), 'mates', Array(10).fill({ theme: 'dama', ok: false }), 5).steps.mates.passed, 1)
})
test('prova da etapa: só posições reservadas, todos os temas, sem repetir', () => {
  for (const s of STEPS) {
    const l = stepItems(drills, s, {})
    assert.equal(l.length, STEP_N, s.id)
    assert.ok(l.every((x) => reserved(x.i)), s.id)
    assert.equal(new Set(l.map((x) => x.theme)).size, required(s).length, s.id)
    assert.equal(new Set(l.map((x) => x.theme + x.i)).size, STEP_N, s.id)
  }
})
test('pares: um detalhe muda, o resultado muda, e nada da prova aparece', () => {
  const ids = THEMES.map((t) => t.id)
  assert.deepEqual(Object.keys(pairs).sort(), [...ids].sort())
  for (const [id, l] of Object.entries(pairs)) {
    assert.ok(l.length >= 6, `${id} ${l.length}`)
    const exam = new Set(drills[id].filter((_, i) => reserved(i)).map((d) => d.f))
    for (const p of l) {
      assert.notEqual(p.a.r, p.b.r, id)
      for (const x of [p.a, p.b]) { play(x.f, x.l); assert.ok(!exam.has(x.f), id) }
      const [a, b] = [p.a.f.split(' '), p.b.f.split(' ')]
      if (p.w === 'vez') { assert.equal(a[0], b[0]); assert.notEqual(a[1], b[1]) } else {
        const c = new Chess(p.a.f)
        const pc = c.get(p.w.slice(1, 3) as never)!
        assert.equal(a[1], b[1])
        assert.equal(pc.color === 'w' ? pc.type.toUpperCase() : pc.type, p.w[0])
        c.remove(p.w.slice(1, 3) as never)
        c.put(pc, p.w.slice(3, 5) as never)
        assert.equal(c.fen().split(' ')[0], b[0], id)
      }
    }
  }
})
test('fluxo e prazer: resultado conferido na tabela, como diz o texto', () => {
  const word = { v: 'Ganho', e: 'Empate', d: 'Perdido' }
  for (const f of FLOWS) for (const s of f.steps) assert.ok(s.text.startsWith(word[table[s.fen]]) || s.text.toLowerCase().includes(word[table[s.fen]].toLowerCase()), s.fen)
  assert.deepEqual(FUN.map((x) => table[x.fen]), ['v', 'e', 'v', 'e'])
})
test('transferência: escorregões antes e depois da prova', () => {
  const real = { a: { n: 5, slips: 2, themes: ['lucena'], date: 10 }, b: { n: 5, slips: 0, themes: ['lucena', 'philidor'], date: 30 }, c: { n: 0, slips: 0, themes: ['lucena'], date: 40 } }
  const t = transfer(real, { lucena: { ...blank(), passed: 20 } })
  const l = t.find((x) => x.theme.id === 'lucena')!
  assert.deepEqual([l.before, l.after], [{ games: 1, slips: 2, n: 5, rate: 40 }, { games: 1, slips: 0, n: 5, rate: 0 }])
  assert.equal(t.find((x) => x.theme.id === 'philidor')!.after, null)
})
test('nível informado vale mais; rating de puzzles do Lichess não conta', () => {
  const base = { puzzle: { rating: 1200, attempts: 0 } }
  assert.equal(levelGuess({ ...base, finalsCourse: { level: 1500 }, skills: { finais: { level: 1 } } }), 1500)
  assert.equal(levelGuess({ ...base, profile: { report: { ratings: [{ rating: 2300, tc: 'puzzle' }, { rating: 1400, tc: 'blitz' }] } } }), 1400)
})
