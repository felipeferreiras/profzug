/** Onde os pontos se perdem, em até três linhas: o resumo do Raio-X para quem acabou de chegar. */
import { Chess } from 'chess.js'
import { openingHref } from './nav'
import type { NGame, Report } from './profile'

export interface Perda { t: string; d: string; href: string }
export function perdas(r: Report): Perda[] {
  const out: Perda[] = []
  const l = r.wdl.l
  const pior = r.openings.filter((o) => o.games >= 4 && o.score < 45 && o.family !== 'Desconhecida').sort((a, b) => a.score - b.score)[0]
  if (pior) out.push({ t: pior.family, d: `${pior.score}% dos pontos em ${pior.games} partidas de ${pior.color === 'w' ? 'brancas' : 'pretas'}`, href: openingHref(pior.color, pior.family) })
  if (l >= 5 && r.shortLosses / l >= 0.25) out.push({ t: 'Derrotas rápidas', d: `${r.shortLosses} de ${l} derrotas em até 25 lances`, href: '#/taticas/tema/abertura' })
  if (l >= 5 && r.timeTrouble.lossesOnTime / l >= 0.2) out.push({ t: 'Relógio', d: `${r.timeTrouble.lossesOnTime} de ${l} derrotas por tempo`, href: '#/taticas/corrida' })
  const { w, b } = r.byColor
  if (w.n >= 10 && b.n >= 10 && Math.abs(w.score - b.score) > 8) { const [x, y, c, o] = w.score < b.score ? [w, b, 'brancas', 'pretas'] : [b, w, 'pretas', 'brancas']; out.push({ t: `Jogar de ${c}`, d: `${x.score}% dos pontos, contra ${y.score}% de ${o}`, href: '#/aberturas' }) }
  // as notas mais baixas completam a lista, sem repetir a abertura
  for (const p of r.plan) { const m = /^([^:]+): nota (\d+)/.exec(p.why); if (m && m[1] !== 'Abertura' && !out.some((x) => x.href === p.route)) out.push({ t: m[1], d: `Nota ${m[2]} de 100 nas suas partidas`, href: p.route }) }
  return out.slice(0, 3)
}
/** A derrota mais recente e a posição em que ela acabou. */
export function ultimaDerrota(r: Report): { g: NGame; fen: string; last: [string, string] | null } | null {
  const g = [...r.games].sort((a, b) => b.date - a.date).find((x) => x.result === 'loss' && x.moves.length > 0)
  if (!g) return null
  const ch = new Chess()
  let last: [string, string] | null = null
  try { for (const m of g.moves) { const x = ch.move(m); last = [x.from, x.to] } } catch { /* lance ilegível: fica a última posição boa */ }
  return { g, fen: ch.fen(), last }
}
