/** Torneio de cinco rodadas contra adversários imitados pelo modelo de jogadores. */
import { useState } from 'react'
import Coach from '../../components/Coach'
import { LEVELS, levelName } from '../../lib/human'
import { LevelSelect, nearLevel } from '../../components/Human'
import { EMPTY } from '../../lib/mirror'
import { ROUNDS, nextOpp, tourPoints, type Tour } from '../../lib/skills'
import { br } from '../../lib/coach'
import { setState, useStore } from '../../lib/store'
import { Play } from './Mirror'

const RES = { win: 'Vitória', draw: 'Empate', loss: 'Derrota' } as const
export default function Tournament({ mine }: { mine: number }) {
  const t = useStore((s) => s.tour) as Tour | undefined
  const [level, setLevel] = useState(() => nearLevel(mine))
  const [on, setOn] = useState(false)
  const start = () => setState((s) => { s.tour = { at: Date.now(), level, games: [] } })
  if (!t) return <div className="col"><p style={{ margin: 0 }}>Cinco partidas, sem voltar lance. Se vencer, o próximo adversário é mais forte; se perder, mais fraco. Dá para parar entre as rodadas e continuar outro dia.</p><LevelSelect value={level} onChange={setLevel} /><div><button className="btn pri" onClick={start}>Começar torneio</button></div></div>
  const n = t.games.length
  const opp = nextOpp(t, LEVELS)
  const color = (Math.floor(t.at / 1000) + n) % 2 ? 'b' : 'w'
  const over = n >= ROUNDS
  if (on && !over) return <Play key={n} style={EMPTY} me={color} who={`Rodada ${n + 1}`} rating={opp} onExit={() => setOn(false)} onEnd={(r) => setState((s) => { s.tour?.games.push({ opp, r, color }) })} />
  return (
    <div className="col">
      <Coach tone={over ? 'certo' : 'neutro'} text={over ? <>Torneio encerrado: <b>{br(tourPoints(t))} de {ROUNDS} pontos</b>.</> : `Rodada ${n + 1} de ${ROUNDS}: adversário de nível ${levelName(opp)}, você joga de ${color === 'w' ? 'brancas' : 'pretas'}.`} />
      {n > 0 && <table className="tbl"><thead><tr><th>Rodada</th><th>Adversário</th><th>Cor</th><th>Resultado</th></tr></thead><tbody>{t.games.map((g, i) => <tr key={i}><td>{i + 1}</td><td>{levelName(g.opp)}</td><td>{g.color === 'w' ? 'Brancas' : 'Pretas'}</td><td>{RES[g.r]}</td></tr>)}</tbody></table>}
      <div className="row">
        {!over && <button className="btn pri" onClick={() => setOn(true)}>Jogar rodada {n + 1}</button>}
        <button className={'btn' + (over ? ' pri' : ' ghost')} onClick={() => setState((s) => { s.tour = undefined })}>{over ? 'Novo torneio' : 'Desistir do torneio'}</button>
      </div>
    </div>
  )
}
