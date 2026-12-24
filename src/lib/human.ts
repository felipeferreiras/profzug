/**
 * O que um jogador de cada nível costuma jogar, segundo o Maia-2 (CSSLab, MIT).
 * O modelo aprendeu com partidas rápidas do Lichess; roda no navegador e nada é enviado.
 * Ele diz o que é PROVÁVEL, não o que é bom: a qualidade de cada lance vem do Stockfish.
 */
import LANCES from '../data/maia-lances.json'
import { engine, winPct } from './engine'
import { safeChess, turnOf } from './chessutil'
import type { Analyse } from './review'

/** Faixas que o modelo distingue. Abaixo de 1100 e a partir de 2000 ele não separa mais. */
export const LEVELS = [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000]
export const levelName = (r: number) => (r < 1100 ? 'até 1100' : r >= 2000 ? '2000 ou mais' : `${Math.floor(r / 100) * 100} a ${Math.floor(r / 100) * 100 + 99}`)
export const category = (r: number) => (r < 1100 ? 0 : r >= 2000 ? 10 : Math.floor((r - 1100) / 100) + 1)
export const SIZE_MB = 25

const NAMES = (LANCES as string).split(' ')
export const INDEX = new Map(NAMES.map((m, i) => [m, i]))
const PIECES = 'PNBRQKpnbrqk'
const mirror = (u: string) => u[0] + (9 - +u[1]) + u[2] + (9 - +u[3]) + u.slice(4)

/** Posição como o modelo espera: sempre com as brancas a jogar (de pretas, o tabuleiro é espelhado). */
export function encode(fen: string): Float32Array {
  const [board, turn, castle, ep] = fen.split(' ')
  const black = turn === 'b'
  const out = new Float32Array(18 * 64)
  const put = (ch: number, row: number, col: number) => (out[ch * 64 + row * 8 + col] = 1)
  board.split('/').forEach((line, i) => {
    let col = 0
    for (const c of line) {
      if (c >= '1' && c <= '8') { col += +c; continue }
      const own = black ? (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()) : c
      put(PIECES.indexOf(own), black ? i : 7 - i, col++)
    }
  })
  out.fill(1, 12 * 64, 13 * 64)
  ;(black ? 'kqKQ' : 'KQkq').split('').forEach((c, i) => { if (castle.includes(c)) out.fill(1, (13 + i) * 64, (14 + i) * 64) })
  if (ep && ep !== '-') put(17, black ? 8 - +ep[1] : +ep[1] - 1, ep.charCodeAt(0) - 97)
  return out
}

export interface Guess { uci: string; san: string; p: number }
/** Só os lances legais contam; as chances somam 1. */
export function decode(fen: string, logits: ArrayLike<number>): Guess[] {
  const black = turnOf(fen) === 'b'
  const list = safeChess(fen).moves({ verbose: true }).map((m) => {
    const uci = m.from + m.to + (m.promotion ?? '')
    return { uci, san: m.san, z: logits[INDEX.get(black ? mirror(uci) : uci) ?? -1] ?? -Infinity }
  })
  const top = Math.max(...list.map((m) => m.z))
  const sum = list.reduce((a, m) => a + Math.exp(m.z - top), 0)
  return list.map(({ uci, san, z }) => ({ uci, san, p: Math.exp(z - top) / sum })).sort((a, b) => b.p - a.p)
}

/** O Maia-2 foi treinado sem os 5 primeiros lances de cada lado: antes disso ele não vale. */
export const trained = (fen: string) => {
  const f = fen.split(' ')
  return (+f[5] - 1) * 2 + (f[1] === 'b' ? 1 : 0) >= 10
}

type Status = 'fora' | 'baixando' | 'pronto' | 'erro'
class Human {
  status: Status = 'fora'
  progress = 0
  private worker: Worker | null = null
  private booting: Promise<void> | null = null
  private jobs = new Map<number, { ok: (p: Float32Array) => void; bad: (e: Error) => void }>()
  private n = 0
  private subs = new Set<() => void>()
  subscribe = (f: () => void) => {
    this.subs.add(f)
    return () => void this.subs.delete(f)
  }
  snapshot = () => `${this.status}:${Math.round(this.progress * 100)}`
  private set(s: Status, progress = this.progress) {
    this.status = s
    this.progress = progress
    this.subs.forEach((f) => f())
  }
  private send(msg: object, move: Transferable[] = []): Promise<Float32Array> {
    return new Promise((ok, bad) => {
      const id = ++this.n
      this.jobs.set(id, { ok, bad })
      this.worker!.postMessage({ id, ...msg }, move)
    })
  }
  private fail(e: Error) {
    this.jobs.forEach((j) => j.bad(e))
    this.jobs.clear()
    this.worker?.terminate()
    this.worker = null
    this.booting = null
    this.set('erro')
  }
  start(): Promise<void> {
    if (this.booting) return this.booting
    this.set('baixando', 0)
    this.booting = (async () => {
      const w = (this.worker = new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' }))
      w.onerror = () => this.fail(new Error('O modelo não abriu neste navegador.'))
      w.onmessage = ({ data }) => {
        if (data.progress !== undefined) return this.set('baixando', data.progress)
        const j = this.jobs.get(data.id)
        this.jobs.delete(data.id)
        if (data.error) j?.bad(new Error(data.error))
        else j?.ok(data.p)
      }
      try {
        await this.send({ url: new URL('maia/maia2-rapida-v1.onnx', document.baseURI).href })
        this.set('pronto', 1)
      } catch (e) {
        this.fail(e as Error)
        throw e
      }
    })()
    return this.booting
  }
  /** Uma lista de lances para cada nível pedido. */
  async predict(fen: string, ratings: number[]): Promise<Guess[][]> {
    if (!safeChess(fen).moves().length) return ratings.map(() => [])
    await this.start()
    const one = encode(fen)
    const b = new Float32Array(one.length * ratings.length)
    ratings.forEach((_, i) => b.set(one, i * one.length))
    const x = BigInt64Array.from(ratings.map((r) => BigInt(category(r))))
    const p = await this.send({ b, x, y: x.slice() }, [b.buffer])
    return ratings.map((_, i) => decode(fen, p.subarray(i * NAMES.length, (i + 1) * NAMES.length)))
  }
}
export const human = new Human()

export interface Hard {
  /** chance de o jogador desse nível achar um lance que perde menos de 5 pontos / errar por 10 ou mais */
  good: number
  err: number
  moves: (Guess & { loss: number })[]
}
/**
 * O modelo é pessimista em posições difíceis: onde dava 14% de acerto, 32% dos jogadores acertaram.
 * Curvas ajustadas em 898 posições de partidas públicas e conferidas em outras 899 (docs/ARQUITETURA.md).
 */
export const calibrate = { good: (g: number) => Math.min(1, 0.12 + 0.88 * g ** 0.8), err: (e: number) => 0.74 * e }
export type Predict = (fen: string, ratings: number[]) => Promise<Guess[][]>
/** Quanto custam os lances que as pessoas escolhem. Lance fora da lista do motor custa pelo menos o do último dela. */
export async function difficulty(fen: string, rating: number, predict: Predict = (f, r) => human.predict(f, r), analyse: Analyse = (f, o) => engine.analyse(f, o)): Promise<Hard | null> {
  const [[g], r] = await Promise.all([predict(fen, [rating]), analyse(fen, { depth: 11, multipv: 12 })])
  const lines = r.lines.filter((l) => l?.pv.length)
  if (!g.length || !lines.length) return null
  const pov = (w: number) => (turnOf(fen) === 'w' ? w : 100 - w)
  const top = pov(winPct(lines[0]))
  const cost = new Map(lines.map((l) => [l.pv[0], Math.max(0, top - pov(winPct(l)))]))
  const worst = Math.max(...cost.values())
  const moves = g.map((m) => ({ ...m, loss: cost.get(m.uci) ?? worst }))
  const sum = (f: (l: number) => boolean) => moves.reduce((a, m) => a + (f(m.loss) ? m.p : 0), 0)
  return { good: calibrate.good(sum((l) => l < 5)), err: calibrate.err(sum((l) => l >= 10)), moves }
}

/** Sorteia um lance como uma pessoa daquele nível: os quase impossíveis ficam de fora. */
export function sample(g: Guess[], rnd = Math.random): Guess | undefined {
  const pool = g.filter((m, i) => i === 0 || m.p >= 0.01)
  let pick = rnd() * pool.reduce((a, m) => a + m.p, 0)
  return pool.find((m) => (pick -= m.p) < 0) ?? pool[0]
}
