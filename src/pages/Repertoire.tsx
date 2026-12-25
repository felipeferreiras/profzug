import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../components/Board'
import Coach from '../components/Coach'
import { useStore, setState, gainXp, srsReview } from '../lib/store'
import { repertoireLines, type Line } from '../lib/lines'
import { parsePgn, mainline } from '../lib/pgn'
import { sanPt, safeChess, playUci } from '../lib/chessutil'
import { sfx, sfxForSan } from '../lib/sound'
import SessionEnd from '../components/SessionEnd'
import CourseHead from '../components/CourseHead'
import { Icon } from '../components/Icon'
import { PAUSE } from '../lib/movimento'
import { closeLast, helped, logOutcome, outcomeOf, remember, type Outcome } from '../lib/aprendizado'
import type { Shape } from '../lib/pgn'

export default function Repertoire({ args }: { args: string[] }) {
  const own = useStore((s) => s.studies)
  const rep = useStore((s) => s.repertoire)
  const lines = useMemo(() => repertoireLines(own), [own])
  const cur = lines.find((l) => l.id === args[0])
  if (cur) {
    const next = lines.find((l) => l.id !== cur.id && (!rep[l.id] || rep[l.id].due <= Date.now()))
    return <Drill key={cur.id} line={cur} next={next} from={+args[1] || 0} was={+args[2] || 0} />
  }
  return (
    <div>
      <CourseHead art="livro" title="Repertório" sub="Treine suas aberturas lance a lance. Linhas que você erra voltam mais cedo (repetição espaçada)." />
      <div className="grid g3">
        {lines.map((l) => {
          const r = rep[l.id]
          const due = !r || r.due <= Date.now()
          return (
            <a key={l.id} className={'card click' + (due ? ' hl' : '')} href={'#/aberturas/' + l.id}>
              <div className="row">
                <span className="meta"><span className={'side-dot ' + l.color} /> {l.color === 'w' ? 'Brancas' : 'Pretas'}</span>
                <span className={'tag ' + (due ? 'roxo' : 'ok')}>{due ? 'Revisar hoje' : `próxima em ${Math.max(1, Math.round((r!.due - Date.now()) / 864e5))}d`}</span>
              </div>
              <h3 style={{ marginTop: 10 }}>{l.title}</h3>
              <p className="tiny muted">{mainline(parsePgn(l.pgn).root).length - 1} lances na linha principal</p>
            </a>
          )
        })}
      </div>
      <p className="small muted mt">Para adicionar suas linhas: abra <a href="#/treinador/repertorio">o repertório das suas partidas</a>, que mostra o que falta e cria a linha, ou crie um estudo e coloque a tag <code>[Treino "w"]</code> ou <code>[Treino "b"]</code> no PGN.</p>
    </div>
  )
}

const PIECE: Record<string, string> = { K: 'o rei', Q: 'a dama', R: 'uma torre', B: 'um bispo', N: 'um cavalo', O: 'o rei, no roque' }
const pieceOf = (san: string) => PIECE[san[0]] ?? 'um peão'
/** `from` e `was`: lance em que o aluno parou e quantos erros já tinha, para continuar sem perder a conta. */
function Drill({ line, next, from, was }: { line: Line; next?: Line; from: number; was: number }) {
  const nodes = useMemo(() => mainline(parsePgn(line.pgn).root), [line])
  const begin = safeChess(nodes[0].fen).turn() === line.color ? 0 : 1
  const mine = (n: number) => n >= begin && n < nodes.length - 1 && (n - begin) % 2 === 0
  const [i, setI] = useState(() => (mine(from) ? from : begin))
  const [errors, setErrors] = useState(mine(from) ? Math.min(99, Math.max(0, was)) : 0)
  const ask = `Jogue os lances das ${line.color === 'w' ? 'brancas' : 'pretas'}.`
  const [msg, setMsg] = useState(mine(from) && from > begin ? `Você parou aqui. ${ask}` : ask)
  const [done, setDone] = useState(false)
  const [shapes, setShapes] = useState<Shape[]>([])
  const [hint, setHint] = useState(0)
  const [wait, setWait] = useState(false)
  /** revisão: só estes lances, um de cada vez */
  const [only, setOnly] = useState<number[] | null>(null)
  const tries = useRef(0)
  const used = useRef<'dica' | 'solucao' | null>(null)
  const log = useRef<{ at: number; o: Outcome }[]>([])
  const bad = useRef(errors)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const node = nodes[i]
  const place = (n: number) => ({ title: `Repertório: ${line.title}`, href: `#/aberturas/${line.id}/${n}/${bad.current}` })
  useEffect(() => {
    if (!done && !only && mine(i)) remember(place(i), nodes[i].fen, line.color)
  }, [i, done, only]) // eslint-disable-line
  const clear = () => { tries.current = 0; used.current = null; setHint(0); setShapes([]) }
  const miss = () => { if (tries.current === 0 && !used.current && !only) { bad.current++; setErrors(bad.current) } }

  const onMove = (a: string, b: string, promotion?: string) => {
    const expected = nodes[i + 1]
    if (!expected || wait) return
    const uci = a + b + (promotion ?? '')
    if (expected.uci !== uci && expected.uci?.slice(0, 4) !== uci) {
      const m = playUci(safeChess(node.fen), uci)
      sfx('fail')
      miss()
      tries.current++
      return setMsg(`${m ? sanPt(m.san) : 'Esse'} não é o seu repertório. Tente de novo ou peça uma dica.`)
    }
    sfxForSan(expected.san ?? '')
    const o: Outcome = used.current ?? outcomeOf({ tries: tries.current, hint: false })
    log.current.push({ at: i, o })
    if (!only) logOutcome('repertorio', o)
    clear()
    setMsg(expected.comment ? `Certo. ${expected.comment}` : `Certo: ${sanPt(expected.san ?? '')}`)
    setI(i + 1)
    setWait(true)
    timer.current = window.setTimeout(() => {
      setWait(false)
      if (only) {
        const k = only.indexOf(i) + 1
        if (k < only.length) { setI(only[k]); return setMsg(`Próximo lance que precisou de ajuda. ${ask}`) }
        return finish(i + 1)
      }
      const reply = nodes[i + 2]
      if (!reply) return finish(i + 1)
      sfxForSan(reply.san ?? '')
      setI(i + 2)
      if (!nodes[i + 3]) finish(i + 2)
    }, PAUSE)
  }
  const help = () => {
    const e = nodes[i + 1]
    miss()
    const n = hint + 1
    setHint(n)
    used.current = n === 1 ? 'dica' : 'solucao'
    if (n === 1) return setMsg(`Quem joga é ${pieceOf(e.san ?? '')}.`)
    setShapes([{ orig: e.uci!.slice(0, 2), dest: e.uci!.slice(2, 4), brush: 'G' }])
    setMsg(`O lance é ${sanPt(e.san ?? '')}. Jogue-o no tabuleiro.`)
  }
  const finish = (at: number) => {
    setI(at)
    setDone(true)
    sfx('win')
    if (only) return
    const l = log.current[log.current.length - 1]
    if (l) closeLast(nodes[l.at].fen)
    const n = bad.current
    setState((s) => (s.repertoire[line.id] = srsReview(s.repertoire[line.id], n === 0 ? 2 : n <= 1 ? 1 : 0)))
    gainXp(n === 0 ? 25 : 10, 'study')
    setMsg(n === 0 ? 'Linha perfeita. Ela volta em alguns dias.' : `Fim da linha. ${n === 1 ? 'Um lance precisou' : `${n} lances precisaram`} de ajuda. Ela volta logo para revisão.`)
  }
  const restart = (list: number[] | null) => {
    log.current = []
    clear()
    bad.current = 0
    setErrors(0)
    setOnly(list)
    setI(list ? list[0] : begin)
    setDone(false)
    setMsg(list ? `Só os lances que precisaram de ajuda. ${ask}` : ask)
  }
  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href="#/aberturas">← Repertório</a>
          <h1>{line.title}</h1>
          <p>{only ? `Revisão: ${Math.min(only.length, log.current.length + 1)} de ${only.length}` : `Lance ${Math.ceil(i / 2)} de ${Math.ceil((nodes.length - 1) / 2)}`}{!only && errors > 0 && ` · ${errors} com ajuda`}</p>
        </div>
      </div>
      <div className="study">
        <div className="board-col">
          <Board fen={node.fen} orientation={line.color} onMove={done || wait ? undefined : onMove} movable={done || wait ? 'none' : line.color} lastMove={node.uci ? [node.uci.slice(0, 2), node.uci.slice(2, 4)] : null} shapes={done ? node.shapes : []} autoShapes={shapes} />
        </div>
        <div className="panel">
          <Coach text={msg} tone={done ? 'certo' : msg.startsWith('Certo') ? 'neutro' : msg.includes('não é') ? 'atencao' : 'pensar'} />
          {!only && <div className="bar"><i style={{ width: `${(i / (nodes.length - 1)) * 100}%` }} /></div>}
          {!done && <div className="row">{hint < 2 && <button className="btn" disabled={wait} onClick={help}><Icon n="dica" />{hint ? 'Ver o lance' : 'Dica'}</button>}</div>}
          {done && <SessionEnd list={log.current.map((x) => x.o)} review={!!only} onReview={() => restart(log.current.filter((x) => helped(x.o)).map((x) => x.at))} steps={[next && { href: '#/aberturas/' + next.id, label: 'Próxima linha: ' + next.title, icon: 'repertorio' }, { onClick: () => restart(null), label: 'Treinar de novo', icon: 'retry' }, { href: '#/estudos/' + line.id, label: 'Ver estudo comentado', icon: 'estudos' }]} />}
        </div>
      </div>
    </div>
  )
}
