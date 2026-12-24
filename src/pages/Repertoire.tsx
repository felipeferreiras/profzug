import { useMemo, useState } from 'react'
import Board from '../components/Board'
import Coach from '../components/Coach'
import { STUDIES } from '../data/studies'
import { useStore, setState, gainXp, srsReview } from '../lib/store'
import { parsePgn, mainline, splitPgn } from '../lib/pgn'
import { sanPt, safeChess, playUci, type Color } from '../lib/chessutil'
import { sfx, sfxForSan } from '../lib/sound'
import NextSteps from '../components/NextSteps'

interface Line { id: string; title: string; color: Color; pgn: string }

export default function Repertoire({ args }: { args: string[] }) {
  const own = useStore((s) => s.studies)
  const rep = useStore((s) => s.repertoire)
  const lines = useMemo<Line[]>(() => {
    const out: Line[] = []
    for (const s of STUDIES) for (const c of s.chapters) {
      const h = parsePgn(c.pgn).headers
      if (h.Treino) out.push({ id: s.id, title: s.title, color: h.Treino as Color, pgn: c.pgn })
    }
    for (const s of own) {
      const first = splitPgn(s.pgn)[0]
      const tree = parsePgn(first)
      const treino = tree.headers.Treino
      // Só entra no repertório o estudo marcado com [Treino "w"] ou [Treino "b"] e com lances.
      if ((treino === 'w' || treino === 'b') && mainline(tree.root).length > 2) out.push({ id: s.id, title: s.title, color: treino, pgn: first })
    }
    return out
  }, [own])
  const cur = lines.find((l) => l.id === args[0])
  if (cur) {
    const next = lines.find((l) => l.id !== cur.id && (!rep[l.id] || rep[l.id].due <= Date.now()))
    return <Drill key={cur.id} line={cur} next={next} />
  }
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Repertório</h1>
          <p>Treine suas aberturas lance a lance. Linhas que você erra voltam mais cedo (repetição espaçada).</p>
        </div>
      </div>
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
      <p className="small muted mt">Para adicionar suas linhas: crie um estudo e coloque a tag <code>[Treino "w"]</code> ou <code>[Treino "b"]</code> no PGN.</p>
    </div>
  )
}

function Drill({ line, next }: { line: Line; next?: Line }) {
  const nodes = useMemo(() => mainline(parsePgn(line.pgn).root), [line])
  const [i, setI] = useState(() => (safeChess(nodes[0].fen).turn() === line.color ? 0 : 1))
  const [errors, setErrors] = useState(0)
  const [msg, setMsg] = useState(`Jogue os lances das ${line.color === 'w' ? 'brancas' : 'pretas'}.`)
  const [done, setDone] = useState(false)
  const node = nodes[i]
  const onMove = (from: string, to: string, promotion?: string) => {
    const expected = nodes[i + 1]
    if (!expected) return
    const uci = from + to + (promotion ?? '')
    if (expected.uci === uci || expected.uci?.slice(0, 4) === uci) {
      sfxForSan(expected.san ?? '')
      const reply = nodes[i + 2]
      setMsg(expected.comment ? `Certo. ${expected.comment}` : `Certo: ${sanPt(expected.san ?? '')}`)
      if (!reply) return finish(i + 1)
      setI(i + 1)
      setTimeout(() => {
        sfxForSan(reply.san ?? '')
        setI(i + 2)
        if (!nodes[i + 3]) finish(i + 2)
      }, 450)
    } else {
      const ch = safeChess(node.fen)
      const m = playUci(ch, uci)
      sfx('fail')
      setErrors((e) => e + 1)
      setMsg(`${m ? sanPt(m.san) : 'Esse'} não é o seu repertório. A resposta é ${sanPt(expected.san ?? '')}. Jogue-a.`)
    }
  }
  const finish = (at: number) => {
    setI(at)
    setDone(true)
    sfx('win')
    setState((s) => (s.repertoire[line.id] = srsReview(s.repertoire[line.id], errors === 0 ? 2 : errors <= 1 ? 1 : 0)))
    gainXp(errors === 0 ? 25 : 10, 'study')
    setMsg(errors === 0 ? 'Linha perfeita. Ela volta em alguns dias.' : `Fim da linha com ${errors} erro(s). Ela volta logo para revisão.`)
  }
  const restart = () => {
    setI(safeChess(nodes[0].fen).turn() === line.color ? 0 : 1)
    setErrors(0)
    setDone(false)
    setMsg(`Jogue os lances das ${line.color === 'w' ? 'brancas' : 'pretas'}.`)
  }
  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href="#/aberturas">← Repertório</a>
          <h1>{line.title}</h1>
          <p>Lance {Math.ceil(i / 2)} de {Math.ceil((nodes.length - 1) / 2)} · erros: {errors}</p>
        </div>
      </div>
      <div className="study">
        <div className="board-col">
          <Board fen={node.fen} orientation={line.color} onMove={done ? undefined : onMove} movable={line.color} lastMove={node.uci ? [node.uci.slice(0, 2), node.uci.slice(2, 4)] : null} shapes={done ? node.shapes : []} />
        </div>
        <div className="panel">
          <Coach text={msg} tone={done ? 'certo' : msg.startsWith('Certo') ? 'neutro' : msg.includes('não é') ? 'atencao' : 'pensar'} />
          <div className="bar"><i style={{ width: `${(i / (nodes.length - 1)) * 100}%` }} /></div>
          {done && <NextSteps steps={[next && { href: '#/aberturas/' + next.id, label: 'Próxima linha: ' + next.title, icon: 'repertorio' }, { onClick: restart, label: 'Treinar de novo', icon: 'retry' }, { href: '#/estudos/' + line.id, label: 'Ver estudo comentado', icon: 'estudos' }]} />}
        </div>
      </div>
    </div>
  )
}
