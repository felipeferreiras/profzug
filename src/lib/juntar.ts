/**
 * Junta o progresso de dois aparelhos. Compara os dois com a última versão que ambos conheciam (base):
 * o que só um lado mudou, vale; o que os dois mudaram, soma, fica com o maior ou com o mais recente, conforme o tipo.
 */
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

export function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]))
  if (!isObj(a) || !isObj(b)) return false
  // campo ausente e campo undefined são a mesma coisa depois de gravar
  const ks = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of ks) if (!igual(a[k], b[k])) return false
  return true
}

/** Contagens: o que cada aparelho somou desde a base se soma de novo. */
const SOMA = /^(xp|activity\..*|learn\..*|time\..*|puzzle\.(attempts|solved|byTheme\..*)|hang\.(ok|total)|labs\..*\.(ok|total)|finals\.[^.]*\.(ok|total)|finalsCourse\..*\.tries|endgames\..*\.tries|origin\.visits\..*|usage\.[^.]*\.n)$/
/** Datas com sinal: negativa quer dizer erro. Vale a mais recente. */
const DATA_SINAL = /\.seen\.[^.]*$/
/** Blocos que só fazem sentido inteiros: fica o mais recente. */
const INTEIRO: [RegExp, (v: Obj) => number][] = [
  [/^(srs|repertoire)\.|^finals\.[^.]*\.srs$/, (v) => Number(v.last ?? 0) || Number(v.reps ?? 0)],
  [/^streak$/, (v) => Date.parse(String(v.last)) / 864e5 + Number(v.days) / 1e6 || 0],
  // missão de dias diferentes: a mais nova; do mesmo dia, a que andou mais. As bandeiras se juntam à parte
  [/^missao$/, (v) => (Date.parse(String(v.day)) || 0) + (Array.isArray(v.passos) ? v.passos.reduce((a: number, p: Obj) => a + Number(p.feitos ?? 0) * 30 + Number(p.secs ?? 0), 0) : 0)],
  // a semana mais nova; na mesma, a que respondeu mais prova. Os selos se juntam à parte
  [/^semana$/, (v) => (Date.parse(String(v.ini)) || 0) + (Array.isArray(v.provas) ? v.provas.reduce((a: number, p: Obj) => a + 100 + (Array.isArray(p.r) ? p.r.length : 0), 0) : 0)],
  [/^(checks|skills|challenge)\.|^tour$|^last$/, (v) => Number(v.at ?? 0)],
  [/^finalsReal\./, (v) => Number(v.n ?? 0)],
  [/^profile$/, (v) => Number(v.scannedAt ?? 0)],
  [/^ciclos\.entry$/, (v) => Date.parse(String(v.day)) || 0],
  // cada conjunto tem número crescente; no mesmo, vale o que andou mais
  [/^ciclos\.cur$/, (v) => Number(v.id ?? 0) * 1e6 + (Array.isArray(v.cycles) ? v.cycles.reduce((a: number, c: Obj) => a + 1000 + Object.keys((c.log as Obj) ?? {}).length, 0) : 0) + (Array.isArray(v.tests) ? v.tests.length : 0)],
]
/** Como reconhecer o mesmo item nas listas. */
const marca = (v: unknown): string => (isObj(v) ? (typeof v.id === 'string' || typeof v.id === 'number' ? `i${v.id}` : typeof v.at === 'number' ? `a${v.at}${v.p ?? v.key ?? ''}` : JSON.stringify(v)) : JSON.stringify(v))
const vazio = (v: unknown) => v === undefined || v === '' || (isObj(v) && !Object.keys(v).length)

/** `semBase`: os dois nunca se viram; não dá para saber quanto do rating é novo, então ele não soma. */
export function juntar(base: unknown, meu: unknown, dele: unknown, caminho = '', semBase = false): unknown {
  if (igual(meu, dele) || igual(dele, base)) return meu
  if (igual(meu, base)) return dele
  // apagar perde para quem mexeu depois
  if (vazio(meu)) return dele
  if (vazio(dele)) return meu
  if (typeof meu === 'number' && typeof dele === 'number') {
    const b = typeof base === 'number' ? base : 0
    if (caminho === 'puzzle.rating') return semBase ? Math.max(meu, dele) : Math.max(100, Math.round(meu + dele - b))
    if (SOMA.test(caminho)) return Math.max(meu, dele, meu + dele - b)
    if (DATA_SINAL.test(caminho)) return Math.abs(meu) >= Math.abs(dele) ? meu : dele
    return caminho.startsWith('settings.') || caminho === 'finalsCourse.level' || caminho === 'plan.minutes' ? meu : Math.max(meu, dele)
  }
  if (Array.isArray(meu) && Array.isArray(dele)) {
    const b = Array.isArray(base) ? base : []
    // pares e quintetos de contagem
    if (/^(learn\.[^.]*\.[^.]*|time\.[^.]*)$/.test(caminho)) return Array.from({ length: Math.max(meu.length, dele.length) }, (_, i) => juntar(b[i] ?? 0, meu[i] ?? 0, dele[i] ?? 0, 'xp'))
    const [mb, mm, md] = [b, meu, dele].map((l) => new Map(l.map((x) => [marca(x), x])))
    const out: unknown[] = []
    for (const k of new Set([...md.keys(), ...mm.keys()])) {
      const [x, m, d] = [mb.get(k), mm.get(k), md.get(k)]
      // sumiu de um lado e o outro não mexeu: foi apagado de propósito
      if (x !== undefined && ((m === undefined && igual(d, x)) || (d === undefined && igual(m, x)))) continue
      out.push(m === undefined ? d : d === undefined ? m : isObj(m) && isObj(d) && typeof m.updated === 'number' ? (Number(d.updated) > m.updated ? d : m) : juntar(x, m, d, `${caminho}.#`, semBase))
    }
    const quando = (v: unknown) => (isObj(v) ? Number(v.at ?? v.date ?? 0) : 0)
    return out.some(quando) ? out.sort((a, c) => quando(a) - quando(c)) : out
  }
  if (isObj(meu) && isObj(dele)) {
    const int = INTEIRO.find(([re]) => re.test(caminho))
    if (int) return int[1](dele) > int[1](meu) ? dele : meu
    // cota de outro dia ou mês: vale a do período mais novo
    if (/^usage\.[^.]*$/.test(caminho) && meu.p !== dele.p) return String(dele.p) > String(meu.p) ? dele : meu
    const b = isObj(base) ? base : {}
    const out: Obj = {}
    for (const k of new Set([...Object.keys(dele), ...Object.keys(meu)])) {
      const v = juntar(b[k], meu[k], dele[k], caminho ? `${caminho}.${k}` : k, semBase)
      if (v !== undefined) out[k] = v
    }
    return out
  }
  if (typeof meu === 'boolean' && typeof dele === 'boolean') return caminho.startsWith('settings.') ? meu : meu || dele
  return meu
}
