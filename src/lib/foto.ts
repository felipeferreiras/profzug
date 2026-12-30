/**
 * Lê a posição de uma imagem de tabuleiro (captura de tela ou diagrama reto), no próprio aparelho.
 * 1. acha o quadriculado pelas quinas das casas; 2. separa cada peça do fundo da casa;
 * 3. compara a silhueta com modelos. É um palpite: quem importa sempre confere e corrige.
 */
import SIL from '../data/silhuetas.json'

export interface Img { data: Uint8ClampedArray | Uint8Array; w: number; h: number }
export interface Box { x: number; y: number; s: number }
/** `s` é o lado de uma casa. */
export interface Read { box: Box; /** 64 casas, da quina de cima à esquerda da imagem, linha a linha */ cells: (string | null)[]; /** casas em que o palpite é fraco */ doubt: number[] }

export const N = 32
export const TYPES = ['K', 'Q', 'R', 'B', 'N', 'P'] as const
type Type = (typeof TYPES)[number]
export interface Sil { bits: Uint8Array; /** altura e largura da peça em relação à casa */ h: number; w: number; /** quanto do miolo é claro, 0 a 255 */ lum: number; /** uma seta ou marca passa por cima */ over: boolean }

export function gray(im: Img): Float32Array {
  const g = new Float32Array(im.w * im.h)
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * im.data[j] + 0.587 * im.data[j + 1] + 0.114 * im.data[j + 2]
  return g
}
function shrink(g: Float32Array, w: number, h: number, k: number) {
  const W = Math.floor(w / k), H = Math.floor(h / k)
  const o = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0
    for (let b = Math.floor(y * k); b < Math.floor((y + 1) * k); b++) for (let a = Math.floor(x * k); a < Math.floor((x + 1) * k); a++) { s += g[b * w + a]; n++ }
    o[y * W + x] = s / Math.max(1, n)
  }
  return { g: o, w: W, h: H }
}
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] }

const PAIRS = [[1, 1], [2, 4], [3, 2], [3, 5], [4, 1], [4, 4], [5, 3]]
/** Quanto as quinas das 64 casas se alternam entre claro e escuro. */
function checker(g: Float32Array, w: number, x0: number, y0: number, s: number): number {
  const d = Math.max(1, s * 0.1)
  // alguns pares de vizinhas já descartam quase todo lugar que não é tabuleiro; ficam longe das coordenadas
  const q = (r: number, c: number) => g[Math.floor(y0 + r * s + d) * w + Math.floor(x0 + c * s + d)]
  let plus = 0, minus = 0
  for (const [r, c] of PAIRS) { const t = (q(r, c) - q(r, c + 1)) * ((r + c) % 2 ? -1 : 1); if (t > 8) plus++; else if (t < -8) minus++ }
  if (Math.max(plus, minus) < 5) return 0
  const a: number[] = [], b: number[] = []
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const l = (r + c) % 2 ? b : a
    const x = x0 + c * s, y = y0 + r * s
    l.push(g[Math.floor(y + d) * w + Math.floor(x + d)], g[Math.floor(y + d) * w + Math.floor(x + s - d)], g[Math.floor(y + s - d) * w + Math.floor(x + d)], g[Math.floor(y + s - d) * w + Math.floor(x + s - d)])
  }
  const m = median(a), n = median(b)
  const diff = Math.abs(m - n)
  if (diff < 12) return 0
  const mid = (m + n) / 2, up = m > n
  let ok = 0
  for (const v of a) if (v > mid === up) ok++
  for (const v of b) if (v < mid === up) ok++
  return ok / (a.length + b.length)
}
/** Acha o tabuleiro. Só imagens retas: foto em ângulo devolve null. */
export function findBoard(im: Img): Box | null {
  const g = gray(im)
  const k = Math.max(1, Math.min(im.w, im.h) / 110)
  const t = shrink(g, im.w, im.h, k)
  let best = { v: 0, x: 0, y: 0, s: 0 }
  const top = Math.min(t.w, t.h) / 8
  for (let s = top; s >= Math.max(5, top * 0.35); s -= 0.2) {
    const step = 1
    for (let y = 0; y + 8 * s <= t.h + 0.01; y += step) for (let x = 0; x + 8 * s <= t.w + 0.01; x += step) {
      const v = checker(t.g, t.w, x, y, s * 0.9999)
      // empate vai para o tabuleiro maior, que apareceu antes
      if (v > best.v + 0.004) best = { v, x, y, s }
    }
  }
  if (best.v < 0.86) return null
  return refine(g, im, refine(g, im, { x: best.x * k, y: best.y * k, s: best.s * k }, k * 2.5), 2)
}
/** Encaixa as linhas internas nas mudanças de cor mais fortes. */
function refine(g: Float32Array, im: Img, b: Box, reach: number): Box {
  const col = new Float32Array(im.w + 1), row = new Float32Array(im.h + 1)
  const X0 = Math.max(0, Math.floor(b.x)), X1 = Math.min(im.w, Math.ceil(b.x + 8 * b.s)), Y0 = Math.max(0, Math.floor(b.y)), Y1 = Math.min(im.h, Math.ceil(b.y + 8 * b.s))
  for (let y = Y0; y < Y1; y++) for (let x = Math.max(1, X0); x < X1; x++) col[x] += Math.min(40, Math.abs(g[y * im.w + x] - g[y * im.w + x - 1]))
  for (let y = Math.max(1, Y0); y < Y1; y++) for (let x = X0; x < X1; x++) row[y] += Math.min(40, Math.abs(g[y * im.w + x] - g[(y - 1) * im.w + x]))
  const at = (l: Float32Array, p: number) => { const i = Math.round(p); return Math.max(l[i] ?? 0, 0.8 * (l[i - 1] ?? 0), 0.8 * (l[i + 1] ?? 0)) }
  const st = Math.max(0.25, reach / 10)
  let o = { v: -1, ...b }
  for (let ds = -reach / 4; ds <= reach / 4; ds += st / 4) {
    const s = b.s + ds
    const fit = (l: Float32Array, p0: number, max: number) => {
      let m = { v: -1, p: p0 }
      for (let d = -reach; d <= reach; d += st) {
        const p = p0 + d
        if (p < -1 || p + 8 * s > max + 1) continue
        let v = 0
        for (let i = 1; i < 8; i++) v += at(l, p + i * s)
        if (v > m.v) m = { v, p }
      }
      return m
    }
    const x = fit(col, b.x, im.w), y = fit(row, b.y, im.h)
    if (x.v >= 0 && y.v >= 0 && x.v + y.v > o.v) o = { v: x.v + y.v, x: x.p, y: y.p, s }
  }
  return { x: Math.max(0, o.x), y: Math.max(0, o.y), s: o.s }
}

/** A silhueta de uma casa: tudo o que o fundo não alcança a partir da borda. null quando a casa está vazia. */
/** `squares`: as duas cores do tabuleiro; a letra da coordenada usa a cor da outra casa. `arrows`: cor viva é seta, não peça. */
export function silhouette(im: Img, bx: number, by: number, s: number, squares: number[][] = [], arrows = false): Sil | null {
  const M = 48, pad = 0.05
  const px = new Float32Array(M * M * 3)
  const at = (x: number, y: number) => { const X = Math.max(0, Math.min(im.w - 1, x)), Y = Math.max(0, Math.min(im.h - 1, y)); return (Y * im.w + X) * 4 }
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const j = at(Math.floor(bx + s * (pad + ((x + 0.5) / M) * (1 - 2 * pad))), Math.floor(by + s * (pad + ((y + 0.5) / M) * (1 - 2 * pad))))
    for (let c = 0; c < 3; c++) px[(y * M + x) * 3 + c] = im.data[j + c]
  }
  // cor do fundo: mediana da moldura da casa
  const ring: number[][] = [[], [], []]
  for (let i = 0; i < M; i++) for (const p of [i, (M - 1) * M + i, i * M, i * M + M - 1, M + i, i * M + 1]) for (let c = 0; c < 3; c++) ring[c].push(px[p * 3 + c])
  const bg = ring.map(median)
  const far = (i: number) => Math.max(Math.abs(px[i * 3] - bg[0]), Math.abs(px[i * 3 + 1] - bg[1]), Math.abs(px[i * 3 + 2] - bg[2]))
  const inked = new Set<number>()
  const paint = (i: number) => {
    const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]
    // coordenada mora nos cantos; no miolo, peça creme sobre casa creme não pode sumir
    const edge = (v: number) => v < M * 0.26 || v >= M * 0.74
    if (edge(i % M) && edge((i / M) | 0) && squares.some((q) => Math.max(Math.abs(r - q[0]), Math.abs(g - q[1]), Math.abs(b - q[2])) < 24)) return true
    if (!arrows || Math.max(r, g, b) - Math.min(r, g, b) <= 50) return false
    inked.add(i)
    return true
  }
  const out = new Uint8Array(M * M)
  const todo: number[] = []
  const see = (x: number, y: number) => { const i = y * M + x; if (x >= 0 && y >= 0 && x < M && y < M && !out[i] && (far(i) < 26 || paint(i))) { out[i] = 1; todo.push(i) } }
  for (let i = 0; i < M; i++) { see(i, 0); see(i, M - 1); see(0, i); see(M - 1, i) }
  while (todo.length) { const i = todo.pop()!; const x = i % M, y = (i / M) | 0; see(x + 1, y); see(x - 1, y); see(x, y + 1); see(x, y - 1) }
  // fica o maior pedaço: letra e número de coordenada saem
  const id = new Int32Array(M * M)
  let big = { id: 0, n: 0 }
  for (let i = 0, k = 0; i < M * M; i++) if (!out[i] && !id[i]) {
    k++
    let n = 0
    const st = [i]
    id[i] = k
    while (st.length) {
      const j = st.pop()!, x = j % M, y = (j / M) | 0
      n++
      for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const q = b * M + a; if (a >= 0 && b >= 0 && a < M && b < M && !out[q] && !id[q]) { id[q] = k; st.push(q) } }
    }
    if (n > big.n) big = { id: k, n }
  }
  if (big.n < M * M * 0.08) return null
  let x0 = M, x1 = 0, y0 = M, y1 = 0
  const lum: number[] = []
  for (let i = 0; i < M * M; i++) if (id[i] === big.id) {
    const x = i % M, y = (i / M) | 0
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    // o contorno não diz a cor da peça: só o miolo conta
    const inside = [1, 2, 3].every((d) => id[i - d] === big.id && id[i + d] === big.id && id[i - d * M] === big.id && id[i + d * M] === big.id)
    if (inside) lum.push(0.299 * px[i * 3] + 0.587 * px[i * 3 + 1] + 0.114 * px[i * 3 + 2])
  }
  const H = y1 - y0 + 1, W = x1 - x0 + 1
  // peça tem altura; marca de lance possível é um ponto pequeno no meio
  if (H < M * 0.4 || W < M * 0.2) return null
  const bits = new Uint8Array(N * N)
  const f = H / N
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = Math.floor((x0 + x1 + 1) / 2 + (x + 0.5 - N / 2) * f), Y = Math.floor(y0 + (y + 0.5) * f)
    if (X >= 0 && X < M && Y < M && id[Y * M + X] === big.id) bits[y * N + x] = 1
  }
  return { bits, h: (H / M) * (1 - 2 * pad), w: (W / M) * (1 - 2 * pad), lum: lum.length ? lum.reduce((a, v) => a + (v > 110 ? 255 : 0), 0) / lum.length : 128, over: inked.size > M * M * 0.02 }
}

export const packBits = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 4) s += (b[i] * 8 + b[i + 1] * 4 + b[i + 2] * 2 + b[i + 3]).toString(16); return s }
const unpackBits = (s: string) => Uint8Array.from([...s].flatMap((c) => { const v = parseInt(c, 16); return [v >> 3 & 1, v >> 2 & 1, v >> 1 & 1, v & 1] }))
interface Model { t: Type; bits: Uint8Array; h: number; w: number }
export const MODELS: Model[] = (SIL as unknown as [Type, string, number, number][]).map(([t, b, h, w]) => ({ t, bits: unpackBits(b), h, w }))

function cost(a: Sil, m: Model): number {
  let and = 0, or = 0
  for (let i = 0; i < a.bits.length; i++) { and += a.bits[i] & m.bits[i]; or += a.bits[i] | m.bits[i] }
  return 1 - and / or + 0.35 * Math.abs(a.w / a.h - m.w / m.h) + 0.25 * Math.abs(a.h - m.h)
}
/** Custo de cada tipo: o do modelo mais parecido. */
export function rank(a: Sil, models = MODELS): Record<Type, number> {
  const r = Object.fromEntries(TYPES.map((t) => [t, 9])) as Record<Type, number>
  for (const m of models) r[m.t] = Math.min(r[m.t], cost(a, m))
  return r
}
/** O corte que melhor separa as peças em dois grupos de claridade (Otsu). */
function split(l: number[]): number {
  let best = { v: 0, at: 128 }
  for (let at = 40; at <= 215; at += 5) {
    const a = l.filter((x) => x <= at), b = l.filter((x) => x > at)
    if (!a.length || !b.length) continue
    const m = (q: number[]) => q.reduce((x, y) => x + y, 0) / q.length
    const v = a.length * b.length * (m(a) - m(b)) ** 2
    if (v > best.v) best = { v, at }
  }
  return best.at
}
export function readCells(im: Img, box: Box, models = MODELS): Read {
  const tone = (odd: number) => [0, 1, 2].map((c) => median(Array.from({ length: 64 }, (_, i) => i).filter((i) => ((i % 8) + (i >> 3)) % 2 === odd).flatMap((i) => [0.12, 0.88].map((d) => {
    const X = Math.floor(box.x + ((i % 8) + 0.5) * box.s), Y = Math.floor(box.y + ((i >> 3) + d) * box.s)
    return im.data[(Math.max(0, Math.min(im.h - 1, Y)) * im.w + Math.max(0, Math.min(im.w - 1, X))) * 4 + c]
  }))))
  const squares = [tone(0), tone(1)]
  const look = (arrows: boolean) => Array.from({ length: 64 }, (_, i) => silhouette(im, box.x + (i % 8) * box.s, box.y + ((i / 8) | 0) * box.s, box.s, squares, arrows))
  const all = look(false), plain = look(true)
  const n = (l: (Sil | null)[]) => l.filter((x) => x).length
  // seta passa por poucas casas; cor viva em muitas é das próprias peças (madeira, por exemplo), e aí ela fica
  const sil = plain.filter((x) => x?.over).length <= n(all) * 0.3 && n(plain) >= n(all) * 0.7 ? plain : all
  const cut = split(sil.filter((x) => !!x).map((x) => x!.lum))
  const doubt = new Set<number>()
  const cells: (string | null)[] = Array(64).fill(null)
  const groups = (['w', 'b'] as const).map((c) => cluster(sil.flatMap((x, i) => (x && !x.over && (x.lum > cut ? 'w' : 'b') === c ? [{ i, s: x }] : [])), models))
  const [w, b] = groups.map((g, k) => plans(g, sil.some((x) => x?.over && x.lum > cut === !k)))
  // o mesmo tipo tem a mesma forma nas duas cores: escolhe o par de leituras que mais concorda
  const near = groups[0].map((x) => groups[1].map((y) => apart(x.s, y.s)))
  const both: { v: number; p: Plan; q: Plan }[] = []
  for (const p of w) for (const q of b) {
    let v = p.v + q.v
    p.t.forEach((t, i) => q.t.forEach((u, j) => { v += t === u ? 1.5 * near[i][j] : 2 * Math.max(0, 0.25 - near[i][j]) }))
    both.push({ v, p, q })
  }
  both.sort((x, y) => x.v - y.v)
  const top = both[0]
  groups.forEach((gs, k) => gs.forEach((g, i) => {
    const t = (k ? top.q : top.p).t[i]
    // quanto pior fica a leitura inteira se este grupo for outra peça
    const other = both.find((x) => (k ? x.q : x.p).t[i] !== t)
    const weak = (other && other.v - top.v < 0.12) || g.r[t] > 0.3
    for (const c of g.at) { cells[c] = (k ? 'b' : 'w') + t; if (weak) doubt.add(c) }
  }))
  // peça riscada por seta não ajuda a ler as outras: é lida depois, sozinha, e sempre fica em dúvida
  sil.forEach((x, i) => {
    if (!x?.over) return
    const r = rank(x, models), k = x.lum > cut ? 0 : 1, t = (k ? top.q : top.p).t
    const v = (y: Type) => { const j = t.indexOf(y); return y === 'K' && j >= 0 ? 9 : j >= 0 ? Math.min(r[y], apart(x, groups[k][j].s)) : r[y] }
    cells[i] = (k ? 'b' : 'w') + [...TYPES].sort((a, b) => v(a) - v(b))[0]
    doubt.add(i)
  })
  return { box, cells, doubt: [...doubt].sort((x, y) => x - y) }
}
interface Group { s: Sil; at: number[]; r: Record<Type, number> }
interface Plan { v: number; t: Type[] }
/** Diferença entre duas silhuetas da mesma imagem, com até um pixel de folga. */
function apart(a: Sil, b: Sil): number {
  let and = 0, or = 0
  for (let i = 0; i < a.bits.length; i++) { and += a.bits[i] & b.bits[i]; or += a.bits[i] | b.bits[i] }
  return 1 - and / or + Math.abs(a.h - b.h) + Math.abs(a.w - b.w)
}
/** Peças iguais da mesma cor viram um grupo só: a leitura é do grupo, não de cada casa. */
function cluster(l: { i: number; s: Sil }[], models: Model[]): Group[] {
  let g = l.map((x) => ({ s: x.s, at: [x.i] }))
  for (;;) {
    let m = { d: 9, a: 0, b: 0 }
    for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) { const d = apart(g[a].s, g[b].s); if (d < m.d) m = { d, a, b } }
    if (g.length < 2 || (m.d > 0.1 && g.length <= 6)) break
    const [big, small] = g[m.a].at.length >= g[m.b].at.length ? [m.a, m.b] : [m.b, m.a]
    g = g.flatMap((x, i) => (i === small ? [] : i === big ? [{ s: x.s, at: [...x.at, ...g[small].at] }] : [x]))
  }
  return g.map((x) => ({ ...x, r: rank(x.s, models) }))
}
/** As leituras possíveis de uma cor, da melhor para a pior: grupos diferentes tendem a ser peças diferentes, e há um rei só. */
function plans(g: Group[], open: boolean): Plan[] {
  const out: Plan[] = []
  const step = (i: number, v: number, t: Type[]) => {
    if (i === g.length) { out.push({ v: v + (g.length && !open && !t.includes('K') ? 1 : 0), t }); return }
    for (const x of TYPES) {
      // dois grupos do mesmo tipo: acontece quando a casa está destacada e a borda sai diferente
      const j = t.indexOf(x)
      if (j >= 0 && (x === 'K' || i > 5)) continue
      const twin = j >= 0 ? 0.05 + apart(g[i].s, g[j].s) : 0
      const n = g[i].at.length + (j >= 0 && x !== 'P' ? g[j].at.length : 0)
      // promoção existe, mas é rara: pesa contra, não proíbe
      const odd = x === 'K' ? (n - 1) * 1 : x === 'Q' ? (n - 1) * 0.25 : x === 'P' ? Math.max(0, n - 8) + g[i].at.filter((c) => c < 8 || c >= 56).length : Math.max(0, n - 2) * 0.25
      step(i + 1, v + g[i].r[x] + twin + odd - (x === 'P' ? Math.min(n - 1, 4) * 0.06 : 0), [...t, x])
    }
  }
  step(0, 0, [])
  return out.sort((a, b) => a.v - b.v).slice(0, 60)
}
export function readBoard(im: Img, box?: Box): Read | null {
  const b = box ?? findBoard(im)
  return b && readCells(im, b)
}
/** O tabuleiro foi mostrado do lado das pretas? Vale o lado em que está a maior parte dos peões e o rei de cada cor. */
export function fromBlack(cells: (string | null)[]): boolean {
  let v = 0
  cells.forEach((p, i) => {
    if (!p) return
    const down = ((i / 8) | 0) - 3.5
    if (p[1] === 'P' || p[1] === 'K') v += (p[0] === 'w' ? down : -down) * (p[1] === 'K' ? 2 : 1)
  })
  return v < 0
}
