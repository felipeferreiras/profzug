/** Toca uma linha no tabuleiro, um lance por vez. Com movimento reduzido ela não anda sozinha: o aluno avança. */
import { useEffect, useMemo, useState } from 'react'
import { playUci, safeChess, sanPt } from './chessutil'
import { BEAT, calm } from './movimento'
import { sfxForSan } from './sound'

export interface Beat { fen: string; last: [string, string] | null; san: string }
export function beats(fen: string, moves: string[]): Beat[] {
  const ch = safeChess(fen)
  const out: Beat[] = [{ fen, last: null, san: '' }]
  for (const u of moves) {
    const m = playUci(ch, u)
    if (!m) break
    const [, side, , , , n] = out[out.length - 1].fen.split(' ')
    out.push({ fen: ch.fen(), last: [m.from, m.to], san: `${n}${side === 'w' ? '.' : '…'} ${sanPt(m.san)}` })
  }
  return out
}
export interface Sequence { cur: Beat | null; at: number; n: number; auto: boolean; list: Beat[]; play: (fen: string, moves: string[]) => void; go: (i: number) => void; replay: () => void; stop: () => void }
export function useSequence(): Sequence {
  const [s, set] = useState<{ list: Beat[]; at: number; auto: boolean } | null>(null)
  const n = s ? s.list.length - 1 : 0
  useEffect(() => {
    if (!s?.auto || s.at >= n) return
    const t = setTimeout(() => {
      sfxForSan(s.list[s.at + 1].san)
      set({ ...s, at: s.at + 1, auto: s.at + 1 < n })
    }, s.at ? BEAT : BEAT / 2)
    return () => clearTimeout(t)
  }, [s, n])
  const act = useMemo(() => ({
    play: (fen: string, moves: string[]) => set({ list: beats(fen, moves), at: 0, auto: !calm() }),
    go: (i: number) => set((x) => {
      if (!x) return x
      const at = Math.max(0, Math.min(x.list.length - 1, i))
      return { ...x, at, auto: false }
    }),
    replay: () => set((x) => x && { ...x, at: 0, auto: !calm() }),
    stop: () => set(null),
  }), [])
  return { cur: s && s.list[s.at], at: s?.at ?? 0, n, auto: !!s?.auto && s.at < n, list: s?.list ?? [], ...act }
}
