/** Separa os erros que a maioria do nível do aluno evitaria dos que são difíceis para todo mundo ali. */
import { glide } from '../../lib/gestos'
import { useEffect, useMemo, useState } from 'react'
import Coach from '../../components/Coach'
import { HumanGate, useHuman } from '../../components/Human'
import { difficulty, type Hard } from '../../lib/human'
import { spots, type Spot } from '../../lib/coach'
import { ERR, type GameRecord } from '../../lib/record'
import Spots, { fenAt } from './Spots'

const MAX = 40
/** Metade ou mais do nível acharia um lance bom: esse ponto está ao alcance. */
export const EASY = 0.5
export const HARD = 1 / 3
const seen = new Map<string, Hard | null>()
const keyOf = (s: Spot) => s.game.key + s.move.ply

export default function Level({ recs }: { recs: GameRecord[] }) {
  return (
    <HumanGate why="Um modelo que imita jogadores de cada nível mostra quais dos seus erros a maioria do seu nível evitaria. São os pontos mais fáceis de recuperar.">
      <Body recs={recs} />
    </HumanGate>
  )
}
function Body({ recs }: { recs: GameRecord[] }) {
  const h = useHuman()
  const list = useMemo(() => spots(recs).filter((s) => s.move.loss >= ERR && s.move.ply > 10).sort((a, b) => b.game.date - a.game.date).slice(0, MAX), [recs])
  const [n, setN] = useState(0)
  const [err, setErr] = useState(false)
  const [tab, setTab] = useState<'facil' | 'meio' | 'dificil'>('facil')
  useEffect(() => {
    let on = true
    void (async () => {
      for (const s of list) {
        if (!on) return
        if (!seen.has(keyOf(s)))
          try {
            seen.set(keyOf(s), await difficulty(fenAt(s.game, s.move.ply), s.game.myRating || 1500))
          } catch {
            if (on) setErr(true)
            return
          }
        if (on) setN((x) => x + 1)
      }
    })()
    return () => {
      on = false
    }
  }, [list, h])
  const done = list.filter((s) => seen.get(keyOf(s)))
  const good = (s: Spot) => seen.get(keyOf(s))!.good
  const groups = {
    facil: done.filter((s) => good(s) >= EASY),
    meio: done.filter((s) => good(s) < EASY && good(s) >= HARD),
    dificil: done.filter((s) => good(s) < HARD),
  }
  const busy = !err && done.length < list.length && n < list.length
  if (!list.length) return <p className="muted">Nenhum erro de {ERR} pontos ou mais nas partidas analisadas.</p>
  const pts = (l: Spot[]) => Math.round(l.reduce((a, s) => a + s.move.loss, 0))
  const label = { facil: 'Ao seu alcance', meio: 'Divide o nível', dificil: 'Difícil para o nível' }
  return (
    <div className="col" style={{ gap: 18 }}>
      {err && <div className="notice err">O cálculo parou no meio. Recarregue a página para continuar.</div>}
      {busy && <p className="small muted" role="status">Comparando {done.length} de {list.length} erros recentes…</p>}
      {!busy && done.length > 0 && <Coach tone="pensar" text={groups.facil.length ? `Em ${groups.facil.length} dos seus ${done.length} erros mais recentes, a maioria dos jogadores do seu nível acharia um lance bom. Eles custaram ${pts(groups.facil)} pontos de chance de vitória: comece por eles.` : `Nenhum dos seus ${done.length} erros recentes era fácil para o seu nível. Para subir, o caminho é treinar posições mais difíceis do que as que você já resolve.`} />}
      <div className="tabs" ref={glide} style={{ alignSelf: 'flex-start' }}>
        {(['facil', 'meio', 'dificil'] as const).map((k) => <button key={k} className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{label[k]} ({groups[k].length})</button>)}
      </div>
      <p className="small muted" style={{ margin: 0 }}>{{ facil: 'Metade ou mais dos jogadores do seu nível acharia um lance bom.', meio: 'Entre um terço e metade do nível acharia um lance bom.', dificil: 'Menos de um terço do nível acharia um lance bom. Vale estudar, mas sem cobrança.' }[tab]}</p>
      <Spots key={tab} list={groups[tab]} note={(s) => { const d = seen.get(keyOf(s)); const p = d?.moves.find((m) => m.uci === s.move.uci)?.p ?? 0; return d ? `No seu nível, ${Math.round(d.good * 100)}% achariam um lance bom e ${p < 0.01 ? 'quase ninguém' : `${Math.round(p * 100)}%`} escolheria o seu.` : null }} />
      <p className="tiny muted" style={{ margin: 0 }}>Estimativa do Maia-2, com o seu rating em cada partida. O modelo aprendeu com partidas rápidas do Lichess: em blitz ou no Chess.com, trate como aproximação. Ele não vê o relógio. Lance bom: perde menos de 5 pontos. Uso os {MAX} erros mais recentes, sem os cinco primeiros lances, que o modelo não aprendeu.</p>
    </div>
  )
}
