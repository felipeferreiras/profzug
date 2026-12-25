/** Confere todo o conteúdo publicado e escreve um relatório por posição. Sai com erro se houver resposta inválida.
 *  Uso: npm run conteudo            (erros e resumo)
 *       npm run conteudo -- --tudo  (também grava relatorio-conteudo.json com uma linha por posição) */
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { hash } from '../src/lib/ciclos'
import { THEMES } from '../src/data/finais-temas'
import { reserved } from '../src/lib/finais'

const read = (f: string) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'))
export interface Row { id: string; fen: string; origem: string; licenca: string; versao: string; provas: string[]; pendente?: string; erros: string[]; avisos: string[] }

const key = (f: string) => f.split(' ').slice(0, 4).join(' ')
const load = (fen: string) => { try { return new Chess(fen) } catch { return null } }
const play = (c: Chess, u: string) => { try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) } catch { return null } }
/** Primeiro lance ilegal da linha, ou nada. */
const broken = (fen: string, line: string[]) => { const c = load(fen); if (!c) return 'FEN inválida'; for (const u of line) if (!play(c, u)) return `lance ilegal: ${u}`; return '' }

export function validate(): Row[] {
  const rows: Row[] = []
  const add = (id: string, fen: string, origem: string, licenca: string, provas: string[], line: string[], check?: (r: Row) => void, pendente?: string) => {
    const r: Row = { id, fen, origem, licenca, versao: hash([fen, ...line].join('|')).toString(36), provas, pendente, erros: [], avisos: [] }
    const bad = broken(fen, line)
    if (bad) r.erros.push(bad)
    if (!bad) check?.(r)
    rows.push(r)
  }
  const once = (group: Row[]) => { const m = new Map<string, string>(); for (const r of group) { const k = key(r.fen); if (m.has(k)) r.avisos.push(`mesma posição que ${m.get(k)}`); else m.set(k, r.id) } }
  const since = () => rows.length

  // táticas do Lichess
  const banco = read('banco.json') as { temas: string[]; p: [string, string, string, number, number[]][] }
  const extra = read('banco-extra.json') as { alt: Record<string, string[]>; fora: string[] }
  let a = since()
  for (const [id, fen, moves, rating, t] of banco.p) add('lb:' + id, fen, 'Lichess', 'CC0', ['linha legal', 'Stockfish 18'], moves.split(' '), (r) => {
    const l = moves.split(' ')
    if (l.length % 2 === 0) r.erros.push('a linha não termina com o aluno')
    if (!(rating > 300 && rating < 3300)) r.erros.push('rating fora da faixa')
    if (!t.length || t.some((i) => !banco.temas[i])) r.erros.push('tema inválido')
    for (const u of extra.alt[id] ?? []) if (u === l[0] || !play(load(fen)!, u)) r.erros.push(`solução extra inválida: ${u}`)
    const c = load(fen)!
    for (const u of l) play(c, u)
    if (t.some((i) => banco.temas[i].startsWith('mateEm')) && !c.isCheckmate()) r.erros.push('tema de mate sem mate no fim')
    if (extra.fora.includes(id)) r.avisos.push('reprovada na conferência e fora do site')
  })
  once(rows.slice(a))
  for (const id of [...Object.keys(extra.alt), ...extra.fora]) if (!banco.p.some((p) => p[0] === id)) rows[0].erros.push(`banco-extra cita ${id}, que não existe`)

  a = since()
  for (const p of read('puzzles.json') as { id: string; fen: string; moves: string[] }[]) add(p.id, p.fen, 'Fortaleza', 'própria', ['linha legal'], p.moves)
  // armadilhas: a tentação perde e há resposta boa
  for (const [i, p] of (read('armadilhas.json') as { f: string; t: string; ok: string[]; l: string[] }[]).entries()) add('armadilha:' + i, p.f, 'Lichess', 'CC0', ['linha legal', 'Stockfish 18'], [p.t, ...p.l], (r) => {
    if (!p.ok.length) r.erros.push('sem resposta boa')
    if (p.ok.includes(p.t)) r.erros.push('a tentação está entre as respostas boas')
    for (const u of p.ok) if (!play(load(p.f)!, u)) r.erros.push(`resposta ilegal: ${u}`)
  }, 'revisão humana')
  once(rows.slice(a))

  // posições do treinador
  for (const [i, p] of (read('posicoes.json') as { k: string; fen: string; uci?: string; line?: string[]; best?: string }[]).entries()) {
    // ameaça: a linha é do outro lado, como se fosse a vez dele
    const ghost = p.k === 'ameaca' || p.k === 'calma'
    const f = p.fen.split(' ')
    const fen = ghost ? [f[0], f[1] === 'w' ? 'b' : 'w', f[2], '-', '0', '1'].join(' ') : p.fen
    add(`posicao:${i}`, fen, 'Lichess', 'CC0', ['linha legal', 'Stockfish 18'], ghost ? p.line! : p.uci ? [p.uci, ...(p.line ?? [])] : (p.line ?? []), (r) => {
    if (p.best && !play(load(p.fen)!, p.best)) r.erros.push(`melhor lance ilegal: ${p.best}`)
  }, p.k === 'falso' ? 'revisão humana' : undefined)
  }
  for (const [n, l] of (read('hanging.json') as string[][]).entries()) for (const [i, f] of l.entries()) add(`solta:${n}.${i}`, f, 'Fortaleza', 'própria', ['posição legal'], [])
  for (const l of read('lessons.json') as { id: string; steps: { fen: string; accept: string[] }[] }[]) for (const [i, s] of l.steps.entries()) add(`${l.id}.${i + 1}`, s.fen, 'Fortaleza', 'própria', ['respostas legais'], [], (r) => {
    for (const m of s.accept) { const c = load(s.fen)!; try { c.move(m) } catch { r.erros.push(`resposta ilegal: ${m}`) } }
  })

  // finais: acima de 7 peças não há tabela, então a prova é o motor e a posição espera revisão humana
  const motor = new Set(THEMES.filter((t) => t.motor).map((t) => t.id))
  const from = (t: string) => [motor.has(t) ? 'Stockfish 16, duas profundidades' : 'tabela de finais']
  const wait = (t: string) => (motor.has(t) ? 'revisão humana' : undefined)
  type D = { f: string; r: string; ok: string[]; l: string[]; b?: Record<string, string[]> }
  const exam = new Map<string, string>()
  a = since()
  for (const [t, l] of Object.entries(read('finais.json') as Record<string, D[]>)) for (const [i, d] of l.entries()) {
    const id = `${t}:${i}`
    if (reserved(i)) exam.set(key(d.f), id)
    add(id, d.f, 'Fortaleza', 'própria', from(t), d.l, (r) => {
      // empate ou derrota em que nenhum lance muda o resultado: só se pergunta a avaliação
      if (!d.ok.length && d.r === 'v') r.erros.push('ganho sem lance certo')
      if (d.ok.length && d.l[0] && !d.ok.includes(d.l[0])) r.erros.push('a linha começa por um lance que não está entre os certos')
      for (const u of d.ok) if (!play(load(d.f)!, u)) r.erros.push(`resposta ilegal: ${u}`)
      for (const [u, reply] of Object.entries(d.b ?? {})) {
        if (d.ok.includes(u)) r.erros.push(`${u} está entre os certos e os errados`)
        const bad = broken(d.f, [u, ...reply])
        if (bad) r.erros.push(bad)
      }
    }, wait(t))
  }
  once(rows.slice(a))
  type P = { a: { f: string; r: string; l: string[] }; b: { f: string; r: string; l: string[] }; w: string }
  for (const [file, same] of [['finais-pares.json', false], ['finais-iguais.json', true]] as const) for (const [t, l] of Object.entries(read(file) as Record<string, P[]>)) for (const [i, p] of l.entries()) for (const s of ['a', 'b'] as const) add(`${same ? 'igual' : 'par'}:${t}:${i}${s}`, p[s].f, 'Fortaleza', 'própria', from(t), p[s].l, (r) => {
    if ((p.a.r === p.b.r) !== same) r.erros.push('resultado do par não corresponde ao tipo')
    if (exam.has(key(p[s].f))) r.erros.push(`aparece na prova: ${exam.get(key(p[s].f))}`)
  }, wait(t))
  // demonstrações lance a lance e caminhos de um tema a outro
  for (const t of THEMES) if (t.demo) add(`demo:${t.id}`, t.ex.fen, 'Fortaleza', 'própria', from(t.id), t.demo.map((x) => x[0]))
  for (const x of read('finais-ligacoes.json') as { de: string; para: string; f: string; l: string[]; fim: string }[]) add(`ligacao:${x.de}:${x.para}`, x.f, 'Fortaleza', 'própria', ['tabela de finais'], x.l, (r) => {
    const c = load(x.f)!
    for (const u of x.l) play(c, u)
    if (c.fen().split(' ').slice(0, 2).join(' ') !== x.fim.split(' ').slice(0, 2).join(' ')) r.erros.push('a linha não chega à posição anunciada')
    if (exam.has(key(x.f)) || exam.has(key(x.fim))) r.erros.push('usa posição de prova')
  })
  return rows
}

if (process.argv[1]?.endsWith('validar_conteudo.ts')) {
  const rows = validate()
  const bad = rows.filter((r) => r.erros.length)
  const by = (f: (r: Row) => string) => Object.entries(rows.reduce<Record<string, number>>((m, r) => { const k = f(r); m[k] = (m[k] ?? 0) + 1; return m }, {})).map(([k, n]) => `${k}: ${n}`).join(' | ')
  console.log(`${rows.length} posições. ${by((r) => `${r.origem} (${r.licenca})`)}`)
  console.log(`Com aviso: ${rows.filter((r) => r.avisos.length).length}. Pendentes de revisão humana: ${rows.filter((r) => r.pendente).length}. Com erro: ${bad.length}.`)
  for (const r of rows.filter((x) => x.avisos.length).slice(0, 40)) console.log(`aviso ${r.id}: ${r.avisos.join('; ')}`)
  for (const r of bad) console.error(`ERRO ${r.id} [${r.fen}]: ${r.erros.join('; ')}`)
  if (process.argv.includes('--tudo')) writeFileSync('relatorio-conteudo.json', JSON.stringify(rows, null, 1))
  if (bad.length) process.exit(1)
}
