/**
 * Reconhece temas táticos numa linha concreta (vários ao mesmo tempo, quando for o caso).
 * Só olha o tabuleiro e os lances: nada de adivinhar intenção. Conferido contra as etiquetas
 * do Lichess em tools/validar_temas.ts.
 */
import type { Chess, Move, Square } from 'chess.js'
import { safeChess, playUci, VALUE, kingSquare, type Color } from './chessutil'
import { forkAt, pinAt } from './explain'

export type Theme =
  | 'garfo' | 'cravada' | 'espeto' | 'ataqueDescoberto' | 'xequeDuplo' | 'pecaSolta' | 'desvio' | 'atracao' | 'eliminacaoDefensor'
  | 'sacrificio' | 'primeiraFileira' | 'mateAbafado' | 'mate' | 'promocao'

/** Temas em que o detector acerta mais de 70% das vezes; um tema novo só entra aqui depois de conferido. */
export const RELIABLE: Theme[] = ['garfo', 'cravada', 'desvio', 'eliminacaoDefensor', 'espeto', 'ataqueDescoberto', 'xequeDuplo', 'pecaSolta', 'atracao', 'sacrificio', 'primeiraFileira', 'mateAbafado', 'mate', 'promocao']

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
function balance(ch: Chess, me: Color): number {
  let s = 0
  for (const row of ch.board()) for (const c of row) if (c) s += (c.color === me ? 1 : -1) * VALUE[c.type]
  return s
}

/** `line`: lances UCI alternados, começando por quem executa a tática. */
export function themesOf(fen: string, line: string[]): Theme[] {
  const out = new Set<Theme>()
  const ch = safeChess(fen)
  const me = ch.turn()
  const opp = other(me)
  const start = balance(ch, me)
  const steps: { before: string; m: Move; after: string }[] = []
  for (const u of line) {
    const before = ch.fen()
    const m = playUci(ch, u)
    if (!m) break
    steps.push({ before, m, after: ch.fen() })
  }
  let low = 0
  for (let i = 0; i < steps.length; i += 2) {
    const { before, m, after } = steps[i]
    const b = safeChess(before)
    const a = safeChess(after)
    const reply = steps[i + 1]?.m
    const next = steps[i + 2]?.m
    const follow = steps[i + 2] ? safeChess(steps[i + 2].before) : null
    const nextTakes = (sq: string, from: string) => !!next && next.from === from && next.to === sq

    const fork = m.piece === 'k' ? null : forkAt(a, m.to as Square, opp)
    if (fork && (next ? fork.some((t) => t.type !== 'k' && nextTakes(t.sq, m.to)) : line.length === 1)) out.add('garfo')

    const own = pinAt(a, m.to as Square, opp)
    if (own && own.frontType !== 'k' && VALUE[own.frontType] >= VALUE[own.backType] && own.backType !== 'k' && nextTakes(own.back, m.to)) out.add('espeto')
    // cravada ao rei só conta quando a peça presa não pode tomar o meu lance, não segura o alvo seguinte ou cai para outra peça
    for (const row of a.board()) for (const p of row) {
      if (!p || p.color !== me || !'brq'.includes(p.type)) continue
      const pin = pinAt(a, p.square, opp)
      if (pin?.backType !== 'k') continue
      const guards = (sq: string) => a.attackers(sq as Square, opp).includes(pin.front)
      const cannotTake = guards(m.to) && (a.inCheck() || !m.captured)
      const falls = !!next && next.to === pin.front && next.from !== p.square && pinAt(b, p.square, opp)?.front === pin.front
      const cannotHold = !!next && next.to !== pin.front && guards(next.to) && reply?.from !== pin.front
      if (cannotTake || falls || cannotHold) out.add('cravada')
    }
    // rei à frente, em xeque, e uma peça atrás dele que cai em seguida
    if (a.inCheck() && next && next.from === m.to && next.captured && 'brq'.includes(m.piece) && reply?.piece === 'k' && inLine(m.to, reply.from, next.to)) out.add('espeto')

    for (const row of a.board()) for (const s of row) {
      if (!s || s.color !== me || s.square === m.to || !'brq'.includes(s.type)) continue
      const king = kingSquare(a, opp)
      const opened = (t: Square) => a.attackers(t, me).includes(s.square) && !b.attackers(t, me).includes(s.square) && between(s.square, t, m.from)
      if (king && opened(king)) out.add('ataqueDescoberto')
      else if (next && next.from === s.square && next.captured && b.get(next.to as Square)?.color === opp && opened(next.to as Square)) out.add('ataqueDescoberto')
    }
    const k = kingSquare(a, opp)
    if (k && a.attackers(k, me).length >= 2) out.add('xequeDuplo')
    if (m.promotion) out.add('promocao')
    if (i === 0 && m.captured && m.captured !== 'p' && b.attackers(m.to as Square, opp).length === 0) out.add('pecaSolta')

    if (reply && next && follow) {
      const target = next.to as Square
      // o alvo já estava lá e continua parado
      const still = b.get(target)?.color === opp && reply.to !== next.to && reply.from !== next.to
      // capturei quem defendia; ele retoma, e outra peça minha leva o que ficou sem defesa
      if (m.captured && reply.to === m.to && next.captured && still && next.from !== m.to && !a.inCheck() && !/#/.test(next.san) && b.attackers(target, opp).includes(m.to as Square) && follow.attackers(target, opp).length === 0) out.add('eliminacaoDefensor')
      // o adversário tomou a peça entregue: ela tirou o defensor do lugar ou trouxe o alvo para a casa ruim
      if (reply.captured && reply.to === m.to) {
        const forkNext = forkAt(safeChess(steps[i + 2].after), target, opp)
        const lured = (reply.piece === 'k' && /[+#]/.test(next.san)) || next.to === reply.to || forkNext?.some((t) => t.sq === reply.to)
        if (lured && next.to !== reply.to) out.add('atracao')
        else if (still && next.captured && next.captured !== 'p' && !/#/.test(next.san) && VALUE[m.captured ?? 'k'] !== VALUE[m.piece] && b.attackers(target, me).length <= 1 && a.attackers(target, opp).includes(reply.from as Square) && !follow.attackers(target, opp).length) out.add('desvio')
      } 
    }
    // material entregue de verdade: continua faltando depois do lance seguinte
    if (i >= 2) low = Math.min(low, balance(a, me) - start)
    if (a.isCheckmate()) {
      out.add('mate')
      const kq = kingSquare(a, opp)!
      const home = opp === 'w' ? '1' : '8'
      if ('rq'.includes(a.get(m.to as Square)?.type ?? '') && kq[1] === home && m.to[1] === home && walled(a, kq, opp)) out.add('primeiraFileira')
      if (m.piece === 'n' && neighbours(kq).every((s) => a.get(s as Square)?.color === opp)) out.add('mateAbafado')
    }
  }
  if (low <= -2 && !out.has('promocao')) out.add('sacrificio')
  return [...out]
}

/** Rei preso atrás dos próprios peões ou peças. */
const walled = (a: Chess, k: string, c: Color) => neighbours(k).filter((s) => s[1] !== k[1]).every((s) => a.get(s as Square)?.color === c)
const F = 'abcdefgh'
const xy = (s: string): [number, number] => [F.indexOf(s[0]), Number(s[1]) - 1]
function neighbours(sq: string): string[] {
  const [f, r] = xy(sq)
  const out: string[] = []
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) if ((df || dr) && f + df >= 0 && f + df < 8 && r + dr >= 0 && r + dr < 8) out.push(F[f + df] + (r + dr + 1))
  return out
}
/** `mid` está no segmento aberto entre a e b? */
function between(a: string, b: string, mid: string): boolean {
  const [x1, y1] = xy(a), [x2, y2] = xy(b), [x, y] = xy(mid)
  return (x - x1) * (y2 - y1) === (y - y1) * (x2 - x1) && x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && y >= Math.min(y1, y2) && y <= Math.max(y1, y2) && mid !== a && mid !== b
}
/** `far` está atrás de `front`, na linha que sai de `from`? */
const inLine = (from: string, front: string, far: string) => between(from, far, front)
