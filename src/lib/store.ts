/**
 * Estado do aluno (MVP: localStorage). Em produção: Postgres via API (ver docs/ARQUITETURA.md).
 */
import { useSyncExternalStore } from 'react'
import { sanitizeState, readBackup, writeBackup, restore } from './sanitize'
import { loadRecords, replaceRecords, clearRecords } from './memory'

export interface SrsItem {
  ease: number
  interval: number // dias
  due: number // timestamp
  reps: number
  lapses: number
}
export interface OwnPuzzle {
  id: string
  fen: string
  best: string // uci
  played: string // san jogado na partida
  bestSan: string
  loss: number
  gameUrl?: string
  opening?: string
  phase: string
  date: number
}
/** Uma sessão de treino de um padrão de erro. */
export interface TrainLog {
  p: string
  at: number
  ok: number
  total: number
}
/** Um teste de cálculo: acertos em cada etapa. */
export interface CalcLog {
  at: number
  n: number
  ver: number
  calcular: number
  avaliar: number
}
export interface Mission {
  id: string
  label: string
  target: number
  progress: number
  xp: number
  kind: 'puzzles' | 'review' | 'endgame' | 'lesson' | 'study'
}
export interface StudyRef {
  id: string
  title: string
  pgn: string
  author: string
  updated: number
  video?: string
  tags: string[]
}
export interface State {
  version: 1
  name: string
  xp: number
  streak: { days: number; last: string }
  activity: Record<string, number> // AAAA-MM-DD → xp do dia
  missions: { day: string; list: Mission[] }
  puzzle: { rating: number; attempts: number; solved: number; byTheme: Record<string, { ok: number; total: number }>; seen: Record<string, number>; best: { rush: number } }
  /** Treino "Penduradas": seen guarda a data, negativa se errou. */
  hang: { level: number; ok: number; total: number; best: number; seen: Record<string, number> }
  srs: Record<string, SrsItem>
  own: OwnPuzzle[]
  endgames: Record<string, { done: boolean; tries: number }>
  lessons: Record<string, { done: boolean; score: number }>
  studies: StudyRef[]
  studyProgress: Record<string, number> // capítulos vistos
  repertoire: Record<string, SrsItem>
  profile: { chesscom: string; lichess: string; report?: unknown; scannedAt?: number }
  /** Treinador: sessões por padrão de erro e testes de cálculo. */
  training: TrainLog[]
  calc: CalcLog[]
  /** De qual perfil de divulgação o aluno veio (?canal=). */
  origin: { first?: { id: string; at: string }; last?: { id: string; at: string }; visits: Record<string, number> }
  settings: { sound: boolean; coords: boolean; boardTheme: 'verde' | 'madeira' | 'azul'; lichessToken?: string; pieceAnim: boolean; proxy?: string }
}

const KEY = 'fortaleza-v1'
const OLD_KEY = 'zug-fortaleza-v1'
export const today = () => new Date().toISOString().slice(0, 10)

const DEFAULT: State = {
  version: 1,
  name: '',
  xp: 0,
  streak: { days: 0, last: '' },
  activity: {},
  missions: { day: '', list: [] },
  puzzle: { rating: 1200, attempts: 0, solved: 0, byTheme: {}, seen: {}, best: { rush: 0 } },
  hang: { level: 1, ok: 0, total: 0, best: 0, seen: {} },
  srs: {},
  own: [],
  endgames: {},
  lessons: {},
  studies: [],
  studyProgress: {},
  repertoire: {},
  profile: { chesscom: '', lichess: '' },
  training: [],
  calc: [],
  origin: { visits: {} },
  settings: { sound: true, coords: true, boardTheme: 'verde', pieceAnim: true },
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)
    if (!raw) return structuredClone(DEFAULT)
    return sanitizeState(JSON.parse(raw))
  } catch {
    return structuredClone(DEFAULT)
  }
}

let state: State = load()
const subs = new Set<() => void>()
let saveTimer = 0

export function getState() {
  return state
}
export function setState(fn: (s: State) => void) {
  const next = structuredClone(state)
  fn(next)
  state = next
  subs.forEach((f) => f())
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* cota cheia: ignora */
    }
  }, 200)
}
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => sel(state),
  )
}
/** Apaga tudo o que o app guarda neste navegador, inclusive dados da versão antiga e da aba. */
export function resetAll() {
  clearTimeout(saveTimer) // senão uma gravação pendente traria os dados de volta
  for (const k of [KEY, OLD_KEY]) localStorage.removeItem(k)
  for (const k of ['fx-analise', 'li-pkce']) sessionStorage.removeItem(k)
  state = structuredClone(DEFAULT)
  subs.forEach((f) => f())
  void clearRecords()
}
export async function exportBackup(): Promise<string> {
  return writeBackup(state, await loadRecords())
}
/** Lança erro com mensagem para o aluno se o arquivo não servir; nesse caso nada muda. */
export function importBackup(json: string) {
  const file = readBackup(json)
  const s = restore(state, file.state)
  setState((st) => Object.assign(st, s))
  // arquivo antigo, sem partidas: mantém as que já estão aqui
  if (file.records) void replaceRecords(file.records)
}

/* ───────────── níveis e XP ───────────── */
export const LEVELS = [
  { xp: 0, name: 'Potro', icon: 'wN' },
  { xp: 150, name: 'Peão aplicado', icon: 'wP' },
  { xp: 500, name: 'Cavaleiro', icon: 'wN' },
  { xp: 1200, name: 'Bispo estrategista', icon: 'wB' },
  { xp: 2500, name: 'Torre de aço', icon: 'wR' },
  { xp: 5000, name: 'Dama tática', icon: 'wQ' },
  { xp: 9000, name: 'Rei da Fortaleza', icon: 'wK' },
  { xp: 15000, name: 'Lenda da Fortaleza', icon: 'wK' },
]
export function levelOf(xp: number) {
  let i = 0
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++
  const cur = LEVELS[i]
  const next = LEVELS[i + 1]
  return { index: i, ...cur, next, progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1 }
}

export function gainXp(amount: number, kind?: Mission['kind']) {
  setState((s) => {
    s.xp += amount
    const d = today()
    s.activity[d] = (s.activity[d] ?? 0) + amount
    // ofensiva (streak)
    if (s.streak.last !== d) {
      const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
      s.streak.days = s.streak.last === y ? s.streak.days + 1 : 1
      s.streak.last = d
    }
    if (kind && s.missions.day === d) {
      for (const m of s.missions.list) if (m.kind === kind && m.progress < m.target) {
        m.progress++
        if (m.progress === m.target) s.xp += m.xp
      }
    }
  })
}

export function ensureMissions() {
  const d = today()
  if (state.missions.day === d) return
  const pool: Omit<Mission, 'progress'>[] = [
    { id: 'p5', label: 'Resolva 5 puzzles', target: 5, xp: 40, kind: 'puzzles' },
    { id: 'p10', label: 'Resolva 10 puzzles', target: 10, xp: 70, kind: 'puzzles' },
    { id: 'rv', label: 'Revise 1 partida com o motor', target: 1, xp: 50, kind: 'review' },
    { id: 'eg', label: 'Complete 1 final teórico', target: 1, xp: 50, kind: 'endgame' },
    { id: 'ls', label: 'Faça 1 lição de estratégia', target: 1, xp: 40, kind: 'lesson' },
    { id: 'st', label: 'Estude 1 capítulo', target: 1, xp: 30, kind: 'study' },
  ]
  // sorteio determinístico pelo dia
  const seed = [...d].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)
  const pick = [pool[seed % 2], pool[2 + (seed % 2)], pool[4 + ((seed >> 2) % 2)]]
  setState((s) => {
    s.missions = { day: d, list: pick.map((m) => ({ ...m, progress: 0 })) }
  })
}

/* ───────────── repetição espaçada (SM-2 simplificado) ───────────── */
export function srsReview(item: SrsItem | undefined, quality: 0 | 1 | 2 | 3): SrsItem {
  // quality: 0 = errou, 1 = difícil, 2 = bom, 3 = fácil
  const it: SrsItem = item ? { ...item } : { ease: 2.5, interval: 0, due: 0, reps: 0, lapses: 0 }
  if (quality === 0) {
    it.reps = 0
    it.lapses++
    it.interval = 0.0007 // ~1 min: volta ainda nesta sessão
    it.ease = Math.max(1.3, it.ease - 0.2)
  } else {
    it.reps++
    it.interval = it.reps === 1 ? 1 : it.reps === 2 ? 3 : Math.round(it.interval * it.ease * (quality === 1 ? 0.8 : quality === 3 ? 1.3 : 1))
    it.ease = Math.max(1.3, it.ease + (quality === 3 ? 0.15 : quality === 1 ? -0.15 : 0))
  }
  it.due = Date.now() + it.interval * 864e5
  return it
}
export function dueItems(map: Record<string, SrsItem>): string[] {
  const now = Date.now()
  return Object.entries(map)
    .filter(([, v]) => v.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([k]) => k)
}

/* ───────────── rating de puzzles (Elo com K adaptativo) ───────────── */
export function updatePuzzleRating(user: number, puzzle: number, win: boolean, attempts: number): number {
  const k = attempts < 20 ? 40 : attempts < 100 ? 24 : 16
  const exp = 1 / (1 + 10 ** ((puzzle - user) / 400))
  return Math.round(user + k * ((win ? 1 : 0) - exp))
}
