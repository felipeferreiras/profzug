/** Formações de peões com nome: reconhecidas pela posição dos peões, venham da abertura que vierem. */
import { piecesFromFen, safeChess, type Color } from './chessutil'
import type { GameRecord, MyMove } from './record'

export interface Formation {
  id: string
  label: string
  /** planos de quem tem a estrutura (lado A) e de quem joga contra (lado B) */
  a: { who: string; plan: string[] }
  b: { who: string; plan: string[] }
  /** peões do lado A e B vistos com A de brancas; colunas sem peão */
  has: string[]
  opp: string[]
  noA: string
  noB: string
}
export const FORMATIONS: Formation[] = [
  {
    id: 'carlsbad', label: 'Carlsbad (Gambito da Dama Recusado, variante das trocas)', has: ['d4', 'e3'], opp: ['c6', 'd5'], noA: 'c', noB: 'e',
    a: { who: 'quem tem d4 e e3', plan: ['Ataque de minoria: b4 e b5 para criar um peão fraco em c6.', 'Ou f3 e e4, quando as peças apoiam a ruptura.'] },
    b: { who: 'quem tem c6 e d5', plan: ['Cavalo em e4 e peças na ala do rei.', 'Segurar b5 com a5 ou b5 na hora certa; torres na coluna e.'] },
  },
  {
    id: 'maroczy', label: 'Maróczy (peões em c4 e e4)', has: ['c4', 'e4'], opp: ['d6'], noA: 'd', noB: 'c',
    a: { who: 'quem tem c4 e e4', plan: ['Mais espaço: evite trocar peças leves sem motivo.', 'Cavalo em d5 e controle das rupturas b5 e d5.'] },
    b: { who: 'quem joga contra', plan: ['Trocar peças alivia a falta de espaço.', 'Preparar a ruptura b5, ou f5 quando o centro permite.'] },
  },
  {
    id: 'ourico', label: 'Ouriço (a6, b6, d6 e e6)', has: ['a3', 'b3', 'd3', 'e3'], opp: ['c5', 'e5'], noA: 'c', noB: 'd',
    a: { who: 'quem tem o Ouriço', plan: ['Esperar com as peças atrás dos peões e romper com b5 ou d5 (b4 ou d4 de brancas).', 'Dama e torre na coluna c.'] },
    b: { who: 'quem tem espaço', plan: ['Impedir as duas rupturas antes de atacar.', 'Pressionar o peão d e avançar na ala do rei com cuidado.'] },
  },
  {
    id: 'francesa', label: 'Cadeia francesa (d4 e e5 contra d5 e e6)', has: ['d4', 'e5'], opp: ['d5', 'e6'], noA: '', noB: '',
    a: { who: 'quem tem d4 e e5', plan: ['Jogo na ala do rei: f4 e f5, ou peças contra o rei.', 'Manter d4 defendido: é a base da cadeia.'] },
    b: { who: 'quem tem d5 e e6', plan: ['Atacar a base com c5.', 'Romper a ponta com f6. O bispo de e6 costuma ser a pior peça: ative-o ou troque-o.'] },
  },
  {
    id: 'india', label: 'Centro travado da Índia do Rei (d5 e e4 contra d6 e e5)', has: ['d5', 'e4'], opp: ['d6', 'e5'], noA: '', noB: '',
    a: { who: 'quem tem d5 e e4', plan: ['Jogo na ala da dama: c4 e c5 para abrir a coluna c.', 'Cuidado com o ataque na ala do rei.'] },
    b: { who: 'quem tem d6 e e5', plan: ['Romper com f5 e avançar na ala do rei.', 'O cavalo costuma ir para f4 ou g6.'] },
  },
  {
    id: 'siciliana', label: 'Siciliana aberta (peão e contra peão d)', has: ['e4'], opp: ['d6'], noA: 'd', noB: 'c',
    a: { who: 'quem tem o peão e4', plan: ['Iniciativa: o tempo conta mais que os peões.', 'Casa d5 para o cavalo; avanço dos peões do lado do rei se os roques forem opostos.'] },
    b: { who: 'quem tem o peão d6', plan: ['Pressão na coluna c semiaberta.', 'A ruptura d5, se funcionar, resolve o jogo.'] },
  },
]
const flip = (sq: string) => sq[0] + (9 - Number(sq[1]))

/** Formações presentes, dizendo se `me` está do lado A. */
export function formationsOf(fen: string, me: Color): { id: string; side: 'a' | 'b' }[] {
  const pawns: Record<Color, Set<string>> = { w: new Set(), b: new Set() }
  for (const { sq, p } of piecesFromFen(fen)) if (p[1] === 'P') pawns[p[0] as Color].add(sq)
  const out: { id: string; side: 'a' | 'b' }[] = []
  for (const f of FORMATIONS) for (const c of ['w', 'b'] as const) {
    const o: Color = c === 'w' ? 'b' : 'w'
    const v = (sq: string) => (c === 'w' ? sq : flip(sq))
    const none = (set: Set<string>, files: string) => ![...set].some((s) => files.includes(s[0]) && files)
    if (f.has.every((s) => pawns[c].has(v(s))) && f.opp.every((s) => pawns[o].has(v(s))) && none(pawns[c], f.noA) && none(pawns[o], f.noB)) out.push({ id: f.id, side: c === me ? 'a' : 'b' })
  }
  // Maróczy é um caso da siciliana aberta: fica só o nome mais específico
  return out.some((x) => x.id === 'maroczy' || x.id === 'ourico') ? out.filter((x) => x.id !== 'siciliana') : out
}

const memo = new WeakMap<GameRecord, Map<string, MyMove[]>>()
/** Lances do aluno em cada formação da partida (chave "id:lado"). */
function movesIn(g: GameRecord): Map<string, MyMove[]> {
  const hit = memo.get(g)
  if (hit) return hit
  const out = new Map<string, MyMove[]>()
  const ch = safeChess()
  const my = new Map(g.my.map((m) => [m.ply, m]))
  g.moves.forEach((san, i) => {
    const m = my.get(i + 1)
    if (m) for (const f of formationsOf(ch.fen(), g.color)) {
      const k = f.id + ':' + f.side
      out.set(k, [...(out.get(k) ?? []), m])
    }
    try {
      ch.move(san)
    } catch {
      /* partida cortada */
    }
  })
  memo.set(g, out)
  return out
}
export function formationReport(games: GameRecord[]) {
  return FORMATIONS.flatMap((f) => (['a', 'b'] as const).map((side) => {
    const l = games.map((g) => ({ g, m: movesIn(g).get(f.id + ':' + side) ?? [] })).filter((x) => x.m.length >= 4)
    const all = l.flatMap((x) => x.m)
    const pts = l.reduce((x, y) => x + (y.g.result === 'win' ? 1 : y.g.result === 'draw' ? 0.5 : 0), 0)
    const ex = l.sort((x, y) => y.g.date - x.g.date)[0]
    return { f, side, games: l.length, score: l.length ? Math.round((pts / l.length) * 100) : 0, loss: all.length ? Math.round((all.reduce((x, m) => x + m.loss, 0) / all.length) * 10) / 10 : 0, moves: all.length, example: ex && { game: ex.g, move: ex.m[0] } }
  })).filter((r) => r.games).sort((a, b) => b.games - a.games)
}

export interface StructureQ { fen: string; id: string; side: 'a' | 'b'; pawns: string[] }
/** Posições com uma só estrutura reconhecida e peças suficientes para haver plano. */
export function structureQuiz(fens: string[]): StructureQ[] {
  const out: StructureQ[] = []
  for (const fen of new Set(fens)) {
    const men = piecesFromFen(fen).filter((x) => !/[PK]$/.test(x.p)).length
    if (men < 6) continue
    const me = fen.split(' ')[1] as Color
    const hit = formationsOf(fen, me)
    if (hit.length !== 1) continue
    const f = FORMATIONS.find((x) => x.id === hit[0].id)!
    const v = (sq: string) => ((me === 'w') === (hit[0].side === 'a') ? sq : flip(sq))
    out.push({ fen, ...hit[0], pawns: [...f.has, ...f.opp].map(v) })
  }
  return out
}
