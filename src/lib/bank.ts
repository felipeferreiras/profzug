/** Banco de puzzles (Lichess, CC0). Carregado só quando uma tela precisa. */
import { useEffect, useState } from 'react'
import { getState, setState, srsReview, updatePuzzleRating, gainXp } from './store'
import { spend } from './usage'
import { THEMES, openingPt } from '../data/openings'
import type { PuzzleSpec } from '../components/PuzzlePlayer'

export interface BankPuzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[]; title?: string; hint?: string; note?: string; alt?: string[] }
let cache: BankPuzzle[] | null = null
let loading: Promise<BankPuzzle[]> | null = null
export function loadBank(): Promise<BankPuzzle[]> {
  return (loading ??= Promise.all([import('../data/banco.json'), import('../data/puzzles.json'), import('../data/banco-extra.json')]).then(([b, own, extra]) => {
    // reprovadas na conferência do motor não chegam ao aluno
    const fora = new Set(extra.default.fora as string[])
    const alt = extra.default.alt as unknown as Record<string, string[]>
    const { temas, p } = b.default as unknown as { temas: string[]; p: [string, string, string, number, number[]][] }
    cache = [
      ...(own.default as unknown as BankPuzzle[]),
      ...p.filter((x) => !fora.has(x[0])).map(([id, fen, moves, rating, t]) => ({ id: 'lb:' + id, fen, moves: moves.split(' '), rating, themes: t.map((i) => temas[i]), ...(alt[id] ? { alt: alt[id] } : {}) })),
    ]
    return cache
  }).catch((e) => {
    loading = null
    throw e
  }))
}
/** null enquanto carrega. */
export function useBank(): BankPuzzle[] | null {
  const [b, set] = useState(cache)
  useEffect(() => {
    let live = true
    if (!b) void loadBank().then((x) => live && set(x), () => {})
    return () => {
      live = false
    }
  }, [b])
  return b
}

/** Abertura da partida de onde veio cada puzzle do Lichess: id → nome em português. */
export async function loadOrigins(): Promise<Map<string, string>> {
  const { familias, p } = (await import('../data/puzzles-aberturas.json')).default as unknown as { familias: string[]; p: Record<string, number> }
  const pt = familias.map(openingPt)
  return new Map(Object.entries(p).map(([id, i]) => ['lb:' + id, pt[i]]))
}
/** Tema e abertura juntos: o puzzle precisa ter os dois. */
export const both = (bank: BankPuzzle[], from: Map<string, string>, theme: string | null, opening: string | null) =>
  bank.filter((p) => (!theme || p.themes.includes(theme)) && (!opening || from.get(p.id) === opening))
export function openingCounts(bank: BankPuzzle[], from: Map<string, string>, theme: string | null): [string, number][] {
  const n = new Map<string, number>()
  for (const p of both(bank, from, theme, null)) { const o = from.get(p.id); if (o) n.set(o, (n.get(o) ?? 0) + 1) }
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt'))
}
export const themeNames = (t: string[]) => t.map((x) => THEMES[x] ?? x).join(', ')
/** Assunto genérico não ajuda como dica. */
const VAGUE = new Set(['abertura', 'meioJogo', 'final', 'igualar'])
export function bankSpec(p: BankPuzzle, hideTheme = false): PuzzleSpec {
  const t = p.themes.filter((x) => !VAGUE.has(x))
  return { id: p.id, fen: p.fen, solution: p.moves, alt: p.alt, title: p.title, hint: p.hint ?? (t.length && !hideTheme ? `Tema: ${themeNames(t.slice(0, 2)).toLowerCase()}.` : 'Liste os xeques, as capturas e as ameaças, nessa ordem.'), note: p.note ?? (t.length ? `Tema: ${themeNames(t)}.` : undefined) }
}

/** Inéditos primeiro, perto do rating do aluno. */
export function pick(bank: BankPuzzle[], n: number, o: { themes?: string[]; exclude?: Set<string>; delta?: number } = {}): BankPuzzle[] {
  const { seen, rating } = getState().puzzle
  const want = rating + (o.delta ?? 0)
  const pool = bank.filter((p) => (!o.themes?.length || p.themes.some((t) => o.themes!.includes(t))) && !o.exclude?.has(p.id))
  const fresh = pool.filter((p) => !seen[p.id])
  const base = fresh.length >= n ? fresh : pool
  const near = base.map((p) => ({ p, d: Math.abs(p.rating - want) + Math.random() * 120 })).sort((a, b) => a.d - b.d).slice(0, Math.max(n * 3, n)).map((x) => x.p)
  return near.map((p) => [Math.random(), p] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1])
}

/** Registra o resultado: rating, temas, visto e revisão. Puzzle do banco só entra na revisão se foi errado. */
export function logPuzzle(p: BankPuzzle, ok: boolean, hint: boolean, counts = true) {
  const { puzzle, srs } = getState()
  // revisão e provas não consomem o plano
  if (counts && !srs[p.id]) spend('puzzles')
  const rating = updatePuzzleRating(puzzle.rating, p.rating, ok && !hint, puzzle.attempts)
  setState((st) => {
    st.puzzle.attempts++
    if (ok) st.puzzle.solved++
    st.puzzle.rating = rating
    st.puzzle.seen[p.id] = Date.now()
    for (const t of p.themes) {
      const v = (st.puzzle.byTheme[t] ??= { ok: 0, total: 0 })
      v.total++
      if (ok && !hint) v.ok++
    }
    if (!p.id.startsWith('lb:') || !ok || hint || st.srs[p.id]) st.srs[p.id] = srsReview(st.srs[p.id], ok ? (hint ? 1 : 2) : 0)
  })
  if (ok) gainXp(hint ? 5 : 10, 'puzzles')
}
