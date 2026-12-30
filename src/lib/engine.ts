/**
 * Stockfish 18 (WASM, versão "lite single-thread") rodando num Web Worker.
 * - Não precisa de SharedArrayBuffer/COOP/COEP → funciona em qualquer hospedagem estática.
 * - Fila serial de trabalhos; análise interativa pode ser interrompida por uma nova.
 * Avaliações SEMPRE no ponto de vista das brancas (cp > 0 = brancas melhor).
 */
export interface Line {
  multipv: number
  depth: number
  cp: number | null // centipeões (brancas)
  mate: number | null // mate em N (positivo = brancas dão mate)
  pv: string[] // lances UCI
}
export interface AnalysisResult {
  fen: string
  depth: number
  lines: Line[]
  bestmove: string | null
  /** o motor não abriu */
  off?: boolean
}
export interface AnalyseOpts {
  depth?: number
  movetime?: number
  multipv?: number
  onInfo?: (r: AnalysisResult) => void
  /** interrompe o trabalho atual se ele também for interrompível */
  interruptible?: boolean
  /** força de jogo (0–20) para o motor adversário */
  skill?: number
}

interface Job {
  fen: string
  opts: AnalyseOpts
  resolve: (r: AnalysisResult) => void
  reject: (e: unknown) => void
}

class Engine {
  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private queue: Job[] = []
  private current: Job | null = null
  private result: AnalysisResult | null = null
  private listeners: ((l: string) => void)[] = []
  private skill = 20

  private boot(): Promise<void> {
    if (this.ready) return this.ready
    this.ready = new Promise((resolve, reject) => {
      try {
        const url = new URL('engine/stockfish-18-lite-single.js', document.baseURI).href
        this.worker = new Worker(url)
      } catch (e) {
        this.ready = null
        reject(e)
        return
      }
      const w = this.worker
      w.onmessage = (ev: MessageEvent) => {
        const line = typeof ev.data === 'string' ? ev.data : String(ev.data)
        this.listeners.forEach((f) => f(line))
        this.onLine(line)
      }
      w.onerror = (e) => {
        reject(e)
        // o próximo pedido abre outro motor: uma falha não condena a sessão inteira
        this.close()
        this.listeners = []
        // caiu no meio do trabalho: quem esperava recebe o erro em vez de ficar esperando
        const waiting = this.current ? [this.current, ...this.queue] : this.queue
        this.queue = []
        this.current = null
        this.result = null
        waiting.forEach((j) => j.reject(e))
      }
      const onUci = (l: string) => {
        if (l === 'uciok') {
          this.send('setoption name Hash value 32')
          this.send('isready')
        } else if (l === 'readyok') {
          this.listeners = this.listeners.filter((f) => f !== onUci)
          resolve()
        }
      }
      this.listeners.push(onUci)
      this.send('uci')
    })
    return this.ready
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd)
  }

  private onLine(line: string) {
    const job = this.current
    if (!job || !this.result) return
    if (line.startsWith('info') && line.includes(' pv ')) {
      const info = parseInfo(line, job.fen)
      if (!info) return
      const lines = this.result.lines.slice()
      lines[info.multipv - 1] = info
      this.result = { ...this.result, depth: Math.max(this.result.depth, info.multipv === 1 ? info.depth : 0), lines }
      if (info.multipv === (job.opts.multipv ?? 1)) job.opts.onInfo?.(this.result)
    } else if (line.startsWith('bestmove')) {
      const bm = line.split(' ')[1]
      const res = { ...this.result, bestmove: bm && bm !== '(none)' ? bm : null }
      this.current = null
      this.result = null
      job.resolve(res)
      this.next()
    }
  }

  private next() {
    if (this.current || !this.queue.length) return
    const job = this.queue.shift()!
    this.current = job
    this.result = { fen: job.fen, depth: 0, lines: [], bestmove: null }
    const skill = job.opts.skill ?? 20
    if (skill !== this.skill) {
      this.skill = skill
      this.send(`setoption name Skill Level value ${skill}`)
    }
    this.send(`setoption name MultiPV value ${job.opts.multipv ?? 1}`)
    this.send(`position fen ${job.fen}`)
    if (job.opts.movetime) this.send(`go movetime ${job.opts.movetime}`)
    else this.send(`go depth ${job.opts.depth ?? 14}`)
  }

  async analyse(fen: string, opts: AnalyseOpts = {}): Promise<AnalysisResult> {
    await this.boot()
    return new Promise((resolve, reject) => {
      const job: Job = { fen, opts, resolve, reject }
      if (opts.interruptible) {
        // descarta interativos pendentes e interrompe o atual
        this.queue = this.queue.filter((j) => {
          if (j.opts.interruptible) {
            j.resolve({ fen: j.fen, depth: 0, lines: [], bestmove: null })
            return false
          }
          return true
        })
        if (this.current?.opts.interruptible) this.send('stop')
      }
      this.queue.push(job)
      this.next()
    })
  }

  /** para a análise interativa em andamento */
  stopInteractive() {
    this.queue = this.queue.filter((j) => {
      if (j.opts.interruptible) {
        j.resolve({ fen: j.fen, depth: 0, lines: [], bestmove: null })
        return false
      }
      return true
    })
    if (this.current?.opts.interruptible) this.send('stop')
  }

  newGame() {
    if (this.worker) this.send('ucinewgame')
  }

  private close() {
    this.worker?.terminate()
    this.worker = null
    this.ready = null
    this.skill = 20
  }

  private tail: Promise<unknown> = Promise.resolve()
  private open = 0
  private idle: ReturnType<typeof setTimeout> | undefined
  /**
   * Uma partida por vez, do começo ao fim, com a memória do motor zerada antes. Sem isso o que sobrou
   * da análise anterior muda as avaliações, e a mesma partida ganha outra precisão a cada revisão.
   */
  session<T>(fn: () => Promise<T>): Promise<T> {
    this.open++
    clearTimeout(this.idle)
    const run = this.tail.then(async () => {
      await this.boot()
      this.send('ucinewgame')
      return fn()
    })
    // sem partida na fila, o segundo motor devolve a memória do aparelho
    this.tail = run.catch(() => {}).then(() => { if (!--this.open) this.idle = setTimeout(() => this.close(), 20_000) })
    return run
  }
}

function parseInfo(line: string, fen: string): Line | null {
  const t = line.split(' ')
  const get = (k: string) => {
    const i = t.indexOf(k)
    return i >= 0 ? t[i + 1] : undefined
  }
  if (t.includes('lowerbound') || t.includes('upperbound')) return null
  const depth = Number(get('depth') ?? 0)
  const multipv = Number(get('multipv') ?? 1)
  const si = t.indexOf('score')
  if (si < 0) return null
  const kind = t[si + 1]
  const val = Number(t[si + 2])
  const pvi = t.indexOf('pv')
  const pv = pvi >= 0 ? t.slice(pvi + 1) : []
  const blackToMove = fen.split(' ')[1] === 'b'
  const sign = blackToMove ? -1 : 1
  return {
    depth,
    multipv,
    cp: kind === 'cp' ? val * sign : null,
    mate: kind === 'mate' ? val * sign : null,
    pv,
  }
}

export const engine = new Engine()
/** Só para partidas inteiras: nem o painel ao vivo nem os exercícios entram no meio e mudam o resultado. */
export const batch = new Engine()
/** O que produziu os números de uma revisão, para poder repetir. */
export const ENGINE_INFO = (depth: number) => `Stockfish 18 lite, profundidade ${depth}, dois lances por posição, memória zerada no início da partida`

/** Probabilidade de vitória (0–100) das brancas — fórmula do Lichess. */
export function winPct(line: Pick<Line, 'cp' | 'mate'> | null | undefined): number {
  if (!line) return 50
  if (line.mate !== null && line.mate !== undefined) return line.mate > 0 ? 100 : line.mate < 0 ? 0 : 50
  const cp = Math.max(-1000, Math.min(1000, line.cp ?? 0))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

export function fmtEval(line: Pick<Line, 'cp' | 'mate'> | null | undefined): string {
  if (!line) return '—'
  if (line.mate !== null && line.mate !== undefined) return (line.mate > 0 ? '#' : '#-') + Math.abs(line.mate)
  const v = (line.cp ?? 0) / 100
  return (v > 0 ? '+' : '') + v.toFixed(2)
}
