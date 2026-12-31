import { useEffect, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { useCands, CandBoard, CandList, type Cand } from '../../components/Candidates'
import puzzles from '../../data/puzzles.json'
import { buildItem, verdict, bandOf, bandsOk, BANDS, STEPS, STEP_IDS, SAME, type CalcItem, type Choice, type Seed, type Step } from '../../lib/calc'
import { engine, winPct } from '../../lib/engine'
import { loadBank } from '../../lib/bank'
import { safeChess, playUci, sanPt, formatLine } from '../../lib/chessutil'
import { treinou } from '../../lib/missao'
import { useStore, setState, getState, gainXp, type CalcLog } from '../../lib/store'
import type { GameRecord } from '../../lib/record'

const N = 5
const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1'
const LEVELS = ['', 'linhas de 3 lances', 'linhas de até 5 lances', 'linhas de até 5 lances, com posições mais difíceis']
export const SURE = ['', 'Chute', 'Acho que sim', 'Tenho certeza'] as const
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])

/** Metade das suas partidas, metade inéditas: só as suas favoreceriam a memória. */
async function seeds(recs: GameRecord[], level: number): Promise<Seed[]> {
  const mine = shuffle(recs.flatMap((g) => g.my.filter((m) => m.err && m.loss >= 12 && m.err.line.length >= 3).map((m) => ({ id: g.key + m.ply, fen: m.err!.fen, line: m.err!.line, from: `Da sua partida · ${g.family}` }))))
  const bank = await loadBank().catch(() => puzzles as { id: string; fen: string; moves: string[]; rating?: number }[])
  const want = getState().puzzle.rating + (level === 3 ? 250 : 0)
  const near = bank.filter((p) => p.moves.length >= (level > 1 ? 5 : 3)).map((p) => ({ p, d: Math.abs((p.rating ?? want) - want) })).sort((a, b) => a.d - b.d).slice(0, 80).map((x) => x.p)
  const fresh = shuffle(near).map((p) => ({ id: p.id, fen: p.fen, line: p.moves, from: 'Posição inédita' }))
  const out: Seed[] = []
  for (let i = 0; i < Math.max(mine.length, fresh.length); i++) out.push(...[mine[i], fresh[i]].filter(Boolean))
  return out
}

export default function Calc({ recs }: { recs: GameRecord[] }) {
  const logs = useStore((s) => s.calc)
  const level = useStore((s) => s.labs.calculo?.level ?? 1)
  const [on, setOn] = useState(false)
  const [blind, setBlind] = useState(false)
  const v = verdict(logs)
  if (on) return <Quiz recs={recs} level={level} blind={blind} onEnd={() => setOn(false)} />
  return (
    <div className="col" style={{ gap: 18, maxWidth: 760 }}>
      <p style={{ margin: 0 }}>Um erro de cálculo pode nascer em cinco lugares: não ver o lance, ver e escolher outro, não prever a resposta, perder-se na linha ou julgar mal a posição final. O teste mede cada etapa em {N} posições, das suas partidas e inéditas.</p>
      {v.n > 0 && (
        <div className="card">
          <h3>Seus últimos testes ({v.n} posições)</h3>
          <div className="bars">
            {STEP_IDS.map((k) => (
              <div className="b" key={k}><span>{STEPS[k].label}</span><div className="track">{v.steps[k].n > 0 && <i style={{ width: `${v.steps[k].pct}%`, background: v.weak === k ? 'var(--bad)' : 'var(--ok)' }} />}</div><span className="small">{v.steps[k].n ? `${v.steps[k].ok} de ${v.steps[k].n}` : 'sem dados'}</span></div>
            ))}
          </div>
          {v.weak ? <Coach tone="pensar" text={<>{STEPS[v.weak].weak} {STEPS[v.weak].tip} <a href={STEPS[v.weak].route}>Começar</a></>} />
            : <Coach text={v.n < 10 ? 'Faça pelo menos dois testes para eu apontar uma etapa com alguma segurança.' : 'Nenhuma etapa fica claramente abaixo das outras.'} />}
          {(v.sure.n >= 4 || v.secs !== null) && <p className="small muted mt">{v.sure.n >= 4 && `Quando disse ter certeza, você acertou ${v.sure.ok} de ${v.sure.n}. `}{v.secs !== null && `Tempo médio até escolher o lance: ${v.secs} s.`}</p>}
        </div>
      )}
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} /> Esconder o tabuleiro depois do primeiro lance</label>
      <div className="row"><button className="btn pri" onClick={() => setOn(true)}>{v.n ? 'Fazer outro teste' : 'Começar o teste'}</button><span className="small muted">Nível {level} de 3: {LEVELS[level]}</span></div>
    </div>
  )
}

type Tally = Required<Pick<CalcLog, 'ver' | 'escolher' | 'resposta' | 'respostas' | 'calcular' | 'linhas' | 'avaliar' | 'certo' | 'certoOk'>> & { secs: number; asked: number; right: number }
const CAUSES = { viu: 'não considerou o lance certo', escolheu: 'considerou, mas escolheu outro', calculou: 'viu o lance, mas errou a linha', avaliou: 'calculou a linha e avaliou mal o final' } as const
type Cause = keyof typeof CAUSES

function Quiz({ recs, level, blind, onEnd }: { recs: GameRecord[]; level: number; blind: boolean; onEnd: () => void }) {
  const pool = useRef<Promise<Seed[]> | null>(null)
  pool.current ??= seeds(recs, level)
  const [item, setItem] = useState<CalcItem | null>(null)
  const [i, setI] = useState(0)
  const [err, setErr] = useState('')
  const [end, setEnd] = useState('')
  const t = useRef<Tally>({ ver: 0, escolher: 0, resposta: 0, respostas: 0, calcular: 0, linhas: 0, avaliar: 0, certo: 0, certoOk: 0, secs: 0, asked: 0, right: 0 })
  const causes = useRef<Partial<Record<Cause, number>>>({})
  useEffect(() => {
    let live = true
    setItem(null)
    void (async () => {
      try {
        const list = await pool.current!
        while (live && list.length) {
          const it = await buildItem(list.shift()!, level)
          if (!live) return
          if (it) return setItem(it)
        }
        if (live) setErr('Não há mais posições para testar agora.')
      } catch {
        if (live) setErr('O motor não abriu neste navegador.')
      }
    })()
    return () => {
      live = false
    }
  }, [i, level])

  if (end)
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone="neutro" text={end} />
        <NextSteps steps={[{ onClick: onEnd, label: 'Ver o resultado por etapa', icon: 'analise' }, { href: '#/laboratorio', label: 'Laboratório' }]} />
      </div>
    )
  if (err) return <div className="col"><div className="notice err">{err}</div><button className="btn" onClick={onEnd}>Voltar</button></div>
  if (!item) return <p className="muted" role="status">Preparando a posição {i + 1} de {N}…</p>
  const next = (cause: Cause | null) => {
    if (cause) causes.current[cause] = (causes.current[cause] ?? 0) + 1
    if (i + 1 < N) {
      setItem(null)
      return setI(i + 1)
    }
    const { secs, asked, right, ...score } = t.current
    const share = right / Math.max(1, asked)
    const d = share >= 0.8 && level < 3 ? 1 : share <= 0.4 && level > 1 ? -1 : 0
    setState((s) => {
      s.calc = [...s.calc, { at: Date.now(), n: N, ...score, secs: Math.round(secs / N) }].slice(-100)
      const v = (s.labs.calculo ??= { ok: 0, total: 0, level: 1 })
      v.ok += right
      v.total += asked
      v.level += d
    })
    treinou(N * 2)
    gainXp(40)
    const list = (Object.keys(CAUSES) as Cause[]).filter((c) => causes.current[c]).map((c) => `em ${causes.current[c]} você ${CAUSES[c]}`)
    setEnd(`${right} de ${asked} perguntas certas. ${list.length ? `Nas ${N} posições: ${list.join('; ')}.` : 'Nenhuma etapa falhou.'}${d > 0 ? ` Você subiu para o nível ${level + 1}.` : d < 0 ? ` O próximo teste volta ao nível ${level - 1}.` : ''}`)
  }
  return <Position key={item.id + i} item={item} head={`Posição ${i + 1} de ${N} · ${item.from}`} blind={blind} tally={t.current} last={i + 1 === N} onNext={next} />
}

function Position({ item, head, blind, tally: t, last, onNext }: { item: CalcItem; head: string; blind: boolean; tally: Tally; last: boolean; onNext: (cause: Cause | null) => void }) {
  const { cands, add, remove } = useCands(item.fen)
  const [move, setMove] = useState<Cand | null>(null)
  const [busy, setBusy] = useState(false)
  const [k, setK] = useState(-1) // -1 = escolher o lance; depois, índice da pergunta
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: `${item.me === 'w' ? 'Brancas' : 'Pretas'} jogam. Marque no tabuleiro até 3 lances que você calcularia.`, e: 'pensar' })
  const [answered, setAnswered] = useState(false)
  const cause = useRef<Cause | null>(null)
  const begin = useRef(Date.now())
  // perguntas depois do primeiro lance: resposta do adversário, os próximos lances e a avaliação
  const qs: { step: Step; upTo: number; c?: Choice }[] = [
    ...(item.reply ? [{ step: 'resposta' as const, upTo: 1, c: item.reply }] : []),
    ...item.mine.map((c, j) => ({ step: 'calcular' as const, upTo: 2 + j * 2, c })),
    { step: 'avaliar' as const, upTo: item.sans.length },
  ]
  const q = qs[k]
  const line = (n: number) => formatLine(item.fen, item.sans.slice(0, n))
  const score = (ok: boolean, why: Cause) => {
    t.asked++
    if (ok) t.right++
    else cause.current ??= why
  }
  const decide = async (sure: 1 | 2 | 3) => {
    if (!move) return
    t.secs += (Date.now() - begin.current) / 1000
    setBusy(true)
    let good: Set<string>
    try {
      const pov = (x: number) => (item.me === 'w' ? x : 100 - x)
      const best = pov(winPct((await engine.analyse(item.fen, { depth: 13 })).lines[0]))
      const wps = await Promise.all(cands.map(async (c) => {
        if (c.uci === item.line[0]) return 100
        const ch = safeChess(item.fen)
        playUci(ch, c.uci)
        return ch.isCheckmate() ? 100 : ch.isGameOver() ? 50 : pov(winPct((await engine.analyse(ch.fen(), { depth: 12 })).lines[0]))
      }))
      good = new Set(cands.filter((_, j) => best - wps[j] <= SAME).map((c) => c.uci))
    } catch {
      good = new Set(cands.filter((c) => c.uci === item.line[0]).map((c) => c.uci))
    }
    setBusy(false)
    const saw = good.size > 0, chose = good.has(move.uci)
    score(saw, 'viu')
    if (saw) {
      t.ver++
      score(chose, 'escolheu')
      if (chose) t.escolher++
    }
    if (sure === 3) {
      t.certo++
      if (chose) t.certoOk++
    }
    const first = line(1)
    setAnswered(true)
    setMsg(chose
      ? { t: move.uci === item.line[0] ? `Certo: ${first}.` : `${sanPt(move.san)} também é bom. Seguimos com ${first}.`, e: 'certo' }
      : { t: saw ? `O lance certo estava na sua lista: ${sanPt(cands.find((c) => good.has(c.uci))!.san)}. ${sanPt(move.san)} não resolve.` : `Nenhum dos seus candidatos resolve. O lance era ${first}.`, e: 'atencao' })
  }
  const ask = (n: number) => {
    const x = qs[n]
    setK(n)
    setAnswered(false)
    const mental = blind ? 'De cabeça' : 'Sem mexer as peças'
    setMsg({ t: x.step === 'resposta' ? `${mental}, imagine ${line(1)}. Qual é a melhor resposta do adversário?` : x.step === 'calcular' ? `${mental}, imagine: ${line(x.upTo)}. Qual é o seu próximo lance?` : `Esta é a posição depois de ${line(item.sans.length)}. Como ela está para você (${item.me === 'w' ? 'brancas' : 'pretas'})?`, e: 'pensar' })
  }
  const answer = (o: string) => {
    const ok = o === q.c!.answer
    score(ok, 'calculou')
    if (q.step === 'resposta') {
      t.respostas++
      if (ok) t.resposta++
    } else {
      t.linhas++
      if (ok) t.calcular++
    }
    setAnswered(true)
    setMsg({ t: ok ? `Certo: ${sanPt(o)}.` : `Era ${sanPt(q.c!.answer)}. A linha: ${line(q.upTo + 1)}.`, e: ok ? 'certo' : 'atencao' })
  }
  const evaluate = (b: number) => {
    const ok = bandsOk(item.wp).has(b)
    score(ok, 'avaliou')
    if (ok) t.avaliar++
    setAnswered(true)
    setMsg({ t: `${ok ? 'Certo.' : `Era “${BANDS[bandOf(item.wp)].toLowerCase()}”.`} O motor dá ${Math.round(item.wp)}% de chance de vitória para você.`, e: ok ? 'certo' : 'atencao' })
  }
  const fin = q?.step === 'avaliar'
  return (
    <div className="col">
      <div className="small muted">{head} · etapa: {k < 0 ? 'candidatos' : STEPS[q.step].label.toLowerCase()}</div>
      <div className="study">
        <div className="board-col">
          {k < 0 ? <CandBoard fen={item.fen} cands={cands} add={add} off={answered || busy} /> : <Board key={q.step === 'avaliar' ? 'fim' : 'q'} fen={fin ? item.endFen : blind && !answered ? EMPTY : item.fen} orientation={item.me} movable="none" />}
        </div>
        <div className="panel">
          <Coach text={busy ? 'Conferindo seus candidatos com o motor…' : msg.t} tone={msg.e} />
          {k < 0 && !answered && !busy && (
            <>
              <CandList cands={cands} remove={(u) => { remove(u); if (move?.uci === u) setMove(null) }} />
              {cands.length > 0 && <div><div className="small" style={{ marginBottom: 6 }}>Qual você jogaria?</div><div className="row" role="group" aria-label="Lance escolhido">{cands.map((c) => <button key={c.uci} className={'btn' + (move?.uci === c.uci ? ' pri' : '')} aria-pressed={move?.uci === c.uci} onClick={() => setMove(c)}>{sanPt(c.san)}</button>)}</div></div>}
              {move && <div><div className="small" style={{ marginBottom: 6 }}>Quanta certeza você tem?</div><div className="row">{([1, 2, 3] as const).map((s) => <button key={s} className="btn" onClick={() => void decide(s)}>{SURE[s]}</button>)}</div></div>}
            </>
          )}
          {k >= 0 && !answered && q.c && <div className="row">{q.c.options.map((o) => <button key={o} className="btn" onClick={() => answer(o)}>{sanPt(o)}</button>)}</div>}
          {fin && !answered && <div className="col" style={{ gap: 8 }}>{BANDS.map((b, n) => <button key={b} className="btn" onClick={() => evaluate(n)}>{b}</button>)}</div>}
          {answered && <button className="btn gold" style={{ alignSelf: 'flex-start' }} onClick={() => (fin ? onNext(cause.current) : ask(k + 1))}>{fin ? (last ? 'Ver resultado' : 'Próxima posição →') : 'Continuar →'}</button>}
        </div>
      </div>
    </div>
  )
}
