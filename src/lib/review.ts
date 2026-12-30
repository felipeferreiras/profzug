/**
 * Revisão de partida: avalia cada posição com o Stockfish, classifica os lances
 * e calcula precisão (fórmulas públicas do Lichess para win% e precisão por lance).
 */
import { batch, winPct, type Line, type AnalyseOpts, type AnalysisResult } from './engine'
import { safeChess, VALUE, phaseOf, playUci } from './chessutil'
import type { Square } from 'chess.js'

export type Klass = 'brilhante' | 'otimo' | 'melhor' | 'excelente' | 'bom' | 'livro' | 'imprecisao' | 'erro' | 'capivarada' | 'perdido'

export const KLASS_INFO: Record<Klass, { label: string; sym: string; color: string; notes: string[] }> = {
  brilhante: { label: 'Brilhante', sym: '!!', color: '#1bb3b3', notes: ['Lance de cinema.', 'Sacrifício de quem leu os clássicos.'] },
  otimo: { label: 'Ótimo', sym: '!', color: '#5c8bb0', notes: ['Único lance bom, e você achou.'] },
  melhor: { label: 'Melhor', sym: '★', color: '#81b64c', notes: ['O motor concorda com você.'] },
  excelente: { label: 'Excelente', sym: '✓', color: '#81b64c', notes: ['Quase perfeito.'] },
  bom: { label: 'Bom', sym: '·', color: '#95b776', notes: ['Lance sólido.'] },
  livro: { label: 'Teoria', sym: 'T', color: '#a88865', notes: ['Teoria de abertura.'] },
  imprecisao: { label: 'Imprecisão', sym: '?!', color: '#f7c045', notes: ['Tinha coisa melhor.', 'Não é grave, mas vale rever.'] },
  erro: { label: 'Erro', sym: '?', color: '#e58f2a', notes: ['Isso doeu. Veja a linha do motor.', 'Compare com a linha do motor.'] },
  capivarada: { label: 'Capivarada', sym: '??', color: '#ca3431', notes: ['Capivarada: perdeu muito de uma vez.', 'Esse lance entrega a partida. Veja o que o motor sugeria.'] },
  perdido: { label: 'Chance perdida', sym: '×', color: '#d46b8a', notes: ['O adversário errou e você não puniu.'] },
}

export interface MoveReview {
  ply: number
  san: string
  uci: string
  color: 'w' | 'b'
  fenBefore: string
  fenAfter: string
  evalBefore: Line | null // avaliação antes do lance (brancas)
  evalAfter: Line | null
  bestUci: string | null
  bestLine: string[]
  wpBefore: number // win% do jogador que move
  wpAfter: number
  loss: number // perda de win% do jogador
  accuracy: number
  klass: Klass
  /** quanto o segundo melhor lance é pior que o melhor (win%); 100 se só havia um lance */
  gap: number
  phase: 'abertura' | 'meio-jogo' | 'final'
}
export interface GameReview {
  moves: MoveReview[]
  accuracy: { w: number; b: number }
  counts: { w: Record<Klass, number>; b: Record<Klass, number> }
  wp: number[] // win% brancas por ply (0 = posição inicial)
  phaseAcc: { w: Record<string, number>; b: Record<string, number> }
}

export function moveAccuracy(loss: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))
}

function terminalLine(fen: string): Line | null {
  const ch = safeChess(fen)
  if (ch.isCheckmate()) return { multipv: 1, depth: 0, cp: null, mate: ch.turn() === 'w' ? -1 : 1, pv: [] }
  if (ch.isGameOver()) return { multipv: 1, depth: 0, cp: 0, mate: null, pv: [] }
  return null
}

export function isSacrifice(fenBefore: string, uci: string): boolean {
  const ch = safeChess(fenBefore)
  const moving = ch.get(uci.slice(0, 2) as Square)
  const captured = ch.get(uci.slice(2, 4) as Square)
  const m = playUci(ch, uci)
  if (!m || !moving || moving.type === 'p' || moving.type === 'k') return false
  const gain = captured ? VALUE[captured.type] : 0
  const dest = uci.slice(2, 4) as Square
  // a peça fica atacada por algo mais barato (ou indefesa) e não ganhou material equivalente
  const attackers = ch.attackers(dest)
  if (!attackers.length) return false
  const cheapest = Math.min(...attackers.map((s) => VALUE[ch.get(s)?.type ?? 'q'] || 9))
  const defended = ch.attackers(dest, moving.color).length > 0
  return VALUE[moving.type] - gain >= 2 && (cheapest < VALUE[moving.type] || !defended)
}

/** Trocável nos testes e na geração da base de comparação. */
export type Analyse = (fen: string, opts: AnalyseOpts) => Promise<AnalysisResult>

export async function reviewGame(
  sans: { san: string; uci: string; fenBefore: string; fenAfter: string }[],
  startFen: string,
  opts: { depth?: number; onProgress?: (done: number, total: number) => void; bookPlies?: number; analyse?: Analyse } = {},
): Promise<GameReview> {
  if (!opts.analyse) return batch.session(() => reviewGame(sans, startFen, { ...opts, analyse: (f, o) => batch.analyse(f, o) }))
  const depth = opts.depth ?? 12
  const analyse = opts.analyse
  const fens = [startFen, ...sans.map((s) => s.fenAfter)]
  const evals: (Line | null)[] = []
  const bests: (string | null)[] = []
  const pvs: string[][] = []
  const second: (Line | null)[] = []
  for (let i = 0; i < fens.length; i++) {
    const term = terminalLine(fens[i])
    if (term) {
      evals.push(term)
      bests.push(null)
      pvs.push([])
      second.push(null)
    } else {
      const r = await analyse(fens[i], { depth, multipv: 2 })
      evals.push(r.lines[0] ?? null)
      second.push(r.lines[1] ?? null)
      bests.push(r.bestmove)
      pvs.push(r.lines[0]?.pv ?? [])
    }
    opts.onProgress?.(i + 1, fens.length)
  }
  const wp = evals.map((e) => winPct(e))
  const empty = (): Record<Klass, number> => ({ brilhante: 0, otimo: 0, melhor: 0, excelente: 0, bom: 0, livro: 0, imprecisao: 0, erro: 0, capivarada: 0, perdido: 0 })
  const counts = { w: empty(), b: empty() }
  const moves: MoveReview[] = []
  const accs: { w: number[]; b: number[] } = { w: [], b: [] }
  const phaseList: { w: Record<string, number[]>; b: Record<string, number[]> } = { w: {}, b: {} }
  sans.forEach((s, i) => {
    const color: 'w' | 'b' = s.fenBefore.split(' ')[1] === 'b' ? 'b' : 'w'
    const pov = (x: number) => (color === 'w' ? x : 100 - x)
    const before = pov(wp[i])
    const after = pov(wp[i + 1])
    const loss = Math.max(0, before - after)
    const accuracy = moveAccuracy(loss)
    let klass: Klass
    const isBest = bests[i] === s.uci
    if (i < (opts.bookPlies ?? 0)) klass = 'livro'
    else if (loss >= 20) klass = 'capivarada'
    else if (loss >= 10) klass = 'erro'
    else if (loss >= 5) klass = 'imprecisao'
    else if (isBest) {
      const sec = second[i]
      const gap = sec ? before - pov(winPct(sec)) : 0
      if (isSacrifice(s.fenBefore, s.uci) && after > 30 && before < 97) klass = 'brilhante'
      else if (gap >= 15 && before < 95) klass = 'otimo'
      else klass = 'melhor'
    } else if (loss < 2) klass = 'excelente'
    else klass = 'bom'
    // chance perdida: o lance anterior do adversário foi um erro grave e você não aproveitou
    if (i > 0 && (klass === 'erro' || klass === 'imprecisao') && moves[i - 1] && moves[i - 1].loss >= 15) klass = 'perdido'
    counts[color][klass]++
    accs[color].push(accuracy)
    const phase = phaseOf(s.fenBefore, i)
    ;(phaseList[color][phase] ??= []).push(accuracy)
    moves.push({
      ply: i + 1,
      san: s.san,
      uci: s.uci,
      color,
      fenBefore: s.fenBefore,
      fenAfter: s.fenAfter,
      evalBefore: evals[i],
      evalAfter: evals[i + 1],
      bestUci: bests[i],
      bestLine: pvs[i],
      wpBefore: before,
      wpAfter: after,
      loss,
      accuracy,
      klass,
      gap: second[i] ? Math.max(0, before - pov(winPct(second[i]))) : 100,
      phase,
    })
  })
  const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
  const harmonic = (a: number[]) => (a.length ? a.length / a.reduce((x, y) => x + 1 / Math.max(y, 1), 0) : 0)
  const acc = (a: number[]) => Math.round(((mean(a) + harmonic(a)) / 2) * 10) / 10
  const phaseAcc = { w: {} as Record<string, number>, b: {} as Record<string, number> }
  for (const c of ['w', 'b'] as const) for (const [k, v] of Object.entries(phaseList[c])) phaseAcc[c][k] = acc(v)
  return { moves, accuracy: { w: acc(accs.w), b: acc(accs.b) }, counts, wp, phaseAcc }
}
