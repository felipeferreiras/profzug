/** Treino "Penduradas": marcar toda peça que pode ser capturada com lucro, dos dois lados. */
import { useMemo, useState } from 'react'
import Board from '../components/Board'
import Coach, { type Tone } from '../components/Coach'
import { Icon } from '../components/Icon'
import NextSteps from '../components/NextSteps'
import positions from '../data/hanging.json'
import { inspect, hangingOf, type PieceInfo } from '../lib/hanging'
import { withArt } from '../lib/explain'
import { turnOf, VALUE } from '../lib/chessutil'
import { treinou } from '../lib/missao'
import { useStore, setState, getState, gainXp } from '../lib/store'
import { sfx } from '../lib/sound'
import type { Shape } from '../lib/pgn'

const ROUND = 8
/** Quantas posições de cada nível (0 = nenhuma pendurada) entram na rodada. */
const MIX: Record<number, number[]> = { 1: [1, 5, 2, 0], 2: [1, 2, 4, 1], 3: [1, 0, 3, 4] }
const LEVEL_NAME: Record<number, string> = { 1: 'uma peça solta', 2: 'até duas peças', 3: 'várias peças e trocas' }

interface Item { fen: string; own: boolean; again?: boolean }

const shuffle = <T,>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])

function newRound(): Item[] {
  const { hang, own } = getState()
  // inéditas primeiro, depois as que você errou, depois as mais antigas
  const rank = (fen: string) => { const s = hang.seen[fen]; return s === undefined ? -Infinity : s < 0 ? -1 : s }
  const take = (fens: string[], n: number) => shuffle(fens).sort((a, b) => { const x = rank(a), y = rank(b); return x === y ? 0 : x - y }).slice(0, n)
  const mine = take(shuffle(own.map((o) => o.fen)).slice(0, 12).filter((f) => { const l = inspect(f); const n = l ? hangingOf(l).length : 0; return n > 0 && n <= 4 }), 2)
  const base = MIX[hang.level].flatMap((n, lv) => take(positions[lv], n))
  // posições das suas partidas entram no lugar de duas do banco (nunca da "nenhuma", que é a primeira)
  const fens = [...base.slice(0, ROUND - mine.length), ...mine]
  return shuffle(fens.map((fen) => ({ fen, own: mine.includes(fen) })))
}

const por = (t: string) => withArt(t).replace(/^o /, 'pelo ').replace(/^a /, 'pela ')
const title = (p: PieceInfo) => { const s = withArt(p.type); return s[0].toUpperCase() + s.slice(1) + ` ${p.color === 'w' ? 'das brancas' : 'das pretas'} em ${p.sq}` }

function reason(p: PieceInfo): string {
  const fem = p.type === 'r' || p.type === 'q'
  const a = fem ? 'a' : 'o'
  if (p.gain > 0) {
    const by = p.by[0]
    const who = `atacad${a} ${por(by.type)} em ${by.sq}`
    if (!p.defenders.length) return `${who} e sem defesa.`
    if (VALUE[by.type] < VALUE[p.type]) return `${who}, que vale menos. A defesa não basta.`
    return `${who}. Conte as trocas: a defesa não dá conta.`
  }
  if (!p.attackers.length) return p.defenders.length ? 'ninguém ataca.' : 'está sem defesa, mas ninguém ataca. Fique de olho nela.'
  if (!p.defenders.length) return 'está sem defesa, mas quem ataca não pode capturar agora (cravada ou xeque).'
  return `está atacad${a}, mas bem defendid${a}: a troca não dá lucro.`
}

export default function Hanging() {
  const hang = useStore((s) => s.hang)
  const [queue, setQueue] = useState<Item[]>(newRound)
  const [i, setI] = useState(0)
  const [marks, setMarks] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const [score, setScore] = useState(0)
  const [change, setChange] = useState<number>(0)
  const [warn, setWarn] = useState('')
  const item = queue[i] as Item | undefined
  const pieces = useMemo(() => (item && inspect(item.fen)) || [], [item])
  const answer = hangingOf(pieces)
  const right = answer.length === marks.length && answer.every((p) => marks.includes(p.sq))

  const start = () => {
    setQueue(newRound())
    setI(0)
    setMarks([])
    setChecked(false)
    setScore(0)
    setChange(0)
    setWarn('')
  }

  const onSquare = (sq: string): string | void => {
    if (checked) return
    if (!pieces.some((p) => p.sq === sq)) {
      setWarn('Marque só cavalos, bispos, torres e damas. Peões e reis não contam.')
      return
    }
    setWarn('')
    const had = marks.includes(sq)
    setMarks(had ? marks.filter((m) => m !== sq) : [...marks, sq])
    return had ? 'desmarcada' : 'marcada'
  }

  const check = () => {
    if (!item || checked) return
    setChecked(true)
    setWarn('')
    sfx(right ? 'ok' : 'fail')
    if (item.again) return
    setState((s) => {
      s.hang.total++
      if (right) s.hang.ok++
      s.hang.seen[item.fen] = right ? Date.now() : -Date.now()
    })
    treinou(1)
    if (right) {
      setScore((n) => n + 1)
      gainXp(5)
    } else setQueue((q) => [...q, { ...item, again: true }])
  }

  const next = () => {
    if (i + 1 >= queue.length) {
      const d = score >= ROUND - 1 && hang.level < 3 ? 1 : score <= 3 && hang.level > 1 ? -1 : 0
      setChange(d)
      setState((s) => {
        s.hang.level += d
        s.hang.best = Math.max(s.hang.best, score)
      })
      if (score >= ROUND - 1) sfx('win')
    }
    setI(i + 1)
    setMarks([])
    setChecked(false)
  }

  if (!item)
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <div className="card center">
          <h2>{score} de {ROUND} de primeira</h2>
          <p className="muted">Seu recorde: {hang.best} de {ROUND}</p>
        </div>
        <Coach
          tone={score >= ROUND - 1 ? 'certo' : 'neutro'}
          text={(change > 0 ? `Você subiu para o nível ${hang.level}: ${LEVEL_NAME[hang.level]}. ` : change < 0 ? `A próxima rodada volta ao nível ${hang.level}, para firmar a base. ` : '') + 'Nas suas partidas, faça a mesma pergunta antes de cada lance: o que está pendurado, dos dois lados?'}
        />
        <NextSteps steps={[{ onClick: start, label: 'Outra rodada', icon: 'retry' }, { href: '#/taticas/trilha', label: 'Ir para a trilha', icon: 'taticas' }]} />
      </div>
    )

  const color = (sq: string) => (!checked ? '#e0b04a' : answer.some((p) => p.sq === sq) ? '#2f9e5b' : '#d8443f')
  const highlights: Record<string, string> = Object.fromEntries(marks.map((m) => [m, color(m)]))
  const shapes: Shape[] = checked
    ? answer.flatMap((p) => {
        const brush = marks.includes(p.sq) ? 'G' as const : 'R' as const
        return [{ orig: p.sq, brush }, { orig: p.by[0].sq, dest: p.sq, brush }]
      })
    : []
  const missed = answer.filter((p) => !marks.includes(p.sq))
  const wrong = pieces.filter((p) => marks.includes(p.sq) && !p.gain)
  const hits = answer.filter((p) => marks.includes(p.sq))
  const msg: { t: string; e: Tone } = !checked
    ? { t: warn || 'Toque nas peças que podem ser capturadas com lucro, das duas cores. Pode não haver nenhuma.', e: warn ? 'atencao' : 'pensar' }
    : right
      ? { t: answer.length ? 'Certo, você achou todas.' : 'Certo: não há nenhuma peça pendurada aqui.', e: 'certo' }
      : { t: answer.length ? 'Ainda não. Veja o que faltou ou sobrou.' : 'Não havia nenhuma pendurada aqui.', e: 'atencao' }

  return (
    <div className="study">
      <div className="board-col">
        <Board fen={item.fen} orientation={turnOf(item.fen)} onSquare={onSquare} highlights={highlights} autoShapes={shapes} />
      </div>
      <div className="panel">
        <div className="row small muted">
          <span>{item.again ? 'De novo' : `Posição ${i + 1} de ${ROUND}`}</span>
          <span>Nível {hang.level}: {LEVEL_NAME[hang.level]}</span>
          {item.own && <span>Da sua partida</span>}
        </div>
        <Coach text={msg.t} tone={msg.e} />
        {checked && (
          <ul className="hang-list">
            {[['falta', 'Faltou', missed], ['sobra', 'Não está pendurada', wrong], ['certa', 'Você achou', hits]].map(([cls, label, list]) =>
              (list as PieceInfo[]).map((p) => (
                <li key={p.sq} className={cls as string}>
                  <span className="meta">{label as string}</span>
                  <b>{title(p)}</b>: {reason(p)}
                </li>
              )),
            )}
          </ul>
        )}
        <div className="row">
          {!checked ? (
            <button className="btn gold" onClick={check}>{marks.length ? `Conferir ${marks.length} ${marks.length === 1 ? 'marcada' : 'marcadas'}` : 'Nenhuma pendurada'}</button>
          ) : (
            <button className="btn gold" onClick={next}>{i + 1 >= queue.length ? 'Ver resultado' : 'Próxima'}</button>
          )}
          {checked && <a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(item.fen)}`}><Icon n="analise" />Analisar posição</a>}
        </div>
      </div>
    </div>
  )
}
