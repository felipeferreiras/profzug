/**
 * Raio-X do jogador: coleta partidas públicas (Chess.com PubAPI + Lichess API),
 * normaliza e gera métricas/diagnóstico. Tudo roda no navegador (sem servidor).
 * Produção: usar um proxy com cache (docs/ARQUITETURA.md) — o Chess.com às vezes
 * responde sem cabeçalho CORS e aplica limite de taxa (HTTP 429).
 */
import { getState } from './store'
import { viaProxy } from './proxy'
import { openingPt } from '../data/openings'

export type Site = 'chesscom' | 'lichess'
export type Result = 'win' | 'draw' | 'loss'
export type Term = 'mate' | 'resign' | 'time' | 'agreed' | 'repetition' | 'stalemate' | 'insufficient' | 'abandon' | 'other'
export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily'

export interface NGame {
  site: Site
  id: string
  url: string
  date: number // ms
  timeClass: TimeClass
  rated: boolean
  color: 'w' | 'b'
  me: string
  opp: string
  myRating: number
  oppRating: number
  result: Result
  term: Term
  eco: string
  opening: string // nome completo (inglês do site)
  family: string // família em pt-BR
  moves: string[] // SAN
  clocks: number[] // segundos restantes após cada lance (ambos lados), se houver
  initial: number // tempo inicial (s)
  increment: number
  accuracy?: number
  oppAccuracy?: number
  blunders?: number // Lichess com análise
}

export interface FetchProgress {
  (msg: string): void
}

function proxied(url: string) {
  return viaProxy(url, getState().settings.proxy)
}

async function getJson(url: string, tries = 3): Promise<unknown> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(proxied(url))
      if (r.status === 404) throw new Error('Usuário não encontrado')
      if (r.status === 429) {
        await new Promise((res) => setTimeout(res, 1500 * (i + 1)))
        continue
      }
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return await r.json()
    } catch (e) {
      last = e
      if (e instanceof Error && e.message === 'Usuário não encontrado') throw e
      await new Promise((res) => setTimeout(res, 600 * (i + 1)))
    }
  }
  throw last instanceof Error ? last : new Error('Falha de rede')
}

/* ───────────── utilidades de PGN (só o necessário) ───────────── */
export function pgnMoves(pgn: string): { sans: string[]; clocks: number[]; tags: Record<string, string> } {
  const tags: Record<string, string> = {}
  pgn.replace(/^\[(\w+)\s+"([^"]*)"\]/gm, (_, k, v) => ((tags[k] = v), ''))
  const body = pgn.replace(/^\[.*\]\s*$/gm, '')
  const clocks: number[] = []
  const noComments = body.replace(/\{([^}]*)\}/g, (_, c: string) => {
    const m = c.match(/\[%clk\s+([\d:.]+)\]/)
    if (m) {
      const p = m[1].split(':').map(Number)
      clocks.push(p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1])
    }
    return ' '
  })
  const sans = noComments
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\$\d+/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t))
  return { sans, clocks, tags }
}

function familyOf(name: string): string {
  if (!name) return 'Desconhecida'
  const base = name.split(':')[0].trim()
  return openingPt(base)
}

/* ───────────── Chess.com ───────────── */
interface CcPlayer { username: string; rating: number; result: string; ['@id']?: string }
interface CcGame { url: string; pgn?: string; time_control: string; end_time: number; rated: boolean; time_class: string; rules: string; white: CcPlayer; black: CcPlayer; eco?: string; accuracies?: { white: number; black: number }; uuid?: string }

const CC_DRAW = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']
function ccTerm(myRes: string, oppRes: string): Term {
  const r = myRes === 'win' ? oppRes : myRes
  if (r === 'checkmated') return 'mate'
  if (r === 'resigned') return 'resign'
  if (r === 'timeout') return 'time'
  if (r === 'abandoned') return 'abandon'
  if (r === 'agreed') return 'agreed'
  if (r === 'repetition') return 'repetition'
  if (r === 'stalemate') return 'stalemate'
  if (r === 'insufficient' || r === 'timevsinsufficient') return 'insufficient'
  return 'other'
}
function ccOpening(g: CcGame, tags: Record<string, string>): { eco: string; name: string } {
  const url = g.eco || tags.ECOUrl || ''
  let name = ''
  if (url) {
    const slug = decodeURIComponent(url.split('/').pop() || '')
    const words = slug.split('-')
    const cut = words.findIndex((w) => /^\d+\.{1,3}/.test(w) || /^\d+$/.test(w))
    name = (cut > 0 ? words.slice(0, cut) : words).join(' ').replace(/\s+/g, ' ').trim()
    // "Sicilian Defense Najdorf Variation" → família antes de Variation/Attack etc.
    const m = name.match(/^(.*?(Defense|Defence|Game|Opening|Gambit|System|Attack|Countergambit))\b/)
    name = m ? m[1] + (name.length > m[1].length ? ':' + name.slice(m[1].length) : '') : name
  }
  return { eco: tags.ECO || '', name }
}

/** Com um ritmo escolhido, quantos meses de arquivo do Chess.com vale a pena abrir. */
const MONTHS_TC = 36
export async function fetchChessCom(user: string, maxGames = 150, log?: FetchProgress, tc?: TimeClass): Promise<{ games: NGame[]; profile: Record<string, unknown>; stats: Record<string, unknown> }> {
  const u = user.trim().toLowerCase()
  log?.('Chess.com: perfil…')
  const profile = (await getJson(`https://api.chess.com/pub/player/${u}`)) as Record<string, unknown>
  const stats = (await getJson(`https://api.chess.com/pub/player/${u}/stats`)) as Record<string, unknown>
  const arch = (await getJson(`https://api.chess.com/pub/player/${u}/games/archives`)) as { archives: string[] }
  // o Chess.com chama de rápida o que o Lichess divide em rápida e clássica
  const only = tc === 'classical' ? 'rapid' : tc
  const months = (arch.archives || []).slice().reverse().slice(0, tc ? MONTHS_TC : undefined)
  const games: NGame[] = []
  for (const m of months) {
    if (games.length >= maxGames) break
    log?.(`Chess.com: partidas de ${m.slice(-7)}…`)
    const data = (await getJson(m)) as { games: CcGame[] }
    const list = (data.games || []).slice().reverse()
    for (const g of list) {
      if (games.length >= maxGames) break
      if (g.rules !== 'chess' || !g.pgn || (only && g.time_class !== only)) continue
      const white = g.white.username.toLowerCase() === u
      const me = white ? g.white : g.black
      const op = white ? g.black : g.white
      const result: Result = me.result === 'win' ? 'win' : CC_DRAW.includes(me.result) ? 'draw' : 'loss'
      const { sans, clocks, tags } = pgnMoves(g.pgn)
      const op2 = ccOpening(g, tags)
      const [ini, inc] = g.time_control.includes('/') ? [86400, 0] : g.time_control.split('+').map(Number)
      games.push({
        site: 'chesscom',
        id: g.uuid || g.url,
        url: g.url,
        date: g.end_time * 1000,
        timeClass: (['bullet', 'blitz', 'rapid', 'daily'].includes(g.time_class) ? g.time_class : 'rapid') as TimeClass,
        rated: g.rated,
        color: white ? 'w' : 'b',
        me: me.username,
        opp: op.username,
        myRating: me.rating,
        oppRating: op.rating,
        result,
        term: result === 'draw' ? ccTerm(me.result, op.result) : ccTerm(me.result, op.result),
        eco: op2.eco,
        opening: op2.name,
        family: familyOf(op2.name),
        moves: sans,
        clocks,
        initial: ini || 0,
        increment: inc || 0,
        accuracy: g.accuracies ? (white ? g.accuracies.white : g.accuracies.black) : undefined,
        oppAccuracy: g.accuracies ? (white ? g.accuracies.black : g.accuracies.white) : undefined,
      })
    }
  }
  return { games, profile, stats }
}

/* ───────────── Lichess ───────────── */
interface LiPlayer { user?: { name: string; id: string }; rating?: number; analysis?: { blunder: number; mistake: number; inaccuracy: number; acpl: number; accuracy?: number } }
interface LiGame { id: string; rated: boolean; variant: string; speed: string; status: string; createdAt: number; lastMoveAt: number; players: { white: LiPlayer; black: LiPlayer }; winner?: 'white' | 'black'; opening?: { eco: string; name: string }; moves: string; clocks?: number[]; clock?: { initial: number; increment: number } }

function liTerm(status: string): Term {
  switch (status) {
    case 'mate': return 'mate'
    case 'resign': return 'resign'
    case 'outoftime': case 'timeout': return 'time'
    case 'stalemate': return 'stalemate'
    case 'draw': return 'agreed'
    case 'noStart': case 'abandoned': return 'abandon'
    default: return 'other'
  }
}

export async function fetchLichess(user: string, maxGames = 150, log?: FetchProgress, tc?: TimeClass): Promise<{ games: NGame[]; profile: Record<string, unknown> }> {
  const u = user.trim()
  log?.('Lichess: perfil…')
  const profile = (await getJson(`https://lichess.org/api/user/${encodeURIComponent(u)}`)) as Record<string, unknown>
  log?.('Lichess: baixando partidas…')
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${maxGames}&opening=true&clocks=true&evals=false&accuracy=true&moves=true&perfType=${tc ? (tc === 'daily' ? 'correspondence' : tc) : 'bullet,blitz,rapid,classical,correspondence'}`
  const headers: Record<string, string> = { Accept: 'application/x-ndjson' }
  const tok = getState().settings.lichessToken
  if (tok) headers.Authorization = 'Bearer ' + tok
  const r = await fetch(proxied(url), { headers })
  // o perfil já foi encontrado acima: aqui o 404 é da entrega de partidas, não do usuário
  if (r.status === 404) throw new Error('O Lichess encontrou o usuário, mas não entregou as partidas agora. Tente de novo mais tarde')
  if (!r.ok) throw new Error('Lichess HTTP ' + r.status)
  const text = await r.text()
  const games: NGame[] = []
  const lower = u.toLowerCase()
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let g: LiGame
    try {
      g = JSON.parse(line)
    } catch {
      continue
    }
    if (g.variant !== 'standard') continue
    const white = g.players.white.user?.id === lower || g.players.white.user?.name?.toLowerCase() === lower
    const me = white ? g.players.white : g.players.black
    const op = white ? g.players.black : g.players.white
    const result: Result = !g.winner ? 'draw' : (g.winner === 'white') === white ? 'win' : 'loss'
    const moves = (g.moves || '').split(' ').filter(Boolean)
    const tc = (g.speed === 'correspondence' ? 'daily' : g.speed) as TimeClass
    games.push({
      site: 'lichess',
      id: g.id,
      url: `https://lichess.org/${g.id}${white ? '' : '/black'}`,
      date: g.lastMoveAt || g.createdAt,
      timeClass: ['bullet', 'blitz', 'rapid', 'classical', 'daily'].includes(tc) ? tc : 'blitz',
      rated: g.rated,
      color: white ? 'w' : 'b',
      me: me.user?.name ?? u,
      opp: op.user?.name ?? 'Anônimo',
      myRating: me.rating ?? 0,
      oppRating: op.rating ?? 0,
      result,
      term: result === 'draw' && g.status === 'draw' ? 'agreed' : liTerm(g.status),
      eco: g.opening?.eco ?? '',
      opening: g.opening?.name ?? '',
      family: familyOf(g.opening?.name ?? ''),
      moves,
      clocks: (g.clocks || []).map((c) => c / 100),
      initial: g.clock?.initial ?? 0,
      increment: g.clock?.increment ?? 0,
      accuracy: me.analysis?.accuracy,
      oppAccuracy: op.analysis?.accuracy,
      blunders: me.analysis?.blunder,
    })
  }
  return { games, profile }
}

/* ───────────── Relatório ───────────── */
export interface OpeningRow { family: string; color: 'w' | 'b'; games: number; w: number; d: number; l: number; score: number; avgOpp: number; example?: string }
export interface Report {
  generatedAt: number
  users: { chesscom?: string; lichess?: string }
  ratings: { site: Site; tc: string; rating: number; best?: number }[]
  total: number
  wdl: { w: number; d: number; l: number }
  score: number
  byColor: Record<'w' | 'b', { w: number; d: number; l: number; score: number; n: number }>
  byTc: { tc: string; n: number; score: number }[]
  openings: OpeningRow[]
  firstMoves: { white: { move: string; n: number; score: number }[]; vsE4: { move: string; n: number; score: number }[]; vsD4: { move: string; n: number; score: number }[] }
  lossTerms: Record<string, number>
  winTerms: Record<string, number>
  timeTrouble: { lossesOnTime: number; pctLossesOnTime: number; lowClockLosses: number; gamesWithClock: number; avgFirst10: number; avgLater: number }
  vsStrength: { label: string; n: number; score: number }[]
  afterLoss: { n: number; score: number }
  afterWin: { n: number; score: number }
  byHour: { h: number; n: number; score: number }[]
  shortLosses: number // derrotas em ≤ 25 lances
  avgLength: number
  accuracy?: number
  ratingSeries: { tc: string; pts: { t: number; r: number }[] }[]
  skills: Record<string, number> // 0–100
  strengths: string[]
  weaknesses: string[]
  plan: { title: string; why: string; route: string; minutes: number }[]
  games: NGame[]
  deep?: DeepScan
}
export interface DeepScan {
  games: number
  moves: number
  phaseAcc: Record<string, number>
  blundersPerGame: number
  errorsByPhase: Record<string, number>
  missedTactics: number
  conversion: { winningPositions: number; converted: number }
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0)
const sc = (w: number, d: number, n: number) => (n ? Math.round(((w + d / 2) / n) * 1000) / 10 : 0)

export function buildReport(games: NGame[], users: Report['users'], ratings: Report['ratings']): Report {
  const g = games.slice().sort((a, b) => a.date - b.date)
  const wdl = { w: 0, d: 0, l: 0 }
  const byColor = { w: { w: 0, d: 0, l: 0, score: 0, n: 0 }, b: { w: 0, d: 0, l: 0, score: 0, n: 0 } }
  const tcMap = new Map<string, { n: number; w: number; d: number }>()
  const opMap = new Map<string, OpeningRow>()
  const lossTerms: Record<string, number> = {}
  const winTerms: Record<string, number> = {}
  const hours = new Map<number, { n: number; w: number; d: number }>()
  const strength = [
    { label: 'Muito mais fortes (+150)', min: 150, max: 9999 },
    { label: 'Mais fortes (+50 a +150)', min: 50, max: 150 },
    { label: 'Equivalentes (±50)', min: -50, max: 50 },
    { label: 'Mais fracos (−50 a −150)', min: -150, max: -50 },
    { label: 'Muito mais fracos (−150)', min: -9999, max: -150 },
  ].map((s) => ({ ...s, n: 0, w: 0, d: 0 }))
  const fm = { white: new Map<string, { n: number; w: number; d: number }>(), vsE4: new Map<string, { n: number; w: number; d: number }>(), vsD4: new Map<string, { n: number; w: number; d: number }>() }
  const add = (m: Map<string, { n: number; w: number; d: number }>, k: string, r: Result) => {
    const v = m.get(k) ?? { n: 0, w: 0, d: 0 }
    v.n++
    if (r === 'win') v.w++
    if (r === 'draw') v.d++
    m.set(k, v)
  }
  let afterLoss = { n: 0, w: 0, d: 0 }, afterWin = { n: 0, w: 0, d: 0 }
  let prev: NGame | null = null
  let lossesOnTime = 0, lowClockLosses = 0, gamesWithClock = 0
  let sumFirst = 0, nFirst = 0, sumLater = 0, nLater = 0
  let shortLosses = 0, totalLen = 0, accSum = 0, accN = 0
  for (const x of g) {
    wdl[x.result === 'win' ? 'w' : x.result === 'draw' ? 'd' : 'l']++
    const c = byColor[x.color]
    c.n++
    c[x.result === 'win' ? 'w' : x.result === 'draw' ? 'd' : 'l']++
    const t = tcMap.get(x.timeClass) ?? { n: 0, w: 0, d: 0 }
    t.n++
    if (x.result === 'win') t.w++
    if (x.result === 'draw') t.d++
    tcMap.set(x.timeClass, t)
    const key = x.color + '|' + x.family
    const o = opMap.get(key) ?? { family: x.family, color: x.color, games: 0, w: 0, d: 0, l: 0, score: 0, avgOpp: 0, example: x.url }
    o.games++
    o[x.result === 'win' ? 'w' : x.result === 'draw' ? 'd' : 'l']++
    o.avgOpp += x.oppRating
    opMap.set(key, o)
    if (x.result === 'loss') lossTerms[x.term] = (lossTerms[x.term] ?? 0) + 1
    if (x.result === 'win') winTerms[x.term] = (winTerms[x.term] ?? 0) + 1
    const h = new Date(x.date).getHours()
    const hv = hours.get(h) ?? { n: 0, w: 0, d: 0 }
    hv.n++
    if (x.result === 'win') hv.w++
    if (x.result === 'draw') hv.d++
    hours.set(h, hv)
    const diff = x.oppRating - x.myRating
    const s = strength.find((s) => diff >= s.min && diff < s.max)
    if (s) {
      s.n++
      if (x.result === 'win') s.w++
      if (x.result === 'draw') s.d++
    }
    if (x.color === 'w' && x.moves[0]) add(fm.white, x.moves[0], x.result)
    if (x.color === 'b' && x.moves[0] === 'e4' && x.moves[1]) add(fm.vsE4, x.moves[1], x.result)
    if (x.color === 'b' && x.moves[0] === 'd4' && x.moves[1]) add(fm.vsD4, x.moves[1], x.result)
    if (prev && x.date - prev.date < 3 * 3600e3) {
      const tgt = prev.result === 'loss' ? afterLoss : prev.result === 'win' ? afterWin : null
      if (tgt) {
        tgt.n++
        if (x.result === 'win') tgt.w++
        if (x.result === 'draw') tgt.d++
      }
    }
    prev = x
    if (x.result === 'loss' && x.term === 'time') lossesOnTime++
    if (x.clocks.length > 4 && x.initial > 0 && x.timeClass !== 'daily') {
      gamesWithClock++
      const mine = x.clocks.filter((_, i) => (i % 2 === 0) === (x.color === 'w'))
      const last = mine[mine.length - 1]
      if (x.result === 'loss' && last !== undefined && last < x.initial * 0.1) lowClockLosses++
      let prevT = x.initial
      mine.forEach((tm, i) => {
        const used = Math.max(0, prevT - tm + x.increment)
        prevT = tm
        if (i < 10) {
          sumFirst += used
          nFirst++
        } else {
          sumLater += used
          nLater++
        }
      })
    }
    const fullMoves = Math.ceil(x.moves.length / 2)
    totalLen += fullMoves
    if (x.result === 'loss' && fullMoves <= 25 && x.term !== 'time') shortLosses++
    if (x.accuracy) {
      accSum += x.accuracy
      accN++
    }
  }
  for (const c of Object.values(byColor)) c.score = sc(c.w, c.d, c.n)
  const openings = [...opMap.values()].map((o) => ({ ...o, score: sc(o.w, o.d, o.games), avgOpp: Math.round(o.avgOpp / o.games) })).sort((a, b) => b.games - a.games)
  const toList = (m: Map<string, { n: number; w: number; d: number }>) => [...m.entries()].map(([move, v]) => ({ move, n: v.n, score: sc(v.w, v.d, v.n) })).sort((a, b) => b.n - a.n).slice(0, 5)
  const total = g.length
  // séries de rating
  const series = new Map<string, { t: number; r: number }[]>()
  for (const x of g) if (x.rated && x.myRating) {
    const k = (x.site === 'chesscom' ? 'Chess.com ' : 'Lichess ') + x.timeClass
    const a = series.get(k) ?? []
    a.push({ t: x.date, r: x.myRating })
    series.set(k, a)
  }
  const report: Report = {
    generatedAt: Date.now(),
    users,
    ratings,
    total,
    wdl,
    score: sc(wdl.w, wdl.d, total),
    byColor,
    byTc: [...tcMap.entries()].map(([tc, v]) => ({ tc, n: v.n, score: sc(v.w, v.d, v.n) })).sort((a, b) => b.n - a.n),
    openings,
    firstMoves: { white: toList(fm.white), vsE4: toList(fm.vsE4), vsD4: toList(fm.vsD4) },
    lossTerms,
    winTerms,
    timeTrouble: {
      lossesOnTime,
      pctLossesOnTime: pct(lossesOnTime, wdl.l),
      lowClockLosses,
      gamesWithClock,
      avgFirst10: nFirst ? Math.round((sumFirst / nFirst) * 10) / 10 : 0,
      avgLater: nLater ? Math.round((sumLater / nLater) * 10) / 10 : 0,
    },
    vsStrength: strength.map((s) => ({ label: s.label, n: s.n, score: sc(s.w, s.d, s.n) })),
    afterLoss: { n: afterLoss.n, score: sc(afterLoss.w, afterLoss.d, afterLoss.n) },
    afterWin: { n: afterWin.n, score: sc(afterWin.w, afterWin.d, afterWin.n) },
    byHour: [...hours.entries()].map(([h, v]) => ({ h, n: v.n, score: sc(v.w, v.d, v.n) })).sort((a, b) => a.h - b.h),
    shortLosses,
    avgLength: total ? Math.round(totalLen / total) : 0,
    accuracy: accN ? Math.round((accSum / accN) * 10) / 10 : undefined,
    ratingSeries: [...series.entries()].map(([tc, pts]) => ({ tc, pts })).sort((a, b) => b.pts.length - a.pts.length),
    skills: {},
    strengths: [],
    weaknesses: [],
    plan: [],
    games: g,
  }
  diagnose(report)
  return report
}

/** Habilidades 0–100 e diagnóstico em linguagem direta. */
export function diagnose(r: Report) {
  const clamp = (v: number) => Math.max(5, Math.min(98, Math.round(v)))
  const losses = r.wdl.l || 1
  const timeLossPct = r.timeTrouble.pctLossesOnTime
  const shortPct = pct(r.shortLosses, losses)
  const longGames = r.games.filter((g) => g.moves.length > 80)
  const longScore = sc(longGames.filter((g) => g.result === 'win').length, longGames.filter((g) => g.result === 'draw').length, longGames.length)
  const deep = r.deep
  const skills: Record<string, number> = {
    Abertura: clamp(deep?.phaseAcc.abertura ?? 90 - shortPct * 0.6),
    Tática: clamp(deep ? 100 - deep.blundersPerGame * 22 : r.accuracy ? r.accuracy : 60 - pct(r.lossTerms.mate ?? 0, losses) * 0.3 + (r.score - 50) * 0.4),
    'Meio-jogo': clamp(deep?.phaseAcc['meio-jogo'] ?? 50 + (r.score - 50) * 0.8),
    Finais: clamp(deep?.phaseAcc.final ?? (longGames.length >= 3 ? longScore : 50)),
    Relógio: clamp(100 - timeLossPct * 1.6 - pct(r.timeTrouble.lowClockLosses, losses) * 0.4),
    Resiliência: clamp(50 + (r.afterLoss.n >= 5 ? (r.afterLoss.score - r.score) * 1.5 : 0) + ((r.vsStrength[0].n + r.vsStrength[1].n ? (r.vsStrength[0].score * r.vsStrength[0].n + r.vsStrength[1].score * r.vsStrength[1].n) / (r.vsStrength[0].n + r.vsStrength[1].n) : 30) - 30) / 2),
  }
  r.skills = skills
  const S: string[] = []
  const W: string[] = []
  const plan: Report['plan'] = []
  const sorted = Object.entries(skills).sort((a, b) => b[1] - a[1])
  const bestOp = r.openings.filter((o) => o.games >= 4).sort((a, b) => b.score - a.score)[0]
  const worstOp = r.openings.filter((o) => o.games >= 4).sort((a, b) => a.score - b.score)[0]
  if (bestOp && bestOp.score >= 55) S.push(`Sua arma: ${bestOp.family} de ${bestOp.color === 'w' ? 'brancas' : 'pretas'} (${bestOp.score}% em ${bestOp.games} partidas).`)
  if (r.byColor.w.score - r.byColor.b.score > 8) W.push(`Você rende bem menos de pretas (${r.byColor.b.score}% contra ${r.byColor.w.score}% de brancas).`)
  else if (r.byColor.b.score - r.byColor.w.score > 8) W.push(`Curioso: de brancas você rende menos (${r.byColor.w.score}%) do que de pretas (${r.byColor.b.score}%).`)
  if (worstOp && worstOp.score < 45) {
    W.push(`${worstOp.family} de ${worstOp.color === 'w' ? 'brancas' : 'pretas'} está te custando pontos: ${worstOp.score}% em ${worstOp.games} jogos.`)
    plan.push({ title: `Conserte a ${worstOp.family}`, why: `Seu pior resultado frequente (${worstOp.score}%).`, route: '#/estudos', minutes: 20 })
  }
  if (timeLossPct >= 20) {
    W.push(`${timeLossPct}% das suas derrotas são no relógio.`)
    plan.push({ title: 'Corrida de puzzles (3 min)', why: 'Velocidade de cálculo para não afundar no tempo.', route: '#/taticas/corrida', minutes: 10 })
  } else if (r.timeTrouble.gamesWithClock > 5) S.push('Você administra bem o relógio — raramente perde por tempo.')
  if (shortPct >= 25) {
    W.push(`${shortPct}% das derrotas acontecem em até 25 lances: problema de abertura/tática inicial.`)
    plan.push({ title: 'Armadilhas e princípios de abertura', why: 'Muitas derrotas curtas.', route: '#/estudos', minutes: 15 })
  }
  if (r.afterLoss.n >= 5 && r.afterLoss.score < r.score - 6) {
    W.push(`Tilt detectado: depois de uma derrota seu aproveitamento cai para ${r.afterLoss.score}% (média ${r.score}%).`)
    plan.push({ title: 'Regra das duas derrotas: perdeu 2 seguidas, pare 10 minutos', why: 'Seu desempenho cai após derrotas.', route: '#/perfil', minutes: 0 })
  }
  if (r.vsStrength[0].n >= 3 && r.vsStrength[0].score >= 35) S.push(`Você incomoda os mais fortes: ${r.vsStrength[0].score}% contra +150 de rating.`)
  if (r.vsStrength[4].n >= 3 && r.vsStrength[4].score < 70) W.push(`Contra bem mais fracos você faz só ${r.vsStrength[4].score}% — falta converter vantagem.`)
  for (const [k, v] of sorted.slice(0, 2)) if (v >= 60) S.push(`${k} é um ponto forte (nota ${v}).`)
  const weakest = sorted[sorted.length - 1]
  const second = sorted[sorted.length - 2]
  const routeFor: Record<string, string> = { Abertura: '#/estudos', Tática: '#/taticas', 'Meio-jogo': '#/estrategia', Finais: '#/finais', Relógio: '#/taticas/corrida', Resiliência: '#/taticas' }
  for (const [k, v] of [weakest, second]) {
    W.push(`${k} é o seu calcanhar de Aquiles (nota ${v}).`)
    plan.push({ title: `Treino de ${k.toLowerCase()}`, why: `Habilidade mais baixa do seu radar (${v}).`, route: routeFor[k], minutes: 15 })
  }
  if (deep && deep.missedTactics > 0) plan.unshift({ title: 'Seus erros viraram puzzles', why: `${deep.missedTactics} posições das suas partidas onde havia algo muito melhor.`, route: '#/taticas/erros', minutes: 15 })
  r.strengths = [...new Set(S)].slice(0, 4)
  r.weaknesses = [...new Set(W)].slice(0, 5)
  const uniq = new Map(plan.map((p) => [p.title, p]))
  r.plan = [...uniq.values()].slice(0, 5)
}

export const TERM_PT: Record<string, string> = {
  mate: 'Xeque-mate',
  resign: 'Abandono',
  time: 'Tempo',
  agreed: 'Acordo',
  repetition: 'Repetição',
  stalemate: 'Afogamento',
  insufficient: 'Material insuficiente',
  abandon: 'Partida abandonada',
  other: 'Outro',
}
export const TC_PT: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rápida', classical: 'Clássica', daily: 'Diária' }
