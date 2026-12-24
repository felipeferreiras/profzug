/**
 * Confere src/lib/themes.ts contra puzzles do Lichess, que já vêm etiquetados.
 * Uso: npx tsx tools/validar_temas.ts puzzles.nd   (uma linha por puzzle: { fen, s, t })
 */
import { readFileSync } from 'node:fs'
import { themesOf, type Theme } from '../src/lib/themes.ts'
const MAP: Partial<Record<Theme, string>> = {
  garfo: 'fork', cravada: 'pin', espeto: 'skewer', ataqueDescoberto: 'discoveredAttack', xequeDuplo: 'doubleCheck', pecaSolta: 'hangingPiece', desvio: 'deflection', atracao: 'attraction',
  eliminacaoDefensor: 'capturingDefender', sacrificio: 'sacrifice', primeiraFileira: 'backRankMate', mateAbafado: 'smotheredMate', mate: 'mate', promocao: 'promotion',
}
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { fen: string; s: string[]; t: string[] })
const got = rows.map((r) => new Set(themesOf(r.fen, r.s)))
console.log(rows.length, 'puzzles')
for (const [mine, tag] of Object.entries(MAP) as [Theme, string][]) {
  let tp = 0, fp = 0, fn = 0
  rows.forEach((r, i) => {
    const a = got[i].has(mine), b = r.t.some((t) => (tag === 'mate' ? /^mate/.test(t) : tag === 'discoveredAttack' ? /^discovered/.test(t) : t === tag))
    if (a && b) tp++
    else if (a) fp++
    else if (b) fn++
  })
  console.log(mine.padEnd(20), 'acerta quando diz', Math.round((tp / Math.max(1, tp + fp)) * 100) + '%', '· encontra', Math.round((tp / Math.max(1, tp + fn)) * 100) + '%', `(${tp + fn})`)
}
