/** Perguntas respondidas com os dados do aluno, e uma conversa guiada sobre um erro dele. */
import { useMemo, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { engine } from '../../lib/engine'
import { answer, familiesOf, understand, QUESTIONS, type Topic } from '../../lib/ask'
import { usePlan } from './Today'
import { spots, type Spot } from '../../lib/coach'
import { bestSan, ERR, type GameRecord } from '../../lib/record'
import { costOf } from '../../lib/masters'
import { winPct } from '../../lib/engine'
import { formatLine, playUci, safeChess, sanPt, turnOf, uciLineToSan } from '../../lib/chessutil'
import { sfx } from '../../lib/sound'
import { logLab, shuffle } from '../lab/util'
import Spots, { fenAt } from './Spots'

export default function Ask({ recs }: { recs: GameRecord[] }) {
  const [text, setText] = useState('')
  const [q, setQ] = useState<{ topic: Topic; family?: string } | null | undefined>(undefined)
  const [think, setThink] = useState(false)
  const fams = useMemo(() => familiesOf(recs), [recs])
  const a = useMemo(() => (q ? answer(q.topic, recs, q.family) : null), [q, recs])
  // a mesma agenda de Hoje e do Treinador
  const { tasks, minutes, open } = usePlan(recs)
  const plan = q?.topic === 'hoje' ? tasks : null
  if (think) return <Think recs={recs} onExit={() => setThink(false)} />
  return (
    <div className="col" style={{ gap: 18 }}>
      <form className="card col" onSubmit={(e) => { e.preventDefault(); if (text.trim()) setQ(understand(text, recs)) }}>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input grow" aria-label="Sua pergunta" placeholder="Ex.: por que eu perco na Siciliana?" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
          <button className="btn pri" disabled={!text.trim()}>Perguntar</button>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {(Object.keys(QUESTIONS) as Topic[]).map((k) => <button key={k} type="button" className={'theme-chip' + (q?.topic === k ? ' on' : '')} aria-pressed={q?.topic === k} onClick={() => setQ({ topic: k })}>{QUESTIONS[k]}</button>)}
        </div>
      </form>
      {q === null && <div className="notice">Não entendi essa. Respondo sobre fraquezas, derrotas, uma abertura, vantagens, relógio, evolução e o treino de hoje.</div>}
      {q?.topic === 'abertura' && fams.length > 1 && <label className="small">Abertura <select className="input" value={q.family ?? fams[0][0]} onChange={(e) => setQ({ topic: 'abertura', family: e.target.value })}>{fams.slice(0, 30).map(([f, n]) => <option key={f} value={f}>{f} ({n})</option>)}</select></label>}
      {plan ? (
        <div className="card col"><h3 style={{ margin: 0 }}>{plan[0]?.id === 'desc' ? 'Hoje' : `Hoje, em ${minutes} minutos`}</h3>{plan.map((t) => <a key={t.id} href={t.href} onClick={() => open(t)}><b>{t.title}</b><br /><span className="small muted">{t.why}</span></a>)}</div>
      ) : a && (
        <>
          <Coach tone="pensar" text={a.text.map((t, i) => <p key={i} style={{ margin: i ? '6px 0 0' : 0 }}>{t}</p>)} />
          {a.href && <div><a className="btn sm" href={a.href}>{a.label}</a></div>}
          {!!a.spots?.length && <div className="card"><Spots key={q!.topic + (q!.family ?? '')} list={a.spots} /></div>}
        </>
      )}
      <div className="card row">
        <span className="grow"><b>Pensar junto sobre um erro seu</b><br /><span className="small muted">Em vez da resposta, perguntas: o que ele ameaça, o que ficou solto, como o seu lance é punido. Só no fim você procura o lance melhor.</span></span>
        <button className="btn pri" onClick={() => setThink(true)}>Começar</button>
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>As respostas são contas sobre as suas {recs.length} partidas analisadas, não texto de inteligência artificial.</p>
    </div>
  )
}

type Step = 'ameaca' | 'soltas' | 'punicao' | 'lance' | 'fim'
function Think({ recs, onExit }: { recs: GameRecord[]; onExit: () => void }) {
  // sorteia uma vez só: salvar o resultado recria `recs` e trocaria a posição no meio da conversa
  const [list] = useState(() => shuffle(spots(recs).filter((s) => s.move.err?.reply.length && s.move.loss >= ERR && s.move.err.motif !== 'posicional')))
  const [i, setI] = useState(0)
  if (!list.length) return <div className="col"><p className="muted">Ainda não há erros concretos para conversar. Analise mais partidas.</p><div><button className="btn" onClick={onExit}>Voltar</button></div></div>
  return <One key={i} s={list[i % list.length]} onNext={() => setI(i + 1)} onExit={onExit} />
}
function One({ s, onNext, onExit }: { s: Spot; onNext: () => void; onExit: () => void }) {
  const { game: g, move: m } = s
  const e = m.err!
  const fen = useMemo(() => fenAt(g, m.ply), [g, m])
  const after = useMemo(() => { const c = safeChess(fen); playUci(c, m.uci); return c.fen() }, [fen, m])
  const loose = useMemo(() => { const c = safeChess(fen); return c.board().flat().filter((p) => p && p.color === g.color && p.type !== 'k' && p.type !== 'p' && !c.attackers(p.square, g.color).length).map((p) => p!.square) }, [fen, g])
  const [step, setStep] = useState<Step>('ameaca')
  const [say, setSay] = useState<{ t: string; e: Tone } | null>(null)
  const [tries, setTries] = useState(0)
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState({ n: 0, of: 0 })
  const mark = (good: boolean, t: string, next: Step) => {
    setSay({ t, e: good ? 'certo' : 'neutro' })
    setOk((o) => ({ n: o.n + +good, of: o.of + 1 }))
    setTries(0)
    setStep(next)
    sfx(good ? 'ok' : 'fail')
  }
  const target = step === 'punicao' ? e.reply[0] : e.best
  const from = step === 'punicao' ? after : fen
  const line = (f: string, u: string[]) => formatLine(f, uciLineToSan(f, u.slice(0, 5)))
  const reveal = (good: boolean, extra = '') => {
    if (step === 'punicao') return mark(good, `${extra}A punição é ${line(after, e.reply)}. ${e.why}`, 'lance')
    mark(good, `${extra}O lance é ${line(fen, e.line)}.`, 'fim')
    logLab('pensar', good)
  }
  const onMove = async (a: string, b: string, p?: string) => {
    if (busy) return
    const u = a + b + (p ?? '')
    const c = safeChess(from)
    const mv = playUci(c, u)
    if (!mv) return
    if (u === target || c.isCheckmate()) return reveal(true, 'Isso. ')
    setBusy(true)
    let cost = 99
    try {
      const r = await engine.analyse(from, { depth: 13 })
      const w = winPct(r.lines[0])
      cost = await costOf(from, u, turnOf(from) === 'w' ? w : 100 - w, (f, o) => engine.analyse(f, o))
    } catch {
      setBusy(false)
      return setSay({ t: 'O motor não respondeu e não consigo conferir esse lance. Nada foi contado: tente de novo.', e: 'atencao' })
    }
    setBusy(false)
    if (cost < 5) return reveal(true, `${sanPt(mv.san)} também serve. `)
    if (tries >= 1) return reveal(false, `${sanPt(mv.san)} não resolve. `)
    setTries(1)
    // dica gradual: primeiro a peça, depois o lance
    setSay({ t: `${sanPt(mv.san)} não resolve${cost < 99 ? `: custa ${cost} pontos` : ''}. Dica: olhe para a peça em ${target.slice(0, 2)}.`, e: 'atencao' })
  }
  const play = step === 'punicao' || step === 'lance'
  const ask: Record<Step, string> = {
    ameaca: 'Antes de escolher o seu lance: o adversário tem uma ameaça séria nesta posição?',
    soltas: 'Quantas peças suas estão sem nenhuma defesa? Não conte peões nem o rei.',
    punicao: `Na partida você jogou ${sanPt(m.san)}. Troque de lado: como o adversário pune esse lance?`,
    lance: 'Agora volte ao seu lado. Sabendo disso, o que você jogaria?',
    fim: `Você respondeu bem a ${ok.n} de ${ok.of} perguntas. Na próxima partida, faça as três primeiras antes de cada lance importante.`,
  }
  return (
    <div className="study">
      <div className="board-col">
        <Board fen={from} orientation={g.color} movable={play && !busy ? turnOf(from) : 'none'} onMove={play ? onMove : undefined} lastMove={step === 'punicao' ? [m.uci.slice(0, 2), m.uci.slice(2, 4)] : null} autoShapes={step === 'fim' ? [{ orig: e.best.slice(0, 2), dest: e.best.slice(2, 4), brush: 'G' }] : tries ? [{ orig: target.slice(0, 2), brush: 'P' }] : []} />
      </div>
      <div className="panel">
        <p className="small muted" style={{ margin: 0 }}>{g.family} · lance {Math.ceil(m.ply / 2)} · você joga de {g.color === 'w' ? 'brancas' : 'pretas'}</p>
        {say && <Coach compact tone={say.e} text={say.t} />}
        <Coach tone={step === 'fim' ? 'certo' : 'pensar'} text={busy ? 'Conferindo com o motor…' : ask[step]} />
        {step === 'ameaca' && (
          <div className="row">
            <button className="btn" onClick={() => mark(!!m.threat, m.threat ? `Há sim: ${line(...((() => { const f = fen.split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; return [f.join(' '), [m.threat!.uci]] })() as [string, string[]]))}.` : 'O motor não registrou ameaça séria aqui. Desconfiar é bom, mas dava para seguir o seu plano.', 'soltas')}>Sim</button>
            <button className="btn" onClick={() => mark(!m.threat, m.threat ? `Havia uma ameaça: olhe para ${m.threat.uci.slice(2, 4)}.` : 'Certo, nenhuma ameaça séria.', 'soltas')}>Não</button>
          </div>
        )}
        {step === 'soltas' && <div className="row">{[0, 1, 2, 3].map((n) => <button key={n} className="btn" onClick={() => mark(Math.min(3, loose.length) === n, loose.length ? `${loose.length === 1 ? 'Uma está solta, em' : `São ${loose.length}, em`} ${loose.join(', ')}. Peça solta vira alvo.` : 'Nenhuma: todas têm defesa.', 'punicao')}>{n === 3 ? '3 ou mais' : n}</button>)}</div>}
        {play && <div><button className="btn sm ghost" disabled={busy} onClick={() => reveal(false)}>Não sei</button></div>}
        {step === 'fim' && <NextSteps steps={[{ onClick: onNext, label: 'Outro erro', icon: 'retry' }, { href: `#/analise/fen/${encodeURIComponent(fen)}`, label: 'Analisar posição', icon: 'analise' }]} />}
        {step === 'fim' && <p className="small muted" style={{ margin: 0 }}>Melhor lance: {bestSan(e)}.</p>}
        <div><button className="btn sm ghost" onClick={onExit}>Voltar às perguntas</button></div>
      </div>
    </div>
  )
}
