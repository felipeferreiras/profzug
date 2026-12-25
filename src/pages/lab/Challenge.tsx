/** Desafio da semana: as mesmas posições para todos, uma tentativa por divisão, resultado para mandar aos amigos. */
import { glide } from '../../lib/gestos'
import { useMemo, useRef, useState } from 'react'
import Coach from '../../components/Coach'
import PuzzleRound from '../../components/PuzzleRound'
import { useBank } from '../../lib/bank'
import { CHALLENGE_N, DIVISIONS, challenge, clock, rival, weekId } from '../../lib/skills'
import { getState, setState, useStore } from '../../lib/store'
import { toast } from '../../lib/router'

export default function Challenge({ args }: { args: string[] }) {
  const bank = useBank()
  const results = useStore((s) => s.challenge)
  const week = weekId()
  const guest = args[0] === week && DIVISIONS[args[1]] ? rival(args[2]) : null
  const [div, setDiv] = useState(() => (DIVISIONS[args[1]] ? args[1] : Object.keys(DIVISIONS).find((k) => getState().puzzle.rating < DIVISIONS[k].max) ?? 'c'))
  const [i, setI] = useState(-1)
  const run = useRef({ ok: 0, start: 0, secs: 0 })
  const list = useMemo(() => (bank ? challenge(bank, week, div) : []), [bank, week, div])
  if (!bank) return <p className="muted">Carregando posições…</p>
  const key = week + div
  const mine = results[key]
  if (i >= 0 && list[i])
    return (
      <PuzzleRound
        p={list[i]}
        head={`Desafio da semana · ${i + 1} de ${list.length}`}
        onResult={(ok) => { if (ok) run.current.ok++; run.current.secs += (Date.now() - run.current.start) / 1000 }}
        onNext={() => {
          run.current.start = Date.now()
          if (i + 1 < list.length) return setI(i + 1)
          const r = { ok: run.current.ok, secs: Math.round(run.current.secs), at: Date.now() }
          // a primeira tentativa é a que vale
          setState((s) => { s.challenge[key] ??= r })
          setI(-1)
        }}
      />
    )
  const share = () => {
    const url = `${window.location.href.split('#')[0]}#/laboratorio/desafio/${week}/${div}/${mine.ok}-${mine.secs}`
    const text = `Desafio da semana: acertei ${mine.ok} de ${CHALLENGE_N} em ${clock(mine.secs)}. Consegue mais? ${url}`
    navigator.clipboard.writeText(text).then(() => toast('Convite copiado'), () => toast('O navegador não deixou copiar'))
  }
  const beat = mine && guest && args[1] === div ? (mine.ok - guest.ok || guest.secs - mine.secs) : 0
  return (
    <div className="col" style={{ maxWidth: 760, gap: 18 }}>
      {args[0] && args[0] !== week && <div className="notice">Esse convite era de outra semana. Este é o desafio atual.</div>}
      {guest && !mine && <Coach text={`Quem te chamou fez ${guest.ok} de ${CHALLENGE_N} em ${clock(guest.secs)}. As posições são as mesmas para você.`} />}
      <div className="tabs" ref={glide} style={{ alignSelf: 'flex-start' }}>{Object.entries(DIVISIONS).map(([k, d]) => <button key={k} className={k === div ? 'on' : ''} aria-pressed={k === div} onClick={() => setDiv(k)}>{d.name}</button>)}</div>
      {mine ? (
        <>
          <Coach tone="certo" text={<>Você fez <b>{mine.ok} de {CHALLENGE_N}</b> em {clock(mine.secs)}.{guest && args[1] === div && (beat > 0 ? ' Passou quem te chamou.' : beat < 0 ? ` Quem te chamou fez ${guest.ok} em ${clock(guest.secs)}.` : ' Empate com quem te chamou.')}</>} />
          <div className="row"><button className="btn pri" onClick={share}>Copiar convite</button><a className="small" href="#/taticas/revisao">Rever o que errou</a></div>
          <p className="small muted" style={{ margin: 0 }}>Vale a primeira tentativa completa. O próximo sai na segunda-feira.</p>
        </>
      ) : (
        <>
          <p style={{ margin: 0 }}>{CHALLENGE_N} posições, iguais para todos que jogarem esta semana nesta divisão. Conta a primeira resposta, sem dica. O tempo só desempata.</p>
          <div><button className="btn pri" onClick={() => { run.current = { ok: 0, start: Date.now(), secs: 0 }; setI(0) }}>Começar</button></div>
        </>
      )}
      <p className="tiny muted" style={{ margin: 0 }}>Não há placar geral: o resultado fica no seu navegador e vai só para quem você mandar.</p>
    </div>
  )
}
