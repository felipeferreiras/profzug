import { useMemo, useRef, useState } from 'react'
import PuzzlePlayer from '../../components/PuzzlePlayer'
import Session, { type Done } from '../../components/Session'
import Coach from '../../components/Coach'
import { PATTERNS, type Pattern } from '../../lib/coach'
import { getState, setState, gainXp, srsReview } from '../../lib/store'
import { toOwn, ownId } from '../../lib/scan'

const SIZE = 6
/** Sessão curta com posições de UM padrão de erro do aluno. O dia do 1º treino vira o marco do "antes e depois". */
export default function Train({ pattern }: { pattern: Pattern }) {
  const [round, setRound] = useState(0)
  const list = useMemo(() => {
    const srs = getState().srs
    const now = Date.now()
    // primeiro as nunca treinadas, depois as vencidas, depois as demais
    const rank = (id: string) => (!srs[id] ? 0 : srs[id].due <= now ? 1 : 2)
    return pattern.spots
      .map((s) => ({ s, id: 'own:' + ownId(s.game, s.move.ply) }))
      .sort((a, b) => rank(a.id) - rank(b.id) || b.s.move.loss - a.s.move.loss)
      .slice(0, SIZE)
      .map(({ s }) => toOwn(s.game, s.move.ply)!)
  }, [round]) // eslint-disable-line
  const [i, setI] = useState(0)
  const [ok, setOk] = useState(0)
  const [answered, setAnswered] = useState(0)
  const [over, setOver] = useState(false)
  const log = useRef<Done[]>([])
  const info = PATTERNS[pattern.id]
  const p = list[i]
  const spec = useMemo(() => (p ? { id: p.id, fen: p.fen, solution: [p.best], hint: `Na partida você jogou ${p.played}. ${info.tip}`, note: `Na partida foi ${p.played}; o melhor era ${p.bestSan}.`, acceptByEngine: true } : null), [p, info])

  // uma sessão abandonada no meio não vira treino registrado
  const next = () => {
    if (i + 1 < list.length) return setI(i + 1)
    setState((s) => {
      s.training = [...s.training, { p: pattern.id, at: Date.now(), ok, total: answered }].slice(-500)
    })
    setOver(true)
  }
  if (over)
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone={ok >= list.length * 0.7 ? 'certo' : 'pensar'} text={`${ok} de ${answered} certas. Acertar aqui é o primeiro passo. Elas voltam em outro dia para ver se você lembra; depois vêm posições novas, e a prova final são as suas próximas partidas. Jogue, volte e analise as novas. Eu comparo a frequência deste erro antes e depois de hoje.`} />
        <Session done={log.current} next={() => null} steps={[{ href: `#/treinador/treinar/${pattern.id}/novas`, label: 'Posições novas do mesmo tema', icon: 'puzzle' }, { onClick: () => { log.current = []; setRound(round + 1); setI(0); setOk(0); setAnswered(0); setOver(false) }, label: 'Mais uma rodada' }, { href: '#/hoje', label: 'Voltar para Hoje' }]} />
      </div>
    )
  if (!p || !spec) return <p className="muted">Sem posições para treinar.</p>
  return (
    <div className="col">
      <div className="small muted">Posição {i + 1} de {list.length} · {p.opening}</div>
      <PuzzlePlayer
        key={p.id + round}
        spec={spec}
        place={{ title: `${info.label}, das suas partidas`, href: '#/treinador/treinar/' + pattern.id }}
        onOutcome={(o) => log.current.push({ ex: { spec, onResult: () => {} }, o })}
        onResult={(good, r) => {
          const id = 'own:' + p.id
          setAnswered((n) => n + 1)
          if (good && !r.hint) setOk((n) => n + 1)
          setState((s) => {
            s.srs[id] = srsReview(s.srs[id], good ? (r.hint ? 1 : 2) : 0)
            // sem isto a revisão espaçada não acharia a posição depois
            if (!s.own.some((o) => o.id === p.id)) s.own = [p, ...s.own].slice(0, 120)
          })
          if (good) gainXp(15, 'puzzles')
        }}
        onNext={next}
      />
    </div>
  )
}
