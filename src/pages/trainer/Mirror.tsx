import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach from '../../components/Coach'
import { mirrorMove, styleOf } from '../../lib/mirror'
import { safeChess, playUci, sanPt, type Color } from '../../lib/chessutil'
import { sansToTree, toPgn } from '../../lib/pgn'
import { sfxForSan } from '../../lib/sound'
import { go } from '../../lib/router'
import type { GameRecord } from '../../lib/record'

export default function Mirror({ recs }: { recs: GameRecord[] }) {
  const [me, setMe] = useState<Color | null>(null)
  if (!me)
    return (
      <div className="col" style={{ maxWidth: 760, gap: 18 }}>
        <p style={{ margin: 0 }}>Um adversário que joga como você: repete suas aberturas e erra na mesma medida, em cada fase e nas posições críticas. Jogar contra ele mostra como é enfrentar os seus próprios hábitos.</p>
        {recs.length < 20 && <div className="notice">Com {recs.length} partidas analisadas o retrato ainda é grosseiro. A partir de 20 ele fica mais fiel.</div>}
        <div className="row">
          <button className="btn pri" onClick={() => setMe('w')}>Jogar de brancas</button>
          <button className="btn" onClick={() => setMe('b')}>Jogar de pretas</button>
        </div>
      </div>
    )
  return <Game key={me} recs={recs} me={me} onExit={() => setMe(null)} />
}

function Game({ recs, me, onExit }: { recs: GameRecord[]; me: Color; onExit: () => void }) {
  const him: Color = me === 'w' ? 'b' : 'w'
  const style = useMemo(() => styleOf(recs, him), [recs, him])
  const [sans, setSans] = useState<string[]>([])
  const [info, setInfo] = useState('')
  const [err, setErr] = useState(false)
  const live = useRef(true)
  const { ch, last } = useMemo(() => {
    const ch = safeChess()
    let last: [string, string] | null = null
    for (const s of sans) {
      const m = ch.move(s)
      last = [m.from, m.to]
    }
    return { ch, last }
  }, [sans])
  const over = ch.isGameOver()
  const myTurn = ch.turn() === me
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  useEffect(() => {
    if (over || myTurn) return
    let ok = true
    void (async () => {
      try {
        const [c] = await Promise.all([mirrorMove(ch.fen(), sans.length, style), new Promise((r) => setTimeout(r, 500))])
        if (!ok || !live.current || !c) return
        const m = playUci(safeChess(ch.fen()), c.uci)
        if (!m) return
        sfxForSan(m.san)
        setInfo(c.from === 'repertorio' ? `${sanPt(m.san)}: é o que você costuma jogar aqui.` : c.loss >= 10 ? `${sanPt(m.san)}: há um erro neste lance. Encontre a punição.` : `${sanPt(m.san)}.`)
        setSans((s) => [...s, m.san])
      } catch {
        if (ok) setErr(true)
      }
    })()
    return () => {
      ok = false
    }
  }, [sans]) // eslint-disable-line
  const onMove = (from: string, to: string, promo?: string) => {
    const m = playUci(safeChess(ch.fen()), from + to + (promo ?? ''))
    if (!m) return
    sfxForSan(m.san)
    setSans([...sans, m.san])
  }
  const review = () => {
    const t = sansToTree(sans)
    t.headers = { White: me === 'w' ? 'Você' : 'Seu espelho', Black: me === 'b' ? 'Você' : 'Seu espelho', Orientation: me === 'w' ? 'white' : 'black' }
    sessionStorage.setItem('fx-analise', toPgn(t))
    go('/analise/sessao/' + me)
  }
  const result = !over ? '' : ch.isCheckmate() ? (myTurn ? 'Seu espelho deu mate.' : 'Você deu mate no seu espelho.') : 'Empate.'
  return (
    <div className="study">
      <div className="board-col">
        <Board fen={ch.fen()} orientation={me} movable={!over && myTurn ? me : 'none'} onMove={!over && myTurn ? onMove : undefined} lastMove={last} />
        <div className="ctrl">
          <button className="btn" disabled={sans.length < 2 || !myTurn} onClick={() => { setInfo(''); setSans(sans.slice(0, -2)) }}>Voltar lance</button>
          <button className="btn" disabled={sans.length < 2} onClick={review}>Revisar partida</button>
          <button className="btn ghost" onClick={onExit}>Nova partida</button>
        </div>
      </div>
      <div className="panel">
        {err ? <div className="notice err">O motor não abriu neste navegador.</div> : <Coach tone={over ? 'certo' : 'pensar'} text={over ? result : myTurn ? info || 'Sua vez.' : 'Seu espelho está pensando…'} />}
        <div className="movetree" aria-label="Lances">{sans.map((s, i) => <span key={i}>{i % 2 === 0 && <span className="mvn">{i / 2 + 1}.</span>}{sanPt(s)} </span>)}</div>
      </div>
    </div>
  )
}
