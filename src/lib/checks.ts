/** Conferência humana dos diagnósticos: uma amostra equilibrada de rótulos para alguém dizer se estão certos. */
import { spots, type Spot } from './coach'
import { labelInfo, labelsOf } from './evidence'
import { wilson } from './stats'
import type { GameRecord } from './record'

export type Verdict = 'certo' | 'errado' | 'duvida'
export interface Check { v: Verdict; l: string; n: string; at: number }
export interface Claim { id: string; label: string; spot: Spot }

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
/** Mesma amostra enquanto as partidas forem as mesmas: um de cada rótulo por vez, para os raros também entrarem. */
export function sample(recs: GameRecord[], n = 30): Claim[] {
  const by = new Map<string, Claim[]>()
  for (const spot of spots(recs)) for (const label of labelsOf(spot)) {
    const c = { id: `${spot.game.key}:${spot.move.ply}:${label}`, label, spot }
    by.set(label, [...(by.get(label) ?? []), c])
  }
  const rows = [...by.values()].map((l) => l.sort((a, b) => hash(a.id) - hash(b.id))).sort((a, b) => hash(a[0].label) - hash(b[0].label))
  const out: Claim[] = []
  for (let k = 0; out.length < n && rows.some((r) => r[k]); k++) for (const r of rows) if (r[k] && out.length < n) out.push(r[k])
  return out
}
export interface Precision { label: string; name: string; ok: number; bad: number; doubt: number; lo: number; hi: number }
/** Dúvida não entra na conta de acerto. */
export function precision(checks: Record<string, Check>): Precision[] {
  const m = new Map<string, Precision>()
  for (const c of Object.values(checks)) {
    const p = m.get(c.l) ?? { label: c.l, name: labelInfo(c.l).label, ok: 0, bad: 0, doubt: 0, lo: 0, hi: 100 }
    p[c.v === 'certo' ? 'ok' : c.v === 'errado' ? 'bad' : 'doubt']++
    m.set(c.l, p)
  }
  return [...m.values()].map((p) => {
    const [lo, hi] = wilson(p.ok, p.ok + p.bad)
    return { ...p, lo, hi }
  }).sort((a, b) => b.bad - a.bad || b.ok - a.ok)
}
