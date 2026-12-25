import { useEffect, useMemo, useRef, useState } from 'react'
import PuzzlePlayer from '../../components/PuzzlePlayer'
import Session, { type Done } from '../../components/Session'
import Coach from '../../components/Coach'
import { Gate } from '../../components/LimitNote'
import { PATTERNS } from '../../lib/coach'
import { loadBank, pick, bankSpec, logPuzzle, type BankPuzzle } from '../../lib/bank'
import { PATTERN_THEMES, FRESH_NEED } from '../../lib/mastery'
import { setState } from '../../lib/store'

/** Prova de generalização: posições que o aluno nunca viu, do mesmo tema. Só a primeira resposta sem dica conta. */
export default function TrainNew({ id }: { id: string }) {
  return <Gate m="puzzles"><Trial id={id} /></Gate>
}
function Trial({ id }: { id: string }) {
  const [list, setList] = useState<BankPuzzle[] | null>(null)
  const [err, setErr] = useState(false)
  const [i, setI] = useState(0)
  const score = useRef({ ok: 0, total: 0 })
  const [over, setOver] = useState(false)
  const log = useRef<Done[]>([])
  const load = () => loadBank().then((b) => {
    score.current = { ok: 0, total: 0 }
    log.current = []
    setI(0)
    setOver(false)
    setList(pick(b, FRESH_NEED, { themes: PATTERN_THEMES[id] }))
  }, () => setErr(true))
  useEffect(() => void load(), []) // eslint-disable-line
  const p = list?.[i]
  // o tema fica escondido: reconhecer faz parte da prova
  const spec = useMemo(() => (p ? bankSpec(p, true) : null), [p])
  if (err) return <div className="notice err">Não consegui carregar as posições. Confira a conexão e recarregue a página.</div>
  if (!list) return <p className="muted">Carregando posições…</p>
  if (over) {
    const { ok, total } = score.current
    const good = ok / Math.max(1, total) >= 0.7
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone={good ? 'certo' : 'pensar'} text={`${ok} de ${total} em posições que você nunca tinha visto. ${good ? 'O tema já funciona fora das suas partidas. Falta a prova final: jogar e ver se o erro diminui.' : 'A meta é 70%. Volte às suas posições antes de tentar de novo.'}`} />
        <Session done={log.current} next={() => null} steps={[{ href: good ? '#/laboratorio/real' : '#/treinador/treinar/' + id, label: good ? 'Treinar sem saber o tema' : 'Rever suas posições', icon: 'alvo' }, { onClick: load, label: 'Mais 8 posições', icon: 'retry' }, { href: '#/treinador/erros', label: 'Suas dificuldades' }]} />
      </div>
    )
  }
  if (!p || !spec) return <p className="muted">Sem posições para este tema.</p>
  const next = () => {
    if (i + 1 < list.length) return setI(i + 1)
    setState((s) => {
      s.training = [...s.training, { p: id, at: Date.now(), ...score.current, k: 'new' as const }].slice(-500)
    })
    setOver(true)
  }
  return (
    <div className="col">
      <div className="small muted">Posição nova {i + 1} de {list.length} · rating {p.rating}</div>
      <PuzzlePlayer
        key={p.id}
        spec={spec}
        onOutcome={(o) => log.current.push({ ex: { spec, onResult: () => {} }, o })}
        onResult={(ok, r) => {
          score.current.total++
          if (ok && !r.hint) score.current.ok++
          logPuzzle(p, ok, r.hint)
        }}
        onNext={next}
      />
      <p className="tiny muted">{PATTERNS[id].tip}</p>
    </div>
  )
}
