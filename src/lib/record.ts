/**
 * O registro permanente de uma partida analisada: um resumo de cada lance do aluno.
 * Todo diagnóstico do Treinador sai daqui, então a análise do motor roda uma vez só por partida.
 */
import type { Square } from 'chess.js'
import { reviewGame, type Analyse, type MoveReview } from './review'
import { batch, winPct } from './engine'
import { explainMove, flipped, forkAt, pinAt, materialSwing, type Motif } from './explain'
import { safeChess, playUci, materialOf, VALUE, sanPt, uciLineToSan, type Color } from './chessutil'
import { structureMask } from './structure'
import type { NGame, Result, Site, TimeClass } from './profile'

/** Aumente quando a análise mudar: registros antigos são refeitos. */
export const RECORD_V = 1
export const DEPTH = 10
/** Perda de chance de vitória (pontos percentuais) que conta como erro. */
export const ERR = 10

export type ThreatKind = 'mate' | 'peca-solta' | 'troca-ruim' | 'garfo' | 'cravada' | 'material'
/** ok = resolvida; ignorada = o adversário executou a mesma ameaça; mal = respondeu, mas criou outro problema */
export type ThreatOutcome = 'ok' | 'ignorada' | 'mal'
export type Defence = 'capturar' | 'mover' | 'proteger' | 'outra'
export interface Threat { k: ThreatKind; o: ThreatOutcome; uci: string; d?: Defence }

export interface ErrorRec {
  fen: string
  /** melhor lance e sua linha (UCI) */
  best: string
  line: string[]
  /** como o adversário pune (UCI, a partir da posição depois do lance) */
  reply: string[]
  motif: Motif
  /** mate: sofrido ou perdido; chance: o adversário tinha acabado de errar */
  kind?: 'sofrido' | 'chance'
  /** peça perdida na resposta */
  piece?: string
  why: string
}
export interface MyMove {
  ply: number
  uci: string
  san: string
  loss: number
  /** chance de vitória antes do lance */
  wp: number
  phase: MoveReview['phase']
  /** posição crítica: um lance é claramente melhor que os outros e a partida está em jogo */
  /** 2 = crítica ainda na abertura (fora da comparação com a base) */
  crit?: 1 | 2
  /** segundos gastos e segundos no relógio antes do lance */
  t?: number
  left?: number
  st: number
  threat?: Threat
  /** troca iniciada: peça dada + peça recebida ("bn" = bispo por cavalo) */
  trade?: string
  /** troca boa que o motor queria e não foi feita */
  avoided?: string
  /** material do aluno menos o do adversário */
  mat: number
  err?: ErrorRec
}
export interface GameRecord {
  v: number
  key: string
  site: Site
  user: string
  url: string
  date: number
  color: Color
  tc: TimeClass
  result: Result
  myRating: number
  oppRating: number
  family: string
  initial: number
  moves: string[]
  my: MyMove[]
}

export const keyOf = (g: Pick<NGame, 'site' | 'id' | 'me'>) => `${g.site}:${g.id}:${g.me.toLowerCase()}`
const r1 = (n: number) => Math.round(n * 10) / 10

export function threatKind(fen: string, pv: string[], me: Color, mate: boolean): ThreatKind {
  if (mate) return 'mate'
  const ch = safeChess(fen)
  const from = ch.get(pv[0].slice(0, 2) as Square)
  const to = pv[0].slice(2, 4) as Square
  const guarded = ch.attackers(to, me).length > 0
  const m = playUci(ch, pv[0])
  if (!m || !from) return 'material'
  if (m.captured && !guarded) return 'peca-solta'
  if (m.captured && VALUE[m.captured] > VALUE[from.type]) return 'troca-ruim'
  if (forkAt(ch, to, me)) return 'garfo'
  if (pinAt(ch, to, me)) return 'cravada'
  return 'material'
}

/** Que tipo de defesa o melhor lance fazia contra a ameaça. */
export function defenceOf(fen: string, best: string, threat: string): Defence {
  const target = threat.slice(2, 4)
  if (best.slice(2, 4) === threat.slice(0, 2)) return 'capturar'
  if (best.slice(0, 2) === target) return 'mover'
  const ch = safeChess(fen)
  const me = ch.turn()
  const before = ch.attackers(target as Square, me).length
  if (!playUci(ch, best)) return 'outra'
  return ch.get(target as Square)?.color === me && ch.attackers(target as Square, me).length > before ? 'proteger' : 'outra'
}

/**
 * O que o adversário faria se o aluno passasse a vez. Só é ameaça se a chance de
 * vitória cair muito E houver mate ou perda de material na linha do motor.
 */
async function findThreat(m: MoveReview, analyse: Analyse): Promise<{ uci: string; k: ThreatKind } | null> {
  const ch = safeChess(m.fenBefore)
  if (ch.inCheck() || m.wpBefore < 10) return null
  const pass = flipped(ch)
  if (pass.isGameOver()) return null
  const fen = pass.fen()
  const r = await analyse(fen, { depth: 8 })
  const line = r.lines[0]
  if (!line?.pv.length) return null
  const wp = m.color === 'w' ? winPct(line) : 100 - winPct(line)
  if (m.wpBefore - wp < 20) return null
  const mate = line.mate !== null && (line.mate > 0) !== (m.color === 'w')
  if (!mate && materialSwing(fen, line.pv, m.color) > -1) return null
  return { uci: line.pv[0], k: threatKind(fen, line.pv, m.color, mate) }
}

/** "bn" se `uci` captura uma peça e `reply` retoma na mesma casa; senão, undefined. */
export function tradeOf(fen: string, uci: string, reply: string | undefined, prev: MoveReview | undefined): string | undefined {
  const to = uci.slice(2, 4)
  if (!reply || reply.slice(2, 4) !== to) return
  // retomar é quase sempre obrigatório: não é uma decisão de troca
  if (prev && prev.uci.slice(2, 4) === to && safeChess(prev.fenBefore).get(to as Square)) return
  const ch = safeChess(fen)
  const mine = ch.get(uci.slice(0, 2) as Square)
  const his = ch.get(to as Square)
  if (!mine || !his || mine.type === 'k' || (mine.type === 'p' && his.type === 'p')) return
  return mine.type + his.type
}

function errorRec(m: MoveReview, prev: MoveReview | undefined): ErrorRec | undefined {
  if (m.loss < ERR || !m.bestUci) return
  const x = explainMove(m)
  const reply = m.evalAfter?.pv ?? []
  const lost = reply[0] ? safeChess(m.fenAfter).get(reply[0].slice(2, 4) as Square) : undefined
  const mateAgainst = m.evalAfter?.mate != null && (m.evalAfter.mate > 0) !== (m.color === 'w')
  const kind = x.motif === 'mate' ? (mateAgainst ? 'sofrido' : undefined) : prev && prev.loss >= 15 ? 'chance' : undefined
  return {
    fen: m.fenBefore, best: m.bestUci, line: m.bestLine.slice(0, 7), reply: reply.slice(0, 6), motif: x.motif,
    ...(kind && { kind }), ...(lost?.color === m.color && { piece: lost.type }), why: x.why[0].slice(0, 400),
  }
}

export async function recordGame(g: NGame, opts: { analyse?: Analyse; onProgress?: (part: number) => void } = {}): Promise<GameRecord | null> {
  if (!opts.analyse) return batch.session(() => recordGame(g, { ...opts, analyse: (f, o) => batch.analyse(f, o) }))
  const analyse = opts.analyse
  const ch = safeChess()
  const seq: { san: string; uci: string; fenBefore: string; fenAfter: string }[] = []
  for (const san of g.moves.slice(0, 200)) {
    const fenBefore = ch.fen()
    try {
      const m = ch.move(san)
      seq.push({ san: m.san, uci: m.from + m.to + (m.promotion ?? ''), fenBefore, fenAfter: ch.fen() })
    } catch {
      break
    }
  }
  if (seq.length < 7) return null
  const rv = await reviewGame(seq, seq[0].fenBefore, { depth: DEPTH, analyse, onProgress: (d, t) => opts.onProgress?.((d / t) * 0.85) })
  const timed = g.timeClass !== 'daily' && g.initial > 0 && g.clocks.length >= seq.length - 1
  const my: MyMove[] = []
  for (let i = 0; i < rv.moves.length; i++) {
    const m = rv.moves[i]
    if (m.color !== g.color) continue
    const prev = rv.moves[i - 1]
    const mat = materialOf(m.fenBefore)
    const out: MyMove = { ply: m.ply, uci: m.uci, san: m.san, loss: r1(m.loss), wp: Math.round(m.wpBefore), phase: m.phase, st: structureMask(m.fenBefore, g.color), mat: g.color === 'w' ? mat.w - mat.b : mat.b - mat.w }
    if (timed && g.clocks[i] !== undefined) {
      const before = i >= 2 ? g.clocks[i - 2] : g.initial
      out.left = r1(before)
      out.t = r1(Math.max(0, before - g.clocks[i] + (i >= 2 ? g.increment : 0)))
    }
    const retake = !!prev && !!safeChess(prev.fenBefore).get(prev.uci.slice(2, 4) as Square) && m.bestUci?.slice(2, 4) === prev.uci.slice(2, 4)
    if (m.gap >= 10 && m.gap < 100 && m.wpBefore > 10 && m.wpBefore < 95 && !retake && i >= 6) out.crit = m.phase === 'abertura' ? 2 : 1
    const err = errorRec(m, prev)
    if (err) out.err = err
    if (i >= 6) {
      const th = await findThreat(m, analyse)
      if (th) {
        const reply = m.evalAfter?.pv[0]
        const same = !!reply && (reply.slice(0, 4) === th.uci.slice(0, 4) || (reply.slice(2, 4) === th.uci.slice(2, 4) && th.k !== 'mate'))
        const bothMate = th.k === 'mate' && err?.kind === 'sofrido'
        const o: ThreatOutcome = m.loss < ERR ? 'ok' : same || bothMate ? 'ignorada' : 'mal'
        out.threat = { k: th.k, o, uci: th.uci, ...(o !== 'ok' && m.bestUci && { d: defenceOf(m.fenBefore, m.bestUci, th.uci) }) }
      }
    }
    const trade = tradeOf(m.fenBefore, m.uci, rv.moves[i + 1]?.uci, prev)
    if (trade) out.trade = trade
    else if (m.loss >= 5 && m.bestUci) {
      const avoided = tradeOf(m.fenBefore, m.bestUci, m.bestLine[1], prev)
      if (avoided && Math.abs(VALUE[avoided[0]] - VALUE[avoided[1]]) <= 2) out.avoided = avoided
    }
    my.push(out)
    opts.onProgress?.(0.85 + ((i + 1) / rv.moves.length) * 0.15)
  }
  return {
    v: RECORD_V, key: keyOf(g), site: g.site, user: g.me.toLowerCase(), url: g.url, date: g.date, color: g.color, tc: g.timeClass, result: g.result,
    myRating: g.myRating, oppRating: g.oppRating, family: g.family, initial: g.initial, moves: seq.map((s) => s.san), my,
  }
}

/** Melhor lance em notação portuguesa, para textos. */
export const bestSan = (e: ErrorRec) => sanPt(uciLineToSan(e.fen, [e.best])[0] ?? '')
