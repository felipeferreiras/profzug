/** Rodada de puzzles em que só a primeira resposta sem dica conta. O tema fica escondido. */
import { useMemo } from 'react'
import PuzzlePlayer from './PuzzlePlayer'
import { bankSpec, logPuzzle, type BankPuzzle } from '../lib/bank'

export default function PuzzleRound({ p, head, onResult, onNext }: { p: BankPuzzle; head: string; onResult: (ok: boolean) => void; onNext: () => void }) {
  const spec = useMemo(() => ({ ...bankSpec(p, true), title: undefined }), [p])
  return (
    <div className="col">
      <div className="small muted">{head}</div>
      <PuzzlePlayer key={p.id} spec={spec} onResult={(ok, r) => { logPuzzle(p, ok, r.hint, false); onResult(ok && !r.hint) }} onNext={onNext} />
    </div>
  )
}
