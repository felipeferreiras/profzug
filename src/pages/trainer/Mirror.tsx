import { glide } from '../../lib/gestos'
import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach from '../../components/Coach'
import { mirrorMove, styleOf, EMPTY, type Style } from '../../lib/mirror'
import { safeChess, playUci, sanPt, type Color } from '../../lib/chessutil'
import { sansToTree, toPgn } from '../../lib/pgn'
import { rest } from '../../lib/movimento'
import { sfxForSan } from '../../lib/sound'
import { go } from '../../lib/router'
import Tournament from './Tournament'
import { HumanGate, LevelSelect, nearLevel, useHuman } from '../../components/Human'
import { levelName } from '../../lib/human'
import type { GameRecord } from '../../lib/record'

export default function Mirror({ recs }: { recs: GameRecord[] }) {
  const [me, setMe] = useState<Color | null>(null)
  const [who, setWho] = useState<'eu' | 'nivel' | 'torneio'>('eu')
  const mine = recs[recs.length - 1]?.myRating || 1500
  const [level, setLevel] = useState(() => nearLevel(mine))
  const h = useHuman()
  const style = useMemo(() => (me && who === 'eu' ? styleOf(recs, me === 'w' ? 'b' : 'w') : EMPTY), [recs, me, who])
  const ready = h.status === 'pronto'
  if (me) return <Play key={me} style={style} me={me} who={who === 'eu' ? 'Seu espelho' : `Jogador ${level < 1100 || level >= 2000 ? '' : 'de '}${levelName(level)}`} rating={ready ? (who === 'eu' ? mine : level) : undefined} onExit={() => setMe(null)} />
  return (
    <div className="col" style={{ maxWidth: 760, gap: 18 }}>
      <div className="tabs" ref={glide} style={{ alignSelf: 'flex-start' }}>
        <button className={who === 'eu' ? 'on' : ''} aria-pressed={who === 'eu'} onClick={() => setWho('eu')}>Contra mim</button>
        <button className={who === 'nivel' ? 'on' : ''} aria-pressed={who === 'nivel'} onClick={() => setWho('nivel')}>Contra um nível</button>
        <button className={who === 'torneio' ? 'on' : ''} aria-pressed={who === 'torneio'} onClick={() => setWho('torneio')}>Torneio</button>
      </div>
      {who !== 'torneio' && <p style={{ margin: 0 }}>{who === 'eu' ? <>Um adversário que repete suas aberturas e depois {ready ? 'joga como alguém do seu nível' : 'erra na mesma medida que você'}. Jogar contra ele mostra como é enfrentar os seus próprios hábitos.</> : 'Um adversário que escolhe os lances que pessoas daquele nível costumam escolher, com os erros típicos delas. Bem diferente de um motor enfraquecido.'}</p>}
      <HumanGate why={who === 'eu' ? 'Com o modelo de jogadores, seu espelho erra como gente do seu nível, e não como um motor enfraquecido. Sem ele, dá para jogar do mesmo jeito.' : 'Esse adversário precisa do modelo de jogadores.'}>
        {who === 'torneio' && <Tournament mine={mine} />}
        {who === 'nivel' && <LevelSelect value={level} onChange={setLevel} />}
      </HumanGate>
      {who === 'eu' && recs.length < 20 && <div className="notice">Com {recs.length} partidas analisadas o retrato ainda é grosseiro. A partir de 20 ele fica mais fiel.</div>}
      {who !== 'torneio' && <div className="row">
        <button className="btn pri" disabled={who === 'nivel' && !ready} onClick={() => setMe('w')}>Jogar de brancas</button>
        <button className="btn" disabled={who === 'nivel' && !ready} onClick={() => setMe('b')}>Jogar de pretas</button>
      </div>}
    </div>
  )
}

/** Partida contra um adversário imitado. `rating` liga o modelo de jogadores. */
export function Play({ style, me, who, rating, onExit, onEnd }: { style: Style; me: Color; who: string; rating?: number; onExit: () => void; /** partida valendo: sem voltar lance, resultado registrado uma vez */ onEnd?: (r: 'win' | 'draw' | 'loss') => void }) {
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
        const [c] = await Promise.all([mirrorMove(ch.fen(), sans.length, style, undefined, undefined, rating ? { rating } : undefined), rest(Date.now())])
        if (!ok || !live.current || !c) return
        const m = playUci(safeChess(ch.fen()), c.uci)
        if (!m) return
        sfxForSan(m.san)
        setInfo(c.from === 'repertorio' ? `${sanPt(m.san)}: é o que ${who === 'Seu espelho' ? 'você' : who} costuma jogar aqui.` : c.loss >= 10 ? `${sanPt(m.san)}: há um erro neste lance. Encontre a punição.` : `${sanPt(m.san)}.`)
        setSans((s) => [...s, m.san])
      } catch {
        if (ok) setErr(true)
      }
    })()
    return () => {
      ok = false
    }
  }, [sans]) // eslint-disable-line
  const reported = useRef(false)
  const [quit, setQuit] = useState(false)
  const end = (r: 'win' | 'draw' | 'loss') => {
    if (reported.current) return
    reported.current = true
    onEnd?.(r)
  }
  useEffect(() => {
    if (over) end(ch.isCheckmate() ? (myTurn ? 'loss' : 'win') : 'draw')
  }, [over]) // eslint-disable-line
  const onMove = (from: string, to: string, promo?: string) => {
    const m = playUci(safeChess(ch.fen()), from + to + (promo ?? ''))
    if (!m) return
    sfxForSan(m.san)
    setSans([...sans, m.san])
  }
  const review = () => {
    const t = sansToTree(sans)
    t.headers = { White: me === 'w' ? 'Você' : who, Black: me === 'b' ? 'Você' : who, Orientation: me === 'w' ? 'white' : 'black' }
    sessionStorage.setItem('fx-analise', toPgn(t))
    go('/analise/sessao/' + me)
  }
  const result = !over ? '' : ch.isCheckmate() ? (myTurn ? `${who} deu mate.` : 'Você deu mate.') : 'Empate.'
  return (
    <div className="study">
      <div className="board-col">
        <Board fen={ch.fen()} orientation={me} movable={!over && myTurn ? me : 'none'} onMove={!over && myTurn ? onMove : undefined} lastMove={last} />
        <div className="ctrl">
          {!onEnd && <button className="btn" disabled={sans.length < 2 || !myTurn} onClick={() => { setInfo(''); setSans(sans.slice(0, -2)) }}>Voltar lance</button>}
          {onEnd && !over && (quit ? <button className="btn" onClick={() => { end('loss'); onExit() }}>Confirmar abandono</button> : <button className="btn" onClick={() => setQuit(true)}>Abandonar</button>)}
          <button className="btn" disabled={sans.length < 2 || (!!onEnd && !over)} onClick={review}>Revisar partida</button>
          {(!onEnd || over) && <button className={'btn' + (onEnd ? ' pri' : ' ghost')} onClick={onExit}>{onEnd ? 'Voltar ao torneio' : 'Nova partida'}</button>}
        </div>
      </div>
      <div className="panel">
        {err ? <div className="notice err">O motor não abriu neste navegador.</div> : <Coach tone={over ? 'certo' : 'pensar'} text={over ? result : myTurn ? info || 'Sua vez.' : `${who} está pensando…`} />}
        <div className="movetree" aria-label="Lances">{sans.map((s, i) => <span key={i}>{i % 2 === 0 && <span className="mvn">{i / 2 + 1}.</span>}{sanPt(s)} </span>)}</div>
      </div>
    </div>
  )
}
