/** Jogar um final até o fim contra a melhor defesa da tabela, com aviso no lance que muda o resultado. */
import { useEffect, useRef, useState } from 'react'
import Board from './Board'
import Coach, { type Tone } from './Coach'
import { Icon } from './Icon'
import { engine, winPct } from '../lib/engine'
import { decided } from '../lib/finais'
import { beyond, eligible, probe, type TbMove, type Verdict } from '../lib/tablebase'
import { moveToUci, piecesFromFen, playUci, safeChess, sanPt, turnOf, type Color } from '../lib/chessutil'
import { sfx, sfxForSan } from '../lib/sound'
import { rest } from '../lib/movimento'
import { closeLast, logOutcome, remember, type Place } from '../lib/aprendizado'

const RANK = { vitória: 2, empate: 1, derrota: 0 }
const FLIP = { vitória: 'derrota', empate: 'empate', derrota: 'vitória' } as const
/** Lances que o aluno precisa segurar quando o objetivo é empatar. */
const HOLD = 15
interface Look { v: Verdict; moves: TbMove[]; best?: string; est: boolean; /** motor sem veredito claro: não muda o resultado em jogo */ soft?: boolean }
interface Pos { fen: string; last: [string, string] | null }

async function look(fen: string): Promise<Look> {
  if (eligible(fen)) {
    try {
      // o relógio de 50 lances fica com a partida; a consulta usa a posição zerada
      const t = await probe(fen.split(' ').slice(0, 4).join(' ') + ' 0 1')
      if (t.v) return { v: t.v, moves: t.moves, est: false }
    } catch {
      /* sem tabela: segue com o motor, avisando */
    }
  }
  const big = beyond(fen)
  const r = await engine.analyse(fen, { depth: big ? 18 : 16 })
  const w = winPct(r.lines[0])
  const wp = turnOf(fen) === 'w' ? w : 100 - w
  return { v: wp > (big ? 67 : 70) ? 'vitória' : wp < (big ? 33 : 30) ? 'derrota' : 'empate', moves: [], best: r.bestmove ?? undefined, est: true, soft: big && Math.abs(wp - 50) > 9 && Math.abs(wp - 50) <= 17 }
}
async function reply(fen: string, l: Look): Promise<string | undefined> {
  if (l.est) return l.best
  const same = l.moves.filter((m) => m.v === l.v)
  // empatando, todos os lances valem o mesmo para a tabela: o motor escolhe o que mais incomoda
  if (l.v === 'empate' && same.length > 1) {
    try {
      const r = await engine.analyse(fen, { movetime: 300 })
      if (same.some((m) => m.uci === r.bestmove)) return r.bestmove ?? undefined
    } catch {
      /* fica com o primeiro da tabela */
    }
  }
  return (same[0] ?? l.moves[0])?.uci
}

export default function TablePlay({ fen: from, known, mate, onDone, onFirst, strict, place }: { fen: string; /** resultado já conferido na tabela */ known: Verdict; mate: boolean; onDone: (clean: boolean) => void; /** primeira tentativa nesta posição: chegou ao fim sem ajuda? Só é chamado com resultado certo, nunca por falha da tabela */ onFirst?: (ok: boolean, why: string) => void; /** prova: sem voltar lance e sem mostrar o que servia */ strict?: boolean; place?: Place }) {
  const me: Color = turnOf(from)
  const [hist, setHist] = useState<Pos[]>([{ fen: from, last: null }])
  const [st, setSt] = useState<'play' | 'busy' | 'slip' | 'ok' | 'bad' | 'off'>('busy')
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: 'Conferindo a posição…', e: 'neutro' })
  const [goal, setGoal] = useState<Verdict | null>(null)
  const [est, setEst] = useState(false)
  const [slips, setSlips] = useState(0)
  const [backs, setBacks] = useState(0)
  const live = useRef(true)
  const run = useRef(0)
  const told = useRef(false)
  const counted = useRef(false)
  const first = (ok: boolean, why = '') => { if (!told.current) { told.current = true; onFirst?.(ok, why) } }
  const cur = hist[hist.length - 1]
  const mine = hist.filter((h, i) => i && turnOf(h.fen) !== me).length

  const begin = async () => {
    const id = ++run.current
    // recomeçar no meio é ajuda
    if (hist.length > 1 && st !== 'ok') first(false, 'Recomeçou no meio da posição.')
    setHist([{ fen: from, last: null }])
    setSlips(0)
    setBacks(0)
    setSt('busy')
    try {
      const l = await look(from)
      if (!live.current || id !== run.current) return
      setGoal(known)
      setEst(l.est)
      setSt('play')
      setMsg({ t: known === 'vitória' ? (mate ? 'Está ganho. Leve até o mate.' : 'Está ganho. Leve até a promoção segura ou o mate.') : `É empate. Segure ${HOLD} lances ou chegue ao empate no tabuleiro.`, e: 'pensar' })
    } catch {
      if (live.current) { setSt('off'); setMsg({ t: 'Nem a tabela nem o motor responderam. Confira a conexão e recomece.', e: 'atencao' }) }
    }
  }
  useEffect(() => {
    live.current = true
    if (place) remember(place, from, me)
    void begin()
    return () => {
      live.current = false
    }
  }, []) // eslint-disable-line

  const end = (ok: boolean, t: string) => {
    const clean = ok && !slips && !backs
    first(clean, clean ? '' : t)
    setSt(ok ? 'ok' : 'bad')
    setMsg({ t: ok && !clean ? `${t} Você precisou voltar lances: tente outra posição sem voltar.` : t, e: ok ? 'certo' : 'atencao' })
    sfx(ok ? 'win' : 'fail')
    // com a tabela fora do ar o resultado é estimativa e não entra na conta
    if (!counted.current && (!est || beyond(from))) { counted.current = true; logOutcome('finais', ok ? (clean ? 'primeira' : 'nova') : 'erro') }
    if (ok) { closeLast(from); onDone(clean) }
  }
  const drawn = (h: Pos[]): string | null => {
    const f = h[h.length - 1].fen
    const ch = safeChess(f)
    const key = (x: string) => x.split(' ').slice(0, 4).join(' ')
    if (ch.isStalemate()) return 'Afogamento: o rei ficou sem lances. Empate.'
    if (ch.isInsufficientMaterial()) return 'Não sobrou material para dar mate. Empate.'
    if (h.filter((x) => key(x.fen) === key(f)).length >= 3) return 'A posição se repetiu três vezes. Empate.'
    if (ch.isDraw()) return 'Passaram 50 lances sem captura nem lance de peão. Empate.'
    return null
  }
  const onMove = async (a: string, b: string, promo?: string) => {
    if (st !== 'play' || !goal) return
    const before = cur.fen
    const ch = safeChess(before)
    const m = playUci(ch, a + b + (promo ?? ''))
    if (!m) return
    sfxForSan(m.san)
    const h = [...hist, { fen: ch.fen(), last: [m.from, m.to] as [string, string] }]
    setHist(h)
    if (ch.isCheckmate()) return end(true, 'Xeque-mate.')
    const d = drawn(h)
    if (d) return end(goal === 'empate', goal === 'empate' ? d : `${d} A vitória escapou.`)
    setSt('busy')
    const since = Date.now()
    const id = run.current
    const on = () => live.current && id === run.current
    try {
      const l = await look(ch.fen())
      if (!on()) return
      setEst(l.est)
      const now = l.soft ? goal : FLIP[l.v]
      // acima de 7 peças o motor é o único juiz e vale como resultado; com tabela fora do ar, não
      const sure = !l.est || beyond(ch.fen())
      if (RANK[now] < RANK[goal] && strict && sure) {
        return end(false, `${sanPt(m.san)} deixa a vitória escapar: ${ch.moves().some((x) => /x/.test(x)) ? 'o adversário pode capturar' : 'o rei adversário escapa ou fica sem lances'}.`)
      }
      if (RANK[now] < RANK[goal] && !(strict && !sure)) {
        const alt = (await look(before)).moves.filter((x) => x.v === goal && x.uci !== moveToUci(m)).slice(0, 4).map((x) => sanPt(x.san))
        if (!on()) return
        if (sure) { setSlips((x) => x + 1); first(false, `${sanPt(m.san)} mudou o resultado.`) }
        setSt('slip')
        sfx('fail')
        const n = playUci(safeChess(ch.fen()), (await reply(ch.fen(), l)) ?? '')
        if (!on()) return
        return setMsg({ t: `${sanPt(m.san)} muda o resultado: era ${goal} e virou ${now}.${n ? ` O adversário joga ${sanPt(n.san)}.` : ''}${alt.length ? ` ${alt.length === 1 ? 'Mantinha' : 'Mantinham'}: ${alt.join(', ')}.` : ''} Volte e tente de novo.`, e: 'atencao' })
      }
      if (goal === 'vitória' && !mate && decided(from, ch.fen(), me)) return end(true, 'Resolvido: o que resta é mate básico.')
      if (now === 'vitória' && goal === 'empate') { setGoal('vitória'); setMsg({ t: 'O adversário errou. Agora está ganho para você.', e: 'certo' }) }
      const done = h.filter((x, i) => i && turnOf(x.fen) !== me).length
      if (goal === 'empate' && now === 'empate' && done >= HOLD) return end(true, `Você segurou ${HOLD} lances sem deixar o empate escapar.`)
      const u = await reply(ch.fen(), l)
      await rest(since)
      if (!on()) return
      const c2 = safeChess(ch.fen())
      const r = u ? playUci(c2, u) : null
      if (!r) return setSt('play')
      sfxForSan(r.san)
      const h2 = [...h, { fen: c2.fen(), last: [r.from, r.to] as [string, string] }]
      setHist(h2)
      const d2 = drawn(h2)
      if (c2.isCheckmate()) return end(false, 'Mate do adversário.')
      if (d2) return end(goal === 'empate', goal === 'empate' ? d2 : `${d2} A vitória escapou.`)
      setSt('play')
      setMsg((x) => (x.e === 'atencao' ? { t: 'Resultado mantido. Continue.', e: 'neutro' } : x))
    } catch {
      if (on()) { setHist(hist); setSt('play'); setMsg({ t: 'A conferência falhou. Faça o lance de novo.', e: 'atencao' }) }
    }
  }
  const back = () => {
    let h = hist.slice(0, -1)
    while (h.length > 1 && turnOf(h[h.length - 1].fen) !== me) h = h.slice(0, -1)
    if (st === 'play') { setBacks((x) => x + 1); first(false, 'Voltou um lance.') }
    setHist(h)
    setSt('play')
    setMsg({ t: goal === 'vitória' ? 'Voltamos. O que o adversário quer fazer se você não fizer nada?' : 'Voltamos. Qual lance dele você precisa impedir?', e: 'pensar' })
  }
  return (
    <div className="study">
      <div className="board-col">
        <Board fen={cur.fen} orientation={me} lastMove={cur.last} movable={st === 'play' ? me : 'none'} onMove={st === 'play' ? onMove : undefined} />
        <div className="ctrl">
          {!strict && <button className={'btn' + (st === 'slip' ? ' gold' : '')} onClick={back} disabled={st === 'busy' || st === 'ok' || hist.length < 2}><Icon n="undo" />Voltar lance</button>}
          {(!strict || st === 'off') && <button className="btn" onClick={() => void begin()} disabled={st === 'busy'}><Icon n="retry" />Recomeçar</button>}
          {(!strict || st === 'ok' || st === 'bad') && <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(cur.fen)}`}><Icon n="analise" />Analisar</a>}
        </div>
      </div>
      <div className="panel">
        <Coach text={msg.t} tone={msg.e} />
        {st === 'ok' && <div className="result-banner ok"><Icon n="check" />{slips + backs ? 'Chegou lá, com ajuda' : 'Resultado mantido do começo ao fim'}</div>}
        <div className="small muted">
          Você joga de {me === 'w' ? 'brancas' : 'pretas'} · {mine} {mine === 1 ? 'lance' : 'lances'}{goal === 'empate' && ` de ${HOLD}`} · {strict ? 'sem voltar lances' : `${slips} ${slips === 1 ? 'deslize' : 'deslizes'}`}
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>
          {est && beyond(cur.fen) ? 'Com mais de 7 peças não existe tabela pública. Os avisos são avaliação do Stockfish e só aparecem quando a diferença é clara. Se sobrarem 7 peças ou menos, passa a valer a tabela exata.' : est ? 'Resultado exato indisponível agora: a tabela não respondeu. Os avisos deste trecho são estimativa do Stockfish e não contam como erro. O seu progresso está salvo.' : `Resultado exato, da tabela pública de finais do Lichess. Só a posição (${piecesFromFen(cur.fen).length} peças) é enviada.`}
        </p>
      </div>
    </div>
  )
}
