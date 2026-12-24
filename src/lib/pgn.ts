/**
 * Árvore de partida com variantes, comentários, NAGs e desenhos (formato Lichess: [%cal] / [%csl]).
 * Parser e serializador PGN próprios (chess.js não guarda variantes).
 */
import { Chess } from 'chess.js'
import { START_FEN, safeChess } from './chessutil'

export interface Shape {
  orig: string
  dest?: string
  brush: 'G' | 'R' | 'B' | 'Y' | 'O' | 'P'
}
export interface GNode {
  id: string
  ply: number
  san: string | null // null na raiz
  uci: string | null
  fen: string
  comment: string
  nags: number[]
  shapes: Shape[]
  clock?: number // segundos restantes após o lance
  children: GNode[]
}
export interface GameTree {
  headers: Record<string, string>
  root: GNode
  /** O texto passou dos limites e a partida foi cortada. */
  truncated?: boolean
}

let seq = 0
const nid = () => 'n' + (++seq).toString(36)

export function newRoot(fen = START_FEN): GNode {
  const ch = safeChess(fen)
  const parts = ch.fen().split(' ')
  const ply = (Number(parts[5]) - 1) * 2 + (parts[1] === 'b' ? 1 : 0)
  return { id: nid(), ply, san: null, uci: null, fen: ch.fen(), comment: '', nags: [], shapes: [], children: [] }
}

export function newTree(fen = START_FEN, headers: Record<string, string> = {}): GameTree {
  return { headers, root: newRoot(fen) }
}

/** Adiciona (ou reaproveita) filho com o lance dado. Retorna o nó filho ou null se ilegal. */
export function addMove(parent: GNode, move: string | { from: string; to: string; promotion?: string }): GNode | null {
  const ch = safeChess(parent.fen)
  let m
  try {
    m = ch.move(move as never)
  } catch {
    return null
  }
  if (!m) return null
  const uci = m.from + m.to + (m.promotion ?? '')
  const existing = parent.children.find((c) => c.uci === uci)
  if (existing) return existing
  const node: GNode = { id: nid(), ply: parent.ply + 1, san: m.san, uci, fen: ch.fen(), comment: '', nags: [], shapes: [], children: [] }
  parent.children.push(node)
  return node
}

export function findPath(root: GNode, id: string): GNode[] | null {
  if (root.id === id) return [root]
  for (const c of root.children) {
    const p = findPath(c, id)
    if (p) return [root, ...p]
  }
  return null
}
export function mainline(root: GNode): GNode[] {
  const out = [root]
  let n = root
  while (n.children.length) {
    n = n.children[0]
    out.push(n)
  }
  return out
}
export function findNode(root: GNode, id: string): GNode | null {
  const p = findPath(root, id)
  return p ? p[p.length - 1] : null
}
export function deleteNode(root: GNode, id: string) {
  const path = findPath(root, id)
  if (!path || path.length < 2) return
  const parent = path[path.length - 2]
  parent.children = parent.children.filter((c) => c.id !== id)
}
export function promoteVariation(root: GNode, id: string) {
  const path = findPath(root, id)
  if (!path || path.length < 2) return
  const parent = path[path.length - 2]
  const i = parent.children.findIndex((c) => c.id === id)
  if (i > 0) {
    const [n] = parent.children.splice(i, 1)
    parent.children.unshift(n)
  }
}
export function cloneTree(t: GameTree): GameTree {
  return JSON.parse(JSON.stringify(t))
}

/* ───────────── comentários: extrai [%cal], [%csl], [%clk] ───────────── */
function parseCommentBody(raw: string): { text: string; shapes: Shape[]; clock?: number } {
  const shapes: Shape[] = []
  let clock: number | undefined
  let text = raw.replace(/\[%(cal|csl)\s([^\][]*)\]/g, (_, kind: string, body: string) => {
    for (const tok of body.split(',').map((s) => s.trim()).filter(Boolean)) {
      const brush = (tok[0] as Shape['brush']) || 'G'
      if (kind === 'cal' && tok.length >= 5) shapes.push({ brush, orig: tok.slice(1, 3), dest: tok.slice(3, 5) })
      else if (kind === 'csl' && tok.length >= 3) shapes.push({ brush, orig: tok.slice(1, 3) })
    }
    return ''
  })
  text = text.replace(/\[%clk\s+([\d:.]+)\]/g, (_, t: string) => {
    const p = t.split(':').map(Number)
    clock = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0]
    return ''
  })
  text = text.replace(/\[%[^\][]*\]/g, '').replace(/\s+/g, ' ').trim()
  return { text, shapes, clock }
}

const NAG_SYM: Record<string, number> = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 }
export const NAG_TXT: Record<number, string> = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!', 10: '=', 13: '∞', 14: '⩲', 15: '⩱', 16: '±', 17: '∓', 18: '+−', 19: '−+' }

/** Divide um arquivo com várias partidas. */
export function splitPgn(text: string): string[] {
  const t = text.replace(/\r/g, '').trim()
  if (!t) return []
  const games: string[] = []
  let cur: string[] = []
  let inMoves = false
  for (const line of t.split('\n')) {
    if (line.startsWith('[') && inMoves) {
      games.push(cur.join('\n'))
      cur = []
      inMoves = false
    }
    if (!line.startsWith('[') && line.trim()) inMoves = true
    cur.push(line)
  }
  if (cur.join('').trim()) games.push(cur.join('\n'))
  return games
}

/**
 * Limites por partida: PGN também chega por link, e um texto malicioso travaria a aba.
 * As expressões abaixo evitam padrões que releem o texto inteiro a cada caractere.
 */
export const MAX_MOVES = 5000
const MAX_DEPTH = 1000 // meios-lances numa linha só
const MAX_NEST = 100
const MAX_NAGS = 8
const MAX_SHAPES = 100

export function parsePgn(pgn: string): GameTree {
  const headers: Record<string, string> = {}
  const body = pgn.replace(/\r/g, '').replace(/^[ \t]*\[(\w{1,60})[ \t]+"((?:[^"\\\n]|\\.)*)"\][ \t]*$/gm, (_, k: string, v: string) => {
    headers[k] = v.replace(/\\"/g, '"')
    return ''
  })
  const startFen = headers.FEN || START_FEN
  const root = newRoot(startFen)
  // tokens
  const re = /\{([^}]*)\}?|;([^\n]*)|(\()|(\))|\$(\d+)|(\d+\.(?:\.\.)?)|(1-0|0-1|1\/2-1\/2|\*)|([^\s(){};]+)/g
  const stack: { parent: GNode; last: GNode }[] = []
  const parentOf = new Map<GNode, GNode>()
  let tries = 0
  let truncated = false
  let parent: GNode = root // nó a partir do qual o próximo lance é jogado
  let last: GNode = root // último nó criado (para comentários/NAGs)
  let m: RegExpExecArray | null
  while ((m = re.exec(body))) {
    if (m[1] !== undefined || m[2] !== undefined) {
      const c = parseCommentBody(m[1] ?? m[2])
      if (c.text) last.comment = last.comment ? last.comment + ' ' + c.text : c.text
      for (const s of c.shapes) if (last.shapes.length < MAX_SHAPES) last.shapes.push(s)
      if (c.clock !== undefined) last.clock = c.clock
    } else if (m[3]) {
      // variante: alternativa ao último lance → parte do pai do último
      if (stack.length >= MAX_NEST) {
        truncated = true
        break
      }
      stack.push({ parent, last })
      parent = parentOf.get(last) ?? root
      last = parent
    } else if (m[4]) {
      const s = stack.pop()
      if (s) {
        parent = s.parent
        last = s.last
      }
    } else if (m[5]) {
      if (last.nags.length < MAX_NAGS) last.nags.push(Number(m[5]))
    } else if (m[6] || m[7]) {
      // número de lance / resultado: ignora
    } else if (m[8]) {
      let tok = m[8]
      const nag = tok.match(/(!!|\?\?|!\?|\?!|!|\?)$/)
      if (nag) tok = tok.slice(0, -nag[1].length)
      tok = tok.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O').replace(/[+#]$/, '')
      if (!tok || tok.length > 12) continue
      // conta também os ilegais: testar cada um custa o mesmo
      if (++tries > MAX_MOVES || parent.ply - root.ply >= MAX_DEPTH) {
        truncated = true
        break
      }
      const node = addMove(parent, tok)
      if (!node) continue // token desconhecido/ilegal: ignora
      parentOf.set(node, parent)
      if (nag && node.nags.length < MAX_NAGS) node.nags.push(NAG_SYM[nag[1]])
      parent = node
      last = node
    }
  }
  return truncated ? { headers, root, truncated } : { headers, root }
}

/* ───────────── exportação ───────────── */
function commentStr(n: GNode): string {
  const parts: string[] = []
  const arrows = n.shapes.filter((s) => s.dest).map((s) => s.brush + s.orig + s.dest)
  const circles = n.shapes.filter((s) => !s.dest).map((s) => s.brush + s.orig)
  if (circles.length) parts.push(`[%csl ${circles.join(',')}]`)
  if (arrows.length) parts.push(`[%cal ${arrows.join(',')}]`)
  if (n.comment) parts.push(n.comment.replace(/[{}]/g, ''))
  return parts.length ? ` { ${parts.join(' ')} }` : ''
}
function moveStr(n: GNode, forceNumber: boolean): string {
  const white = n.ply % 2 === 1
  const num = Math.ceil(n.ply / 2)
  const pre = white ? `${num}. ` : forceNumber ? `${num}... ` : ''
  const nags = n.nags.map((g) => (g <= 6 ? NAG_TXT[g] : ` $${g}`)).join('')
  return pre + n.san + nags + commentStr(n)
}
function writeLine(parent: GNode, forceFirst: boolean): string {
  const out: string[] = []
  let node = parent
  let force = forceFirst
  while (node.children.length) {
    const [main, ...alts] = node.children
    out.push(moveStr(main, force))
    force = false
    for (const a of alts) {
      out.push('(' + moveStr(a, true) + (a.children.length ? ' ' + writeLine(a, false) : '') + ')')
      force = true
    }
    if (main.comment || main.shapes.length) force = true
    node = main
  }
  return out.join(' ')
}
export function toPgn(t: GameTree): string {
  const h = { ...t.headers }
  if (t.root.fen !== START_FEN) {
    h.FEN = t.root.fen
    h.SetUp = '1'
  }
  const result = h.Result || '*'
  const head = Object.entries(h)
    .map(([k, v]) => `[${k} "${String(v).replace(/"/g, '\\"')}"]`)
    .join('\n')
  const rootC = commentStr(t.root)
  return (head ? head + '\n\n' : '') + (rootC ? rootC.trim() + ' ' : '') + writeLine(t.root, true) + ' ' + result + '\n'
}

/** PGN simples (só linha principal) a partir de SANs. */
export function sansToTree(sans: string[], fen = START_FEN): GameTree {
  const t = newTree(fen)
  let n = t.root
  for (const s of sans) {
    const c = addMove(n, s)
    if (!c) break
    n = c
  }
  return t
}

export function treeFromChessMoves(moves: string): GameTree {
  return sansToTree(moves.trim().split(/\s+/).filter(Boolean))
}

export { Chess }
