/**
 * Confere tudo o que vem de fora do código (backup e localStorage) antes de virar estado.
 * Valor errado vira o padrão; item de lista sem o essencial é descartado. Campo que não
 * está aqui não passa, então todo campo novo de State precisa entrar em `STATE`
 * (o TypeScript acusa se faltar).
 */
import type { State, SrsItem, OwnPuzzle, StudyRef, TrainLog, CalcLog, DiaryEntry } from './store'
import type { Tour } from './skills'
import type { Last } from './aprendizado'
import type { Missao, Passo } from './missao'
import { PATENTES, pisoDoXp, TABULEIROS, type Tabuleiro } from './patentes'
import type { Prova, Semana } from './semana'
import type { IconName } from '../components/Icon'
import type { Final, FinalsCourse } from './finais'
import type { Campaign, Ciclos, Cycle, Past, Score, Test } from './ciclos'
import type { GameRecord, MyMove, ErrorRec, Threat } from './record'
import type { Report, NGame, OpeningRow } from './profile'
import type { Evidence } from './evidencia'

type Fix<T> = (v: unknown) => T
type Shape<T> = { [K in keyof T]-?: Fix<T[K]> }
type Dict = Record<string, unknown>

const isObj = (v: unknown): v is Dict => !!v && typeof v === 'object' && !Array.isArray(v)
/** Maior data que o JavaScript aceita; além disso, toISOString() quebra. */
const MAX = 8.64e15

const num = (d = 0, min = -MAX, max = MAX): Fix<number> => (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d)
const int = (d: number, min: number, max: number): Fix<number> => (v) => Math.round(num(d, min, max)(v))
const str = (max = 300, d = ''): Fix<string> => (v) => (typeof v === 'string' ? v.slice(0, max) : d)
const bool = (d: boolean): Fix<boolean> => (v) => (typeof v === 'boolean' ? v : d)
const oneOf = <T extends string>(...all: T[]): Fix<T> => (v) => (all.includes(v as T) ? (v as T) : all[0])
const optNum: Fix<number | undefined> = (v) => (typeof v === 'number' && Number.isFinite(v) ? num()(v) : undefined)
const optStr = (max = 300): Fix<string | undefined> => (v) => (typeof v === 'string' && v ? v.slice(0, max) : undefined)
const opt = <T>(f: Fix<T>): Fix<T | undefined> => (v) => (isObj(v) ? f(v) : undefined)
const list = <T>(f: Fix<T>, ok: (v: unknown) => boolean = isObj): Fix<T[]> => (v) => (Array.isArray(v) ? v.filter(ok).map(f) : [])
const strs = list(str(), (v) => typeof v === 'string')
const nums = list(num(), (v) => typeof v === 'number')
const map = <T>(f: Fix<T>, ok: (v: unknown) => boolean = isObj): Fix<Record<string, T>> => (v) =>
  isObj(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== '__proto__' && ok(x)).map(([k, x]) => [k, f(x)])) : {}
const numMap = map(num(), (v) => typeof v === 'number')
const obj = <T>(shape: Shape<T>): Fix<T> => (v) => {
  const src = isObj(v) ? v : {}
  const out: Dict = {}
  for (const k of Object.keys(shape)) {
    const x = (shape as Record<string, Fix<unknown>>)[k](Object.hasOwn(src, k) ? src[k] : undefined)
    if (x !== undefined) out[k] = x
  }
  return out as T
}

/** Endereço que pode ir para um link: nada de javascript:, data: etc. */
export function webUrl(v: unknown): string | undefined {
  if (typeof v !== 'string' || !v || v.length > 2000) return undefined
  try {
    // resolve como o navegador faria, já ignorando espaços e controles escondidos
    return /^https?:$/.test(new URL(v, 'https://base.invalid/').protocol) ? v : undefined
  } catch {
    return undefined
  }
}

const isFen = (v: unknown) => typeof v === 'string' && v.length < 100 && /^([pnbrqkPNBRQK1-8]{1,8}\/){7}[pnbrqkPNBRQK1-8]{1,8} [wb] /.test(v)
const srsItem = obj<SrsItem>({ ease: num(2.5, 1.3, 20), interval: num(0, 0, 36500), due: num(), reps: num(0, 0), lapses: num(0, 0), s: optNum, d: optNum, last: optNum, kept: optNum })
const srs = map(srsItem)

const wdl = { w: num(0, 0), d: num(0, 0), l: num(0, 0) }
const side = obj<Report['byColor']['w']>({ ...wdl, score: num(), n: num() })
const labelRow = obj<{ label: string; n: number; score: number }>({ label: str(), n: num(), score: num() })
const moveRow = list(obj<{ move: string; n: number; score: number }>({ move: str(), n: num(), score: num() }))
const after = obj<Report['afterLoss']>({ n: num(), score: num() })
const site = oneOf('chesscom', 'lichess')

const game = obj<NGame>({
  site, id: str(), url: (v) => webUrl(v) ?? '', date: num(),
  timeClass: oneOf('blitz', 'bullet', 'rapid', 'classical', 'daily'),
  rated: bool(false), color: oneOf('w', 'b'), me: str(), opp: str(), myRating: num(), oppRating: num(),
  result: oneOf('draw', 'win', 'loss'),
  term: oneOf('other', 'mate', 'resign', 'time', 'agreed', 'repetition', 'stalemate', 'insufficient', 'abandon'),
  eco: str(), opening: str(), family: str(), moves: strs, clocks: nums, initial: num(), increment: num(),
  accuracy: optNum, oppAccuracy: optNum, blunders: optNum,
})
const evidence = obj<Evidence>({ v: optNum, n: num(0, 0), unit: str(60), games: num(0, 0), src: oneOf('resultados', 'motor', 'relogio'), conf: oneOf('baixa', 'media', 'boa'), miss: optStr(), href: (v) => (typeof v === 'string' && v.startsWith('#/') ? v.slice(0, 300) : undefined) })
const optMap: Fix<Record<string, number> | undefined> = (v) => (isObj(v) ? numMap(v) : undefined)
const report = obj<Report>({
  generatedAt: num(),
  users: obj<Report['users']>({ chesscom: optStr(), lichess: optStr() }),
  ratings: list(obj<Report['ratings'][0]>({ site, tc: str(), rating: num(), best: optNum })),
  total: num(0, 0),
  wdl: obj<Report['wdl']>(wdl),
  score: num(),
  byColor: obj<Report['byColor']>({ w: side, b: side }),
  byTc: list(obj<Report['byTc'][0]>({ tc: str(), n: num(), score: num() })),
  openings: list(obj<OpeningRow>({ family: str(), color: oneOf('w', 'b'), games: num(), ...wdl, score: num(), avgOpp: num(), example: optStr() })),
  firstMoves: obj<Report['firstMoves']>({ white: moveRow, vsE4: moveRow, vsD4: moveRow }),
  lossTerms: numMap,
  winTerms: numMap,
  timeTrouble: obj<Report['timeTrouble']>({ lossesOnTime: num(), pctLossesOnTime: num(), lowClockLosses: num(), gamesWithClock: num(), avgFirst10: num(), avgLater: num() }),
  vsStrength: list(labelRow),
  afterLoss: after,
  afterWin: after,
  byHour: list(obj<Report['byHour'][0]>({ h: int(0, 0, 23), n: num(), score: num() })),
  shortLosses: num(),
  avgLength: num(),
  accuracy: optNum,
  ratingSeries: (v) => list(obj<Report['ratingSeries'][0]>({ tc: str(), pts: list(obj<{ t: number; r: number }>({ t: num(), r: num() })) }))(v).filter((s) => s.pts.length),
  skills: numMap,
  evidence: (v) => (isObj(v) ? map(evidence)(v) : undefined),
  partial: (v) => (Array.isArray(v) && v.length ? strs(v) : undefined),
  strengths: strs,
  weaknesses: strs,
  // a rota vira link: só páginas do próprio app
  plan: list(obj<Report['plan'][0]>({ title: str(), why: str(1000), route: (v) => (typeof v === 'string' && v.startsWith('#/') ? v.slice(0, 300) : '#/inicio'), minutes: num() })),
  games: list(game),
  deep: opt(obj<NonNullable<Report['deep']>>({
    games: num(), moves: num(), phaseAcc: numMap, phaseMoves: optMap, phaseGames: optMap, blundersPerGame: num(), errorsByPhase: numMap, missedTactics: num(),
    conversion: obj<{ winningPositions: number; converted: number }>({ winningPositions: num(), converted: num() }),
  })),
})
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const isUci = (v: unknown) => typeof v === 'string' && UCI.test(v)
const line = (v: unknown) => (Array.isArray(v) ? (v.filter(isUci).slice(0, 12) as string[]) : [])
const maybe = <T extends string>(...all: T[]): Fix<T | undefined> => (v) => (all.includes(v as T) ? (v as T) : undefined)
const flag: Fix<1 | 2 | undefined> = (v) => (v === 1 || v === 2 ? v : undefined)
const pair: Fix<string | undefined> = (v) => (typeof v === 'string' && /^[pnbrq][pnbrq]$/.test(v) ? v : undefined)
const errorRec = obj<ErrorRec>({
  fen: str(), best: str(), line, reply: line,
  motif: oneOf('posicional', 'mate', 'peca-solta', 'troca-ruim', 'garfo', 'cravada', 'material'),
  kind: maybe('sofrido', 'chance'), piece: maybe('p', 'n', 'b', 'r', 'q'), why: str(400),
})
const threat = obj<Threat>({ k: oneOf('material', 'mate', 'peca-solta', 'troca-ruim', 'garfo', 'cravada'), o: oneOf('ok', 'ignorada', 'mal'), uci: str(5), d: maybe('capturar', 'mover', 'proteger', 'outra') })
const myMove = obj<MyMove>({
  ply: int(1, 1, 10_000), uci: str(5), san: str(12), loss: num(0, 0, 100), wp: num(50, 0, 100), phase: oneOf('meio-jogo', 'abertura', 'final'),
  crit: flag, t: optNum, left: optNum, st: int(0, 0, 255), trade: pair, avoided: pair, mat: num(0, -200, 200),
  threat: (v) => (isObj(v) && isUci(v.uci) ? threat(v) : undefined),
  err: (v) => (isObj(v) && isFen(v.fen) && isUci(v.best) ? errorRec(v) : undefined),
})
const record = obj<GameRecord>({
  v: num(), key: str(), site, user: str(), url: (v) => webUrl(v) ?? '', date: num(), color: oneOf('w', 'b'),
  tc: oneOf('blitz', 'bullet', 'rapid', 'classical', 'daily'), result: oneOf('draw', 'win', 'loss'),
  myRating: num(), oppRating: num(), family: str(), initial: num(0, 0), moves: strs,
  my: list(myMove, (v) => isObj(v) && isUci(v.uci)),
})
/** Partidas analisadas (memória do Treinador). */
export const sanitizeRecords = (raw: unknown): GameRecord[] => list(record, (v) => isObj(v) && typeof v.key === 'string' && !!v.key)(raw).slice(-2000)

const visit = opt(obj<{ id: string; at: string }>({ id: str(), at: str() }))

const meter = opt(obj<{ p: string; n: number }>({ p: str(10), n: num(0, 0) }))

const score: Fix<Score> = (v) => (v as unknown[]).slice(0, 4).map((x) => num(0, 0)(x)).concat((v as unknown[])[4] === 1 ? [1] : []) as Score
const isScore = (v: unknown) => Array.isArray(v) && (v.length === 4 || v.length === 5)
const DAY = /^\d{4}-\d\d-\d\d$/
const day: Fix<string> = (v) => (typeof v === 'string' && DAY.test(v) ? v : '2026-01-01')
const optDay: Fix<string | undefined> = (v) => (typeof v === 'string' && DAY.test(v) ? v : undefined)
const testShape = obj<Test>({
  kind: oneOf('entrada', 'final', 'lembrar', 'novo'), day, ok: num(0, 0), n: num(0, 0), level: num(0, 0, 3500), secs: num(0, 0), weak: strs,
  traps: (v) => (Array.isArray(v) ? [num(0, 0)(v[0]), num(0, 0)(v[1])] : [0, 0]),
  whole: (v) => (Array.isArray(v) ? [num(0, 0)(v[0]), num(0, 0)(v[1])] : undefined),
  tried: optNum,
})
const campaign: Fix<Campaign | undefined> = (v) => {
  const c = obj<Campaign>({
    id: num(0, 0), mode: oneOf('livre', 'fiel'), minutes: num(90, 10), days: int(5, 1, 7), level: num(1200, 0, 3500), order: strs, frozen: bool(false),
    cycles: list(obj<Cycle>({ start: day, end: optDay, log: map(score, isScore), days: numMap })), why: map(str(40), (x) => typeof x === 'string'), tests: list(testShape), ended: optDay,
    sig: (v) => (isObj(v) ? map(str(16), (x) => typeof x === 'string')(v) : undefined),
    out: (v) => (isObj(v) ? map(oneOf('saiu', 'mudou'), (x) => typeof x === 'string')(v) : undefined),
  })(v)
  return c.order.length && c.cycles.length ? c : undefined
}

const lastShape = obj<Last>({ fen: str(100), side: oneOf('w', 'b'), title: str(160), href: str(400), at: num(), done: bool(false), note: optStr(200) })
const last: Fix<Last | undefined> = (v) => (isObj(v) && isFen(v.fen) && typeof v.href === 'string' && v.href.startsWith('#/') ? lastShape(v) : undefined)

const PASSO_ICONS: IconName[] = ['alvo', 'taticas', 'finais', 'revisao', 'repertorio', 'raiox', 'dica', 'alerta', 'revisar']
const passos = list(
  obj<Passo>({ id: str(400), min: int(5, 1, 120), title: str(), why: str(1000), href: str(400), icon: oneOf(...PASSO_ICONS), n: optNum, alvo: int(10, 1, 1000), feitos: int(0, 0, 1e5), secs: num(0, 0) }),
  (v) => isObj(v) && typeof v.id === 'string' && typeof v.href === 'string' && v.href.startsWith('#/'),
)

const STATE = obj<State>({
  version: () => 1,
  name: str(),
  xp: num(0, 0),
  streak: obj<State['streak']>({ days: num(0, 0), last: str() }),
  activity: numMap,
  missao: obj<Missao>({ day: str(10), nome: str(120), por: str(400), passos, extras: passos, cur: str(400) }),
  trilha: obj<State['trilha']>({ etapa: int(0, 0, 5), provas: map(str(10), (v) => typeof v === 'string'), primeiro: bool(false) }),
  bandeiras: map(str(120), (v) => typeof v === 'string'),
  semana: obj<Semana>({ ini: str(10), tema: str(60), provas: list(obj<Prova>({ day: str(10), ids: strs, r: list(int(0, 0, 1), (x) => typeof x === 'number') })) }),
  selos: map(str(60), (v) => typeof v === 'string' && !!v),
  patente: obj<State['patente']>({ piso: int(0, 0, PATENTES.length - 1), vista: int(0, 0, PATENTES.length - 1) }),
  puzzle: obj<State['puzzle']>({
    rating: num(1200, 100, 4000), attempts: num(0, 0), solved: num(0, 0),
    byTheme: map(obj<{ ok: number; total: number }>({ ok: num(0, 0), total: num(0, 0) })),
    seen: numMap,
    best: obj<{ rush: number }>({ rush: num(0, 0) }),
  }),
  hang: obj<State['hang']>({ level: int(1, 1, 3), ok: num(0, 0), total: num(0, 0), best: num(0, 0), seen: numMap }),
  srs,
  own: list(
    obj<OwnPuzzle>({ id: str(), fen: str(), best: str(), played: str(), bestSan: str(), loss: num(), gameUrl: webUrl, opening: optStr(), phase: str(), date: num() }),
    (v) => isObj(v) && typeof v.id === 'string' && isFen(v.fen) && isUci(v.best),
  ),
  endgames: map(obj<State['endgames'][string]>({ done: bool(false), tries: num(0, 0) })),
  finals: map(obj<Final>({ ok: num(0, 0), total: num(0, 0), seen: nums, best: int(0, 0, 8), passed: optNum, played: optNum, srs: opt(srsItem), reopen: optNum,
    runs: (v) => (Array.isArray(v) ? (v.filter((x) => Array.isArray(x) && typeof x[0] === 'string').map((x) => [String(x[0]).slice(0, 90), x[1] ? 1 : 0]).slice(-30) as [string, 0 | 1][]) : undefined),
  })),
  finalsCourse: obj<FinalsCourse>({
    level: (v) => (typeof v === 'number' && v > 0 && v < 3500 ? Math.round(v) : undefined), ahead: optStr(40), ref: optStr(40),
    exec: (v) => (isObj(v) ? map(obj<{ tries: number; ok?: number; why?: string }>({ tries: num(0, 0), ok: optNum, why: optStr(200) }))(v) : undefined),
    steps: map(obj<FinalsCourse['steps'][string]>({ tries: num(0, 0), best: int(0, 0, 10), passed: optNum, miss: strs })),
  }),
  finalsReal: map(obj<State['finalsReal'][string]>({ n: int(0, 0, 40), slips: int(0, 0, 40), themes: strs, date: num() })),
  ciclos: obj<Ciclos>({ entry: opt(testShape), cur: opt(campaign), past: list(obj<Past>({ id: num(0, 0), size: num(0, 0), day: str(10), first: nums, secs: nums })) }),
  paid: numMap,
  usage: obj<State['usage']>({ deep: meter, puzzles: meter, finals: meter, opponents: meter }),
  lessons: map(obj<State['lessons'][string]>({ done: bool(false), score: num() })),
  studies: list(
    obj<StudyRef>({ id: str(), title: str(), pgn: str(5_000_000), author: str(), updated: num(), video: webUrl, tags: strs }),
    (v) => isObj(v) && typeof v.id === 'string' && !!v.id && typeof v.pgn === 'string' && !!v.pgn.trim(),
  ),
  studyProgress: numMap,
  repertoire: srs,
  profile: obj<State['profile']>({ chesscom: str(), lichess: str(), report: opt(report), scannedAt: optNum }),
  training: list(obj<TrainLog>({ p: str(40), at: num(), ok: num(0, 0), total: num(0, 0), k: maybe('new') })),
  calc: list(obj<CalcLog>({ at: num(), n: num(0, 0), ver: num(0, 0), calcular: num(0, 0), avaliar: num(0, 0), escolher: optNum, resposta: optNum, respostas: optNum, linhas: optNum, certo: optNum, certoOk: optNum, secs: optNum })),
  diary: list(
    obj<DiaryEntry>({ at: num(), key: str(200), ply: int(1, 1, 1000), fen: str(120), cands: strs, move: str(12), band: int(2, 0, 4), sure: int(2, 1, 3) as never, plan: str(600), best: str(12), loss: num(0, 0, 100), wp: num(50, 0, 100) }),
    (v) => isObj(v) && typeof v.key === 'string' && isFen(v.fen),
  ),
  time: map((v) => { const [a, b] = nums(v); return [int(0, 0, 86400)(a), int(0, 0, 100_000)(b)] as [number, number] }, Array.isArray),
  labs: map(obj<State['labs'][string]>({ ok: num(0, 0), total: num(0, 0), level: int(1, 1, 3) })),
  checks: map(obj<State['checks'][string]>({ v: oneOf('duvida', 'certo', 'errado'), l: str(40), n: str(400), at: num() })),
  skills: map(obj<State['skills'][string]>({ level: int(1, 1, 5), at: num() })),
  challenge: map(obj<State['challenge'][string]>({ ok: int(0, 0, 10), secs: num(0, 0), at: num() })),
  tour: opt(obj<Tour>({ at: num(), level: num(1500), games: list(obj<Tour['games'][0]>({ opp: num(1500), r: oneOf('draw', 'win', 'loss'), color: oneOf('w', 'b') })) })),
  plan: obj<State['plan']>({ minutes: int(20, 5, 120) }),
  learn: map(map((v) => Array.from({ length: 5 }, (_, i) => int(0, 0, 1e6)((v as unknown[])[i])), Array.isArray)),
  last,
  origin: obj<State['origin']>({ first: visit, last: visit, visits: numMap }),
  settings: obj<State['settings']>({
    sound: bool(true), coords: bool(true), pieceAnim: bool(true),
    boardTheme: oneOf(...(Object.keys(TABULEIROS) as Tabuleiro[])),
    lichessToken: optStr(500), proxy: optStr(500), humano: bool(false), plan: maybe('gratis', 'aluno', 'pro'),
  }),
})

export function sanitizeState(raw: unknown): State {
  const s = STATE(raw)
  // dado de antes das patentes: entra na equivalente ao XP que já tinha
  if (isObj(raw) && !isObj(raw.patente)) s.patente = { piso: pisoDoXp(s.xp), vista: pisoDoXp(s.xp) }
  return s
}

/** Lê um arquivo de backup. Lança erro com mensagem para o aluno se não for um. */
export function readBackup(json: string): { state: State; records: GameRecord[] | null } {
  if (json.length > 60_000_000) throw new Error('Esse arquivo é grande demais para ser um backup.')
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new Error('Esse arquivo não é um backup válido.')
  }
  if (!isObj(raw) || raw.version !== 1 || typeof raw.xp !== 'number') throw new Error('Esse arquivo não é um backup da plataforma.')
  return { state: sanitizeState(raw), records: Array.isArray(raw.games) ? sanitizeRecords(raw.games) : null }
}

export interface Count { label: string; now: number; file: number }
/** O que muda ao importar, para a pessoa conferir antes de trocar. */
export function compareBackup(now: State, file: State, gamesNow: number, gamesFile: number): { rows: Count[]; /** o arquivo tem menos em alguma linha */ less: boolean; last: string } {
  const of = (s: State) => ({ xp: s.xp, ban: Object.keys(s.bandeiras).length, sel: Object.keys(s.selos).length, puz: s.puzzle.attempts, rev: Object.keys(s.srs).length, fin: Object.values(s.finals).filter((f) => f.passed).length, cic: s.ciclos.past.length + (s.ciclos.cur ? 1 : 0), est: s.studies.length })
  const [a, b] = [of(now), of(file)]
  const rows: Count[] = [
    { label: 'XP', now: a.xp, file: b.xp }, { label: 'Bandeiras', now: a.ban, file: b.ban }, { label: 'Provas da semana vencidas', now: a.sel, file: b.sel }, { label: 'Puzzles feitos', now: a.puz, file: b.puz }, { label: 'Posições em revisão', now: a.rev, file: b.rev },
    { label: 'Temas de finais com prova', now: a.fin, file: b.fin }, { label: 'Conjuntos de táticas', now: a.cic, file: b.cic }, { label: 'Estudos seus', now: a.est, file: b.est }, { label: 'Partidas analisadas', now: gamesNow, file: gamesFile },
  ]
  return { rows, less: rows.some((r) => r.file < r.now), last: Object.keys(file.activity).sort().pop() ?? '' }
}

/** O que vai para o arquivo: sem o login do Lichess e sem o proxy. */
export function writeBackup(s: State, games: GameRecord[] = []): string {
  const settings = { ...s.settings }
  delete settings.lichessToken
  delete settings.proxy
  return JSON.stringify({ ...s, settings, games })
}

/** Junta o backup ao aparelho atual: login e proxy são sempre os daqui, nunca os do arquivo. */
export function restore(current: State, backup: State): State {
  const settings = { ...backup.settings }
  delete settings.lichessToken
  delete settings.proxy
  if (current.settings.lichessToken) settings.lichessToken = current.settings.lichessToken
  if (current.settings.proxy) settings.proxy = current.settings.proxy
  return { ...backup, settings }
}
