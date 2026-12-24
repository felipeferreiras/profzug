/**
 * Explica, em português, por que um lance foi ruim (e o que era melhor).
 *
 * Só diz o que a linha do motor prova: o lance de resposta do adversário,
 * o material que muda ao longo da linha e padrões táticos verificados no
 * tabuleiro (peça sem defesa, garfo, cravada, mate). Sem adivinhar planos.
 */
import type { Square, Chess } from 'chess.js'
import { safeChess, playUci, VALUE, uciLineToSan, formatLine, type Color } from './chessutil'
import type { Line } from './engine'
import type { Shape } from './pgn'

export type Motif = 'mate' | 'peca-solta' | 'troca-ruim' | 'garfo' | 'cravada' | 'material' | 'posicional'

export const MOTIF_LABEL: Record<Motif, string> = {
  mate: 'Mate',
  'peca-solta': 'Peça sem defesa',
  'troca-ruim': 'Troca ruim',
  garfo: 'Garfo',
  cravada: 'Cravada',
  material: 'Material',
  posicional: 'Posição pior',
}

export interface Explanation {
  /** Frases sobre o que deu errado. */
  why: string[]
  /** Frase sobre o lance melhor (pode faltar). */
  better: string | null
  motif: Motif
  /** Setas e círculos para a posição DEPOIS do lance jogado. */
  shapes: Shape[]
}

export interface ExplainInput {
  uci: string
  color: Color
  fenBefore: string
  fenAfter: string
  evalBefore: Line | null
  evalAfter: Line | null
  bestUci: string | null
  bestLine: string[]
  wpBefore: number
  wpAfter: number
  klass?: string
}

const NAME: Record<string, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' }
const ART: Record<string, string> = { p: 'o', n: 'o', b: 'o', r: 'a', q: 'a', k: 'o' }
export const withArt = (t: string) => `${ART[t]} ${NAME[t]}`
/** "no rei", "na dama" */
const emArt = (t: string) => `${ART[t] === 'a' ? 'na' : 'no'} ${NAME[t]}`
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')

function balance(ch: Chess, me: Color): number {
  let s = 0
  for (const row of ch.board()) for (const c of row) if (c) s += (c.color === me ? 1 : -1) * VALUE[c.type]
  return s
}

/** Texto curto para uma quantidade de material. */
export function materialText(n: number): string {
  if (n >= 9) return 'a dama (ou material equivalente)'
  if (n >= 5) return 'uma torre (ou material equivalente)'
  if (n >= 3) return 'uma peça'
  if (n === 2) return 'dois peões'
  return 'um peão'
}

/**
 * Saldo de material de `me` ao longo de uma sequência UCI a partir de `fen`.
 * Para numa posição "calma": depois de um lance que não captura e cujo
 * seguinte também não captura (ou no fim da linha), com no máximo `max` lances.
 */
export function materialSwing(fen: string, seq: string[], me: Color, max = 10): number {
  const ch = safeChess(fen)
  const start = balance(ch, me)
  let quiet = start
  const moves = seq.slice(0, max)
  for (let i = 0; i < moves.length; i++) {
    const m = playUci(ch, moves[i])
    if (!m) break
    const next = moves[i + 1]
    let nextCaptures = false
    if (next) {
      const victim = ch.get(next.slice(2, 4) as Square)
      nextCaptures = !!victim || (ch.get(next.slice(0, 2) as Square)?.type === 'p' && next[0] !== next[2])
    }
    // só confia no saldo num ponto calmo: nada foi capturado agora e nada é capturado em seguida
    if (!m.captured && !nextCaptures) {
      quiet = balance(ch, me)
      if (i >= 1) break
    }
  }
  // se a linha acabou no meio de trocas, vale o último ponto calmo
  return quiet - start
}

/** Posição com a vez trocada (sem en passant), para ver o que uma peça ataca. */
export function flipped(ch: Chess): Chess {
  const parts = ch.fen().split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  return safeChess(parts.join(' '))
}

/** Peças de `victim` atacadas pela peça em `sq` (que pertence ao outro lado), mais o rei se estiver em xeque. */
function targetsOf(ch: Chess, sq: Square, victim: Color): { sq: Square; type: string }[] {
  const piece = ch.get(sq)
  if (!piece || piece.color === victim) return []
  // a vez precisa ser do dono da peça para gerar os lances dela
  const view = ch.turn() === piece.color ? ch : flipped(ch)
  const out: { sq: Square; type: string }[] = []
  for (const mv of view.moves({ square: sq, verbose: true })) {
    if (mv.captured && mv.captured !== 'k') out.push({ sq: mv.to as Square, type: mv.captured })
  }
  // o rei nunca aparece como captura: verifique pelo ataque
  for (const row of ch.board()) for (const c of row) {
    if (c && c.type === 'k' && c.color === victim && ch.attackers(c.square, piece.color).includes(sq)) out.push({ sq: c.square, type: 'k' })
  }
  return out
}

/** Garfo: a peça em `sq` ataca dois alvos que valem a pena (rei, peça mais valiosa ou peça sem defesa). */
export function forkAt(ch: Chess, sq: Square, victim: Color): { sq: Square; type: string }[] | null {
  const piece = ch.get(sq)
  if (!piece) return null
  const worth = targetsOf(ch, sq, victim).filter((t) => t.type === 'k' || VALUE[t.type] > VALUE[piece.type] || ch.attackers(t.sq, victim).length === 0)
  const real = worth.filter((t) => t.type !== 'p')
  return real.length >= 2 ? real : null
}

const FILES = 'abcdefgh'
/** Cravada ou espeto pela peça de longo alcance em `sq` contra `victim`. */
export function pinAt(ch: Chess, sq: Square, victim: Color): { front: Square; back: Square; frontType: string; backType: string } | null {
  const piece = ch.get(sq)
  if (!piece || !['b', 'r', 'q'].includes(piece.type)) return null
  const dirs: [number, number][] = []
  if (piece.type !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1])
  if (piece.type !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1])
  const f0 = FILES.indexOf(sq[0])
  const r0 = Number(sq[1]) - 1
  for (const [df, dr] of dirs) {
    const hits: { sq: Square; type: string; color: Color }[] = []
    for (let f = f0 + df, r = r0 + dr; f >= 0 && f < 8 && r >= 0 && r < 8 && hits.length < 2; f += df, r += dr) {
      const s = (FILES[f] + (r + 1)) as Square
      const c = ch.get(s)
      if (c) hits.push({ sq: s, type: c.type, color: c.color })
    }
    if (hits.length < 2 || hits[0].color !== victim || hits[1].color !== victim) continue
    const [a, b] = hits
    const backWorth = b.type === 'k' ? 100 : VALUE[b.type]
    const frontWorth = a.type === 'k' ? 100 : VALUE[a.type]
    // cravada: atrás vale mais que a da frente; espeto: a da frente vale mais e a de trás fica exposta
    if (a.type !== 'k' && backWorth > frontWorth && backWorth > VALUE[piece.type]) return { front: a.sq, back: b.sq, frontType: a.type, backType: b.type }
    if (frontWorth > VALUE[piece.type] && b.type !== 'p' && ch.attackers(b.sq, victim).length === 0) return { front: a.sq, back: b.sq, frontType: a.type, backType: b.type }
  }
  return null
}

/** Avaliação em centipeões do ponto de vista de `c` (mate conta como muito). */
function cpFor(line: Line | null, c: Color): number {
  if (!line) return 0
  if (line.mate !== null && line.mate !== undefined) return (c === 'w' ? Math.sign(line.mate) : -Math.sign(line.mate)) * 10000
  return (c === 'w' ? 1 : -1) * (line.cp ?? 0)
}
/**
 * O saldo de material só conta se a avaliação do motor concordar (evita trocas que o motor recupera depois).
 * Devolve o saldo e o texto: exato quando a avaliação cobre o saldo todo, genérico ("material") quando cobre só parte.
 */
function confirmed(swing: number, cp: number): { n: number; text: string } {
  const full = Math.abs(swing)
  const sameSide = swing > 0 ? cp >= 70 : cp <= -70
  if (full < 1 || !sameSide) return { n: 0, text: '' }
  if (Math.abs(cp) >= 70 * full) return { n: swing, text: materialText(full) }
  return { n: Math.sign(swing), text: 'material' }
}

function mateFor(line: Line | null, c: Color): number | null {
  if (!line || line.mate === null || line.mate === undefined) return null
  const m = c === 'w' ? line.mate : -line.mate
  return m > 0 ? m : null
}

/** O que o lance melhor fazia, em uma frase. */
function describeBest(x: ExplainInput): string | null {
  if (!x.bestUci) return null
  const line = x.bestLine.length ? x.bestLine : [x.bestUci]
  const sans = uciLineToSan(x.fenBefore, line, 6)
  if (!sans.length) return null
  const shown = formatLine(x.fenBefore, sans.slice(0, Math.min(sans.length, 5)))
  const mate = mateFor(x.evalBefore, x.color)
  if (mate) return `Havia mate em ${mate}: ${shown}.`
  const ch = safeChess(x.fenBefore)
  const m = playUci(ch, x.bestUci)
  if (!m) return null
  const first = formatLine(x.fenBefore, sans.slice(0, 1))
  const tail = sans.length > 1 ? ` Linha: ${shown}.` : ''
  const gainC = confirmed(materialSwing(x.fenBefore, line, x.color), cpFor(x.evalBefore, x.color))
  const gain = gainC.n
  const fork = forkAt(ch, m.to as Square, other(x.color))
  if (fork) return `Melhor era ${first}: um garfo ${fork.map((t) => emArt(t.type)).join(' e ')}.${tail}`
  const pin = pinAt(ch, m.to as Square, other(x.color))
  if (pin && gain >= 1) return `Melhor era ${first}, que crava ${withArt(pin.frontType)} contra ${withArt(pin.backType)} e ganha ${gainC.text}.${tail}`
  if (gain >= 1) return `Melhor era ${first}, que ganha ${gainC.text}.${tail}`
  if (m.captured && ch.attackers(m.to as Square, other(x.color)).length === 0) return `Melhor era ${first}, capturando ${withArt(m.captured)} sem defesa.`
  return `Melhor era ${first}.${tail}`
}

export function explainMove(x: ExplainInput): Explanation {
  const me = x.color
  const opp = other(me)
  const why: string[] = []
  const shapes: Shape[] = []
  let motif: Motif = 'posicional'
  const refPv = x.evalAfter?.pv ?? []
  const better = describeBest(x)
  if (x.bestUci) shapes.push({ orig: x.bestUci.slice(0, 2), dest: x.bestUci.slice(2, 4), brush: 'G' })

  // 1) mate contra você
  const mateAgainst = mateFor(x.evalAfter, opp)
  if (mateAgainst) {
    const sans = uciLineToSan(x.fenAfter, refPv, mateAgainst * 2)
    why.push(mateAgainst === 1 ? `Este lance permite mate imediato: ${formatLine(x.fenAfter, sans.slice(0, 1))}.` : `Este lance permite mate em ${mateAgainst}: ${formatLine(x.fenAfter, sans)}.`)
    if (refPv[0]) shapes.push({ orig: refPv[0].slice(0, 2), dest: refPv[0].slice(2, 4), brush: 'R' })
    return { why, better, motif: 'mate', shapes }
  }
  // mate que você tinha e deixou passar
  const hadMate = mateFor(x.evalBefore, me)
  if (hadMate && !mateFor(x.evalAfter, me)) {
    why.push(`Você tinha mate em ${hadMate} e deixou passar.`)
    motif = 'mate'
  }

  const took = safeChess(x.fenBefore).get(x.uci.slice(2, 4) as Square)
  const swingC = confirmed(materialSwing(x.fenAfter, refPv, me) + (took && took.color === opp ? VALUE[took.type] : 0), cpFor(x.evalAfter, me))
  const swing = swingC.n
  const reply = refPv[0]
  if (reply) {
    shapes.push({ orig: reply.slice(0, 2), dest: reply.slice(2, 4), brush: 'R' })
    const ch = safeChess(x.fenAfter)
    const attacker = ch.get(reply.slice(0, 2) as Square)
    const m = playUci(ch, reply)
    const replySan = formatLine(x.fenAfter, uciLineToSan(x.fenAfter, [reply], 1))
    if (m && attacker) {
      const fork = forkAt(ch, m.to as Square, me)
      const pin = fork ? null : pinAt(ch, m.to as Square, me)
      if (m.captured && swing <= -1) {
        const defended = safeChess(x.fenAfter).attackers(m.to as Square, me).length > 0
        if (!defended) {
          why.push(`Depois dele, ${withArt(m.captured)} em ${m.to} fica sem defesa e o adversário captura: ${replySan}.`)
          if (motif === 'posicional') motif = 'peca-solta'
        } else if (VALUE[m.captured] > VALUE[attacker.type]) {
          why.push(`Com ${replySan}, ${withArt(attacker.type)} captura ${withArt(m.captured)}, que vale mais.`)
          if (motif === 'posicional') motif = 'troca-ruim'
        }
        shapes.push({ orig: m.to, brush: 'R' })
      }
      if (fork) {
        why.push(`Com ${replySan}, ${withArt(attacker.type)} ataca ao mesmo tempo ${fork.map((t) => withArt(t.type)).join(' e ')}: é um garfo.`)
        for (const t of fork) shapes.push({ orig: t.sq, brush: 'R' })
        if (motif !== 'mate') motif = 'garfo'
      } else if (pin) {
        const kind = pin.backType === 'k' || VALUE[pin.backType] > VALUE[pin.frontType] ? 'crava' : 'espeta'
        why.push(`Com ${replySan}, ${withArt(attacker.type)} ${kind} ${withArt(pin.frontType)} em ${pin.front} contra ${withArt(pin.backType)} em ${pin.back}.`)
        shapes.push({ orig: pin.front, brush: 'R' }, { orig: pin.back, brush: 'Y' })
        if (motif !== 'mate') motif = 'cravada'
      }
      if (!fork && !pin) {
        const next = targetsOf(ch, m.to as Square, me).filter((t) => t.type !== 'k' && t.type !== 'p' && (VALUE[t.type] > VALUE[attacker.type] || ch.attackers(t.sq, me).length === 0))
        if (next.length === 1 && why.length) {
          why.push(`E de lá ${withArt(attacker.type)} ainda ataca ${withArt(next[0].type)} em ${next[0].sq}.`)
          shapes.push({ orig: next[0].sq, brush: 'Y' })
        }
      }
    }
  }
  if (swing <= -1) {
    why.push(`Na linha do motor você perde ${swingC.text}.`)
    if (motif === 'posicional') motif = 'material'
  }
  if (!why.length && x.klass === 'perdido' && better && /garfo|ganha|mate|crava|capturando/.test(better)) {
    why.push('O adversário tinha acabado de errar, e você deixou passar a punição.')
    motif = 'material'
  }
  if (!why.length) {
    why.push(`Não perde material na hora, mas a posição piora: sua chance de vitória cai de ${Math.round(x.wpBefore)}% para ${Math.round(x.wpAfter)}%.`)
    if (reply) {
      const sans = uciLineToSan(x.fenAfter, refPv, 4)
      if (sans.length) why.push(`O motor responderia ${formatLine(x.fenAfter, sans)}.`)
    }
  }
  return { why, better, motif, shapes }
}
