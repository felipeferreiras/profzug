/** Baixar o perfil e analisar partidas: usado pelo Raio-X e pelo Treinador. */
import { useSyncExternalStore } from 'react'
import { fetchChessCom, fetchLichess, buildReport, diagnose, type NGame, type Report, type TimeClass } from './profile'
import { left, limitsOf, spend } from './usage'
import { PHASE_MOVES } from './evidencia'
import { demoGames } from '../data/demo'
import { getState, setState, setDemo, isDemo, gainXp, type OwnPuzzle } from './store'
import { recordGame, keyOf, bestSan, ERR, type GameRecord } from './record'
import { loadRecords, saveRecord } from './memory'
import { sanPt } from './chessutil'
import { moveAccuracy } from './review'

export async function scanProfile(who: 'demo' | { chesscom: string; lichess: string }, push: (m: string) => void, tc?: TimeClass) {
  const demo = who === 'demo'
  setDemo(demo)
  const lim = limitsOf(getState())
  if (!lim.tempo) tc = undefined
  const failed: string[] = []
  const cc = demo ? '' : who.chesscom.trim()
  const li = demo ? '' : who.lichess.trim()
  let games: NGame[] = []
  const ratings: Report['ratings'] = []
  if (demo) {
    games = demoGames()
    ratings.push({ site: 'chesscom', tc: 'blitz', rating: games[games.length - 1].myRating, best: 1290 }, { site: 'lichess', tc: 'rapid', rating: 1420 })
  } else {
    if (!cc && !li) throw new Error('Informe ao menos um usuário.')
    if (cc) {
      try {
        const r = await fetchChessCom(cc, lim.xray, push, tc)
        games.push(...r.games)
        for (const k of ['chess_bullet', 'chess_blitz', 'chess_rapid', 'chess_daily']) {
          const st = (r.stats as Record<string, { last?: { rating: number }; best?: { rating: number } }>)[k]
          if (st?.last) ratings.push({ site: 'chesscom', tc: k.replace('chess_', ''), rating: st.last.rating, best: st.best?.rating })
        }
        push(`Chess.com: ${r.games.length} partidas`)
      } catch (e) {
        failed.push('Chess.com')
        push(`Chess.com: falhou (${(e as Error).message}). Dica: se o navegador bloqueou (CORS), configure um proxy em Configurações.`)
      }
    }
    if (li) {
      try {
        const r = await fetchLichess(li, lim.xray, push, tc)
        games.push(...r.games)
        const perfs = (r.profile.perfs ?? {}) as Record<string, { rating: number; games: number }>
        for (const k of ['bullet', 'blitz', 'rapid', 'classical', 'puzzle']) if (perfs[k]?.games) ratings.push({ site: 'lichess', tc: k, rating: perfs[k].rating })
        push(`Lichess: ${r.games.length} partidas`)
      } catch (e) {
        failed.push('Lichess')
        push(`Lichess: falhou (${(e as Error).message}).`)
      }
    }
    // um site falhou: as partidas dele da última leitura continuam valendo
    const old = getState().profile.report as Report | undefined
    if (old && games.length) for (const [name, site, user] of [['Chess.com', 'chesscom', cc], ['Lichess', 'lichess', li]] as const)
      if (failed.includes(name) && old.users[site]?.toLowerCase() === user.toLowerCase()) {
        games.push(...old.games.filter((g) => g.site === site && (!tc || g.timeClass === tc)))
        ratings.push(...old.ratings.filter((x) => x.site === site))
      }
    if (!games.length) throw new Error(tc ? 'Nenhuma partida encontrada nesse ritmo.' : 'Não consegui baixar nenhuma partida.')
    // o limite vale para a soma dos sites: ficam as mais recentes
    games = recentOnly(games, lim.xray)
  }
  push('Calculando métricas…')
  const rep = buildReport(games, demo ? { chesscom: 'demo' } : { chesscom: cc || undefined, lichess: li || undefined }, ratings)
  if (failed.length) rep.partial = failed
  addDeep(rep, recordsOf(rep, await loadRecords()))
  setState((s) => {
    s.profile = { chesscom: demo ? s.profile.chesscom : cc, lichess: demo ? s.profile.lichess : li, report: rep, scannedAt: Date.now() }
  })
}

/** Mais recentes, cada partida uma vez só. */
export const recentOnly = (games: NGame[], n: number) => [...new Map(games.map((g) => [g.site + g.id, g])).values()].sort((a, b) => a.date - b.date).slice(-n)

/** Registros do perfil aberto: não mistura outro usuário nem a demonstração. */
export function recordsOf(rep: Report | undefined, all: GameRecord[]): GameRecord[] {
  if (!rep) return []
  if (rep.users.chesscom === 'demo') return all.filter((r) => r.key.includes(':demo'))
  return all.filter((r) => !r.key.includes(':demo') && r.user === rep.users[r.site]?.toLowerCase())
}
export function pending(rep: Report | undefined, recs: GameRecord[]): NGame[] {
  if (!rep) return []
  const have = new Set(recs.map((r) => r.key))
  // da mais recente para a mais antiga, sem escolher por resultado: senão a evolução sairia distorcida
  return rep.games.filter((g) => g.moves.length >= 7 && !have.has(keyOf(g))).reverse()
}

function addDeep(rep: Report, recs: GameRecord[]) {
  if (!recs.length) return
  const my = recs.flatMap((r) => r.my)
  const phaseAcc: Record<string, number> = {}
  const errorsByPhase: Record<string, number> = {}
  const phaseMoves: Record<string, number> = {}
  const phaseGames: Record<string, number> = {}
  for (const p of ['abertura', 'meio-jogo', 'final']) {
    const l = my.filter((m) => m.phase === p)
    if (l.length) phaseAcc[p] = Math.round(l.reduce((x, m) => x + moveAccuracy(m.loss), 0) / l.length)
    errorsByPhase[p] = l.filter((m) => m.loss >= ERR).length
    phaseMoves[p] = l.length
    phaseGames[p] = recs.filter((r) => r.my.filter((m) => m.phase === p).length >= PHASE_MOVES).length
  }
  const won = recs.filter((r) => r.my.some((m) => m.wp >= 85))
  rep.deep = {
    games: recs.length, moves: my.length, phaseAcc, errorsByPhase, phaseMoves, phaseGames,
    blundersPerGame: Math.round((my.filter((m) => m.loss >= 20).length / recs.length) * 10) / 10,
    missedTactics: my.filter((m) => m.err && m.loss >= 12).length,
    conversion: { winningPositions: won.length, converted: won.filter((r) => r.result === 'win').length },
  }
  diagnose(rep)
}

/** Relatórios de versões antigas têm notas sem amostra: refaz com as partidas guardadas. */
export async function refreshReport() {
  const cur = getState().profile.report as Report | undefined
  if (!cur || cur.evidence) return
  const all = await loadRecords()
  setState((s) => {
    const rep = s.profile.report as Report | undefined
    if (!rep || rep.evidence) return
    const recs = recordsOf(rep, all)
    if (recs.length) addDeep(rep, recs)
    else { rep.deep = undefined; diagnose(rep) }
  })
}

export const ownId = (r: GameRecord, ply: number) => `${r.key}-${ply}`
export function toOwn(r: GameRecord, ply: number): OwnPuzzle | null {
  const m = r.my.find((x) => x.ply === ply)
  if (!m?.err) return null
  return { id: ownId(r, ply), fen: m.err.fen, best: m.err.best, bestSan: bestSan(m.err), played: sanPt(m.san), loss: Math.round(m.loss), gameUrl: r.url || undefined, opening: r.family, phase: m.phase, date: r.date }
}

/* ───────────── análise em andamento (continua ao trocar de página) ───────────── */
export interface Job { done: number; total: number; part: number }
let job: Job | null = null
let stop = false
const subs = new Set<() => void>()
const setJob = (j: Job | null) => {
  job = j
  subs.forEach((f) => f())
}
export const useJob = () => useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => job)
export const stopAnalysis = () => (stop = true)

function keep(rep: Report, r: GameRecord, all: GameRecord[]) {
  setState((s) => {
    const cur = s.profile.report as Report | undefined
    if (cur && cur.users.chesscom === rep.users.chesscom && cur.users.lichess === rep.users.lichess) addDeep(cur, all)
    const fresh = r.my.filter((m) => m.err && m.loss >= 12).map((m) => toOwn(r, m.ply)!)
    const ids = new Set(fresh.map((o) => o.id))
    s.own = [...s.own.filter((o) => !ids.has(o.id)), ...fresh].sort((a, b) => b.date - a.date || b.loss - a.loss).slice(0, 120)
  })
}

/** Analisa as `n` partidas mais recentes ainda sem registro. */
export async function analyseNew(n: number): Promise<{ done: number; saved: boolean; error?: string }> {
  const rep = getState().profile.report as Report | undefined
  if (job || !rep) return { done: 0, saved: true }
  const inDemo = isDemo()
  const list = pending(rep, recordsOf(rep, await loadRecords())).slice(0, Math.min(n, left('deep')))
  stop = false
  let done = 0
  let saved = true
  let error: string | undefined
  try {
    for (const g of list) {
      if (stop) break
      setJob({ done, total: list.length, part: 0 })
      const r = await recordGame(g, { onProgress: (part) => setJob({ done, total: list.length, part }) })
      // trocou entre demonstração e perfil no meio: não grava no lado errado
      if (isDemo() !== inDemo) break
      // outra aba pode ter feito a mesma partida: não cobra duas vezes
      if (r && !(await loadRecords()).some((x) => x.key === r.key)) {
        spend('deep')
        saved = (await saveRecord(r)) && saved
        // a cada partida: se a aba fechar no meio, nada do que já foi feito se perde
        keep(rep, r, recordsOf(rep, await loadRecords()))
      }
      done++
    }
  } catch (e) {
    error = (e as Error)?.message || 'o motor não abriu neste navegador'
  }
  if (done) gainXp(Math.min(60, done * 6), 'review')
  setJob(null)
  return { done, saved, error }
}
