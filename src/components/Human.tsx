/** O que as pessoas de cada nível jogariam nesta posição (Maia-2, no navegador). */
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { human, difficulty, trained, LEVELS, levelName, SIZE_MB, type Guess, type Hard } from '../lib/human'
import { useStore, setState, getState } from '../lib/store'
import { sanPt } from '../lib/chessutil'
import type { Report } from '../lib/profile'

export function useHuman() {
  useSyncExternalStore(human.subscribe, human.snapshot)
  return human
}
const allow = () => {
  setState((s) => { s.settings.humano = true })
  void human.start().catch(() => undefined)
}
/** Pede licença antes de baixar o modelo; depois da primeira vez, abre sozinho. */
export function HumanGate({ children, why }: { children: ReactNode; why: string }) {
  const h = useHuman()
  const ok = useStore((s) => s.settings.humano)
  useEffect(() => {
    if (ok && h.status === 'fora') void h.start().catch(() => undefined)
  }, [ok, h, h.status])
  if (h.status === 'pronto') return <>{children}</>
  if (h.status === 'baixando')
    return (
      <div className="card flat" role="status">
        <div className="small">Abrindo o modelo de jogadores… {Math.round(h.progress * 100)}%</div>
        <div className="bar mt"><i style={{ width: `${h.progress * 100}%` }} /></div>
      </div>
    )
  return (
    <div className="card flat col">
      {h.status === 'erro' && <div className="notice err">O modelo não abriu. Confira a conexão e tente de novo.</div>}
      <p className="small" style={{ margin: 0 }}>{why}</p>
      <p className="tiny muted" style={{ margin: 0 }}>Baixa cerca de {SIZE_MB} MB na primeira vez. Depois funciona no seu aparelho, e nenhuma posição é enviada.</p>
      <div><button className="btn sm" onClick={allow}>{h.status === 'erro' ? 'Tentar de novo' : 'Ativar'}</button></div>
    </div>
  )
}

/** Rating mais recente do aluno, para começar no nível dele. */
export const myRating = () => {
  const g = (getState().profile.report as Report | undefined)?.games
  return g?.length ? [...g].sort((a, b) => b.date - a.date)[0].myRating : 1500
}
export const nearLevel = (r: number) => LEVELS.reduce((a, l) => (Math.abs(l - r) < Math.abs(a - r) ? l : a), LEVELS[0])
export const LevelSelect = ({ value, onChange, label = 'Nível' }: { value: number; onChange: (n: number) => void; label?: string }) => (
  <label className="small">{label} <select className="input" value={value} onChange={(e) => onChange(+e.target.value)}>{LEVELS.map((l) => <option key={l} value={l}>{levelName(l)}</option>)}</select></label>
)
const pct = (p: number) => (p < 0.01 ? 'menos de 1%' : `${Math.round(p * 100)}%`)

export default function HumanPanel({ fen, onPlay }: { fen: string; onPlay: (uci: string) => void }) {
  if (!trained(fen)) return <p className="small muted">O modelo não aprendeu os cinco primeiros lances. Na abertura, use a aba Explorador; do sexto lance em diante, volte aqui.</p>
  return <HumanGate why="Veja o que jogadores de cada nível costumam escolher nesta posição e se o lance bom é fácil de achar."><Panel fen={fen} onPlay={onPlay} /></HumanGate>
}
function Panel({ fen, onPlay }: { fen: string; onPlay: (uci: string) => void }) {
  const [level, setLevel] = useState(() => nearLevel(myRating()))
  const [all, setAll] = useState<{ fen: string; g: Guess[][] } | null>(null)
  const [hard, setHard] = useState<{ k: string; h: Hard | null } | null>(null)
  const [err, setErr] = useState(false)
  const k = fen + level
  useEffect(() => {
    let on = true
    setErr(false)
    // espera o aluno parar de navegar antes de gastar processador
    const t = setTimeout(() => {
      human.predict(fen, LEVELS).then((g) => on && setAll({ fen, g })).catch(() => on && setErr(true))
      difficulty(fen, level).then((h) => on && setHard({ k, h })).catch(() => undefined)
    }, 250)
    return () => {
      on = false
      clearTimeout(t)
    }
  }, [fen, level, k])
  const g = all?.fen === fen ? all.g[LEVELS.indexOf(level)] : null
  const h = hard?.k === k ? hard.h : null
  const best = useMemo(() => h && [...h.moves].sort((a, b) => a.loss - b.loss)[0], [h])
  if (err) return <div className="notice err">Não consegui calcular esta posição.</div>
  return (
    <div className="col">
      <LevelSelect value={level} onChange={setLevel} />
      {!g ? <p className="small muted" role="status">Calculando…</p> : !g.length ? <p className="small muted">A partida acabou aqui.</p> : (
        <>
          {h && <p className="small" style={{ margin: 0 }}>Nesse nível, <b>{h.good >= 0.95 ? 'quase todos' : `cerca de ${Math.round(h.good * 10)} em cada 10`}</b> achariam um lance bom{h.err >= 0.05 && <> e {pct(h.err)} cometeriam um erro sério</>}.</p>}
          <table className="tbl"><thead><tr><th>Lance</th><th>Escolheriam</th><th>Custo</th></tr></thead><tbody>
            {g.slice(0, 6).map((m) => {
              const loss = h?.moves.find((x) => x.uci === m.uci)?.loss
              return (
                <tr key={m.uci}>
                  <td><button className="btn sm" onClick={() => onPlay(m.uci)}>{sanPt(m.san)}</button></td>
                  <td style={{ width: '45%' }}><span className="row" style={{ flexWrap: 'nowrap', gap: 8 }}><span className="bar grow"><i style={{ width: `${m.p * 100}%` }} /></span>{pct(m.p)}</span></td>
                  <td>{loss === undefined ? '…' : loss < 1 ? 'nenhum' : `${Math.round(loss)} ${Math.round(loss) === 1 ? 'ponto' : 'pontos'}`}</td>
                </tr>
              )
            })}
          </tbody></table>
          {best && all && (
            <details className="small">
              <summary>Quem acha {sanPt(best.san)}, o melhor lance</summary>
              <table className="tbl"><tbody>
                {LEVELS.map((l, i) => { const p = all.g[i].find((m) => m.uci === best.uci)?.p ?? 0; return <tr key={l}><td style={{ whiteSpace: 'nowrap' }}>{levelName(l)}</td><td style={{ width: '50%' }}><span className="bar" style={{ display: 'block' }}><i style={{ width: `${p * 100}%` }} /></span></td><td>{pct(p)}</td></tr> })}
              </tbody></table>
            </details>
          )}
          <p className="tiny muted" style={{ margin: 0 }}>Estimativa do Maia-2, que aprendeu com partidas rápidas do Lichess. Custo em pontos de chance de vitória, pelo Stockfish. Lance popular não é o mesmo que lance bom.</p>
        </>
      )}
    </div>
  )
}
