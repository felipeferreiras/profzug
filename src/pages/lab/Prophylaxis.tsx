/** Profilaxia: antes de escolher o seu lance, descobrir o que o adversário quer. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { engine, winPct } from '../../lib/engine'
import { flipped } from '../../lib/explain'
import { safeChess, playUci, formatLine, uciLineToSan, turnOf, sanPt } from '../../lib/chessutil'
import { useRecords } from '../../lib/memory'
import { recordsOf } from '../../lib/scan'
import { fenAt } from '../trainer/Spots'
import { useStore } from '../../lib/store'
import type { Report } from '../../lib/profile'
import type { GameRecord, ThreatKind } from '../../lib/record'
import { sfx } from '../../lib/sound'
import { shuffle, fresh, loadPositions, logLab } from './util'

interface Q { fen: string; threat?: string; kind?: ThreatKind; line: string[]; from: string }
const ROUND = 6
const KIND: Record<ThreatKind, string> = { mate: 'mate', 'peca-solta': 'ganhar uma peça sem defesa', 'troca-ruim': 'ganhar material numa troca', garfo: 'um garfo', cravada: 'uma cravada', material: 'ganhar material' }

function mine(recs: GameRecord[]): Q[] {
  return shuffle(recs.flatMap((g) => g.my.filter((m) => m.threat).map((m) => ({ fen: fenAt(g, m.ply), threat: m.threat!.uci, kind: m.threat!.k, line: [m.threat!.uci], from: `Da sua partida · ${g.family}` })))).slice(0, 2)
}
async function build(recs: GameRecord[]): Promise<Q[]> {
  const pos = await loadPositions()
  // a quantidade de posições sem ameaça varia, para não dar para deduzir
  const calm = 1 + Math.floor(Math.random() * 3)
  const own = mine(recs)
  return shuffle([
    ...own,
    ...fresh(pos.filter((p) => p.k === 'ameaca'), ROUND - calm - own.length).map((p) => ({ fen: p.fen, threat: p.uci, kind: p.t as ThreatKind, line: p.line ?? [], from: 'Posição inédita' })),
    ...fresh(pos.filter((p) => p.k === 'calma'), calm).map((p) => ({ fen: p.fen, line: p.line ?? [], from: 'Posição inédita' })),
  ])
}

export default function Prophylaxis() {
  const report = useStore((s) => s.profile.report) as Report | undefined
  const all = useRecords()
  const recs = useMemo(() => recordsOf(report, all ?? []), [report, all])
  const [list, setList] = useState<Q[] | null>(null)
  const [err, setErr] = useState(false)
  const [i, setI] = useState(0)
  const res = useRef({ saw: 0, solved: 0, threats: 0, alarm: 0 })
  const start = () => {
    res.current = { saw: 0, solved: 0, threats: 0, alarm: 0 }
    setI(0)
    build(recs).then(setList, () => setErr(true))
  }
  const ready = !!all
  useEffect(() => {
    if (ready) start()
  }, [ready]) // eslint-disable-line
  if (err) return <div className="notice err">Não consegui carregar as posições. Recarregue a página.</div>
  if (!list) return <p className="muted">Carregando posições…</p>
  const q = list[i]
  if (q) return <One key={i + q.fen} q={q} head={`Posição ${i + 1} de ${list.length} · ${q.from}`} res={res.current} onNext={() => setI(i + 1)} />
  const r = res.current
  const calm = list.length - r.threats
  return (
    <div className="col" style={{ maxWidth: 680 }}>
      <Coach tone={r.saw === r.threats && !r.alarm ? 'certo' : 'neutro'} text={`Você viu ${r.saw} de ${r.threats} ameaças e resolveu ${r.solved}.${calm ? ` ${calm === 1 ? 'Na posição' : `Nas ${calm} posições`} sem ameaça, ${r.alarm ? `deu ${r.alarm} ${r.alarm === 1 ? 'alarme falso' : 'alarmes falsos'}.` : 'não se assustou à toa.'}` : ''}`} />
      <NextSteps steps={[{ onClick: start, label: 'Outra rodada', icon: 'retry' }, { href: '#/treinador/ameacas', label: 'Ameaças nas suas partidas', icon: 'alvo' }, { href: '#/laboratorio', label: 'Outros exercícios' }]} />
    </div>
  )
}

function One({ q, head, res, onNext }: { q: Q; head: string; res: { saw: number; solved: number; threats: number; alarm: number }; onNext: () => void }) {
  const me = turnOf(q.fen)
  const him = me === 'w' ? 'b' : 'w'
  const pass = useMemo(() => flipped(safeChess(q.fen)).fen(), [q])
  const [step, setStep] = useState<'ideia' | 'visto' | 'defesa' | 'fim'>('ideia')
  const [busy, setBusy] = useState(false)
  const [played, setPlayed] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: `Imagine que é a vez das ${him === 'w' ? 'brancas' : 'pretas'}. Jogue o lance que elas ameaçam, ou diga que não há ameaça séria.`, e: 'pensar' })
  const pov = (x: number) => (me === 'w' ? x : 100 - x)
  const idea = q.line.length ? formatLine(pass, uciLineToSan(pass, q.line, 5)) : ''
  const after = async (fen: string, uci: string) => {
    const ch = safeChess(fen)
    playUci(ch, uci)
    if (ch.isCheckmate()) return ch.turn() === me ? 0 : 100
    if (ch.isGameOver()) return 50
    return pov(winPct((await engine.analyse(ch.fen(), { depth: 12 })).lines[0]))
  }
  const guess = async (from?: string, to?: string, promo?: string) => {
    if (busy || step !== 'ideia') return
    const uci = from ? from + to + (promo ?? '') : null
    if (uci && !playUci(safeChess(pass), uci)) return
    if (!q.threat) {
      if (uci) res.alarm++
      logLab('profilaxia', !uci)
      sfx(uci ? 'fail' : 'ok')
      setStep('fim')
      return setMsg({ t: uci ? `Alarme falso: mesmo com um lance de graça, elas não ganham nada importante. O melhor seria ${idea}.` : 'Certo. Há capturas ou xeques no tabuleiro, mas nenhum muda a partida: você pode seguir o seu plano.', e: uci ? 'atencao' : 'certo' })
    }
    res.threats++
    let ok = !!uci && uci.slice(0, 4) === q.threat.slice(0, 4)
    // outro lance que cause quase o mesmo estrago também é a ameaça
    if (uci && !ok) {
      setBusy(true)
      try {
        const [a, b] = await Promise.all([after(pass, uci), after(pass, q.threat)])
        ok = a - b <= 6
      } catch {
        setBusy(false)
        res.threats--
        return setMsg({ t: 'O motor não respondeu e não consigo conferir esse lance. Nada foi contado: tente de novo.', e: 'atencao' })
      }
      setBusy(false)
    }
    if (ok) res.saw++
    sfx(ok ? 'ok' : 'fail')
    logLab('profilaxia', ok)
    setStep('visto')
    setMsg({ t: `${ok ? 'Isso.' : uci ? 'Há algo pior.' : 'Há uma ameaça.'} A ideia é ${KIND[q.kind ?? 'material']}: ${idea}.`, e: ok ? 'certo' : 'atencao' })
  }
  const defend = async (from: string, to: string, promo?: string) => {
    if (busy || step !== 'defesa') return
    const uci = from + to + (promo ?? '')
    const m = playUci(safeChess(q.fen), uci)
    if (!m) return
    setPlayed(uci)
    setBusy(true)
    try {
      const root = (await engine.analyse(q.fen, { depth: 13 })).lines[0]
      const loss = Math.max(0, pov(winPct(root)) - (uci === root.pv[0] ? pov(winPct(root)) : await after(q.fen, uci)))
      const ok = loss <= 5
      if (ok) res.solved++
      sfx(ok ? 'ok' : 'fail')
      const best = sanPt(uciLineToSan(q.fen, [root.pv[0]])[0] ?? '')
      setMsg({ t: ok ? `${sanPt(m.san)} resolve.${uci === root.pv[0] ? '' : ` O motor prefere ${best}, por pouco.`}` : `${sanPt(m.san)} custa ${Math.round(loss)} pontos de chance de vitória. Melhor era ${formatLine(q.fen, uciLineToSan(q.fen, root.pv, 5))}.`, e: ok ? 'certo' : 'atencao' })
    } catch {
      setMsg({ t: 'O motor não abriu neste navegador, então não consigo conferir a defesa.', e: 'atencao' })
    }
    setBusy(false)
    setStep('fim')
  }
  const thinking = step === 'ideia'
  const shown = useMemo(() => {
    if (!played) return q.fen
    const ch = safeChess(q.fen)
    playUci(ch, played)
    return ch.fen()
  }, [played, q])
  return (
    <div className="col">
      <div className="small muted">{head} · {thinking ? 'a ideia dele' : 'a sua resposta'}</div>
      <div className="study">
        <div className="board-col">
          <Board fen={thinking ? pass : shown} orientation={me} movable={busy ? 'none' : thinking ? him : step === 'defesa' && !played ? me : 'none'} onMove={(a, b, c) => void (thinking ? guess(a, b, c) : defend(a, b, c))} lastMove={played ? [played.slice(0, 2), played.slice(2, 4)] : null} autoShapes={q.threat && step === 'visto' ? [{ orig: q.threat.slice(0, 2), dest: q.threat.slice(2, 4), brush: 'R' }] : []} />
        </div>
        <div className="panel">
          <Coach text={busy ? 'Conferindo com o motor…' : msg.t} tone={busy ? 'pensar' : msg.e} />
          <div className="row">
            {thinking && !busy && <button className="btn" onClick={() => void guess()}>Não há ameaça séria</button>}
            {step === 'visto' && <button className="btn gold" onClick={() => { setStep('defesa'); setMsg({ t: 'Agora é a sua vez. Jogue um lance que resolva a ameaça sem criar outro problema.', e: 'pensar' }) }}>Defender →</button>}
            {step === 'fim' && !busy && <button className="btn gold" onClick={onNext}>Próxima →</button>}
            {step === 'fim' && !busy && <a className="btn ghost" href={'#/analise/fen/' + encodeURIComponent(q.fen)}>Analisar posição</a>}
          </div>
          {thinking && <p className="small muted" style={{ margin: 0 }}>Passar a vez não existe no xadrez. É só um jeito de enxergar a ideia do outro lado.</p>}
        </div>
      </div>
    </div>
  )
}
