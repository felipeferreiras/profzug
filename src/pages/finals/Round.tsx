/** Rodada de exercícios de finais: primeiro o resultado, depois o lance. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import { Icon } from '../../components/Icon'
import { gradeMove, moverName, themeOf, type Drill, type Item } from '../../lib/finais'
import { formatLine, playUci, safeChess, sanPt, turnOf, uciLineToSan } from '../../lib/chessutil'
import type { Shape } from '../../lib/pgn'
import { sfx, sfxForSan } from '../../lib/sound'
import { useSequence } from '../../lib/useSequence'
import SeqControls from '../../components/SeqControls'
import { closeLast, logOutcome, remember, type Outcome, type Place } from '../../lib/aprendizado'

export interface Mark { theme: string; i: number; ok: boolean; o: Outcome }

const ASK: [Drill['r'], string][] = [['v', 'Ganho'], ['e', 'Empate'], ['d', 'Perdido']]
const NAME = { v: 'ganho', e: 'empatado', d: 'perdido' }
const arrow = (u: string, brush: Shape['brush']): Shape => ({ brush, orig: u.slice(0, 2), dest: u.slice(2, 4) }) as Shape

export default function Round({ items, title, hide, onEnd, onStop, place, review }: { items: Item[]; title: string; hide?: boolean; onEnd: (r: Mark[]) => void; onStop: () => void; place?: Place; /** refazer os que precisaram de ajuda: não entra em conta nenhuma */ review?: boolean }) {
  const [k, setK] = useState(0)
  const log = useRef<Mark[]>([])
  const it = items[k]
  const good = log.current.filter((x) => x.ok).length
  return (
    <div className="col">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="small muted">{title} · {k + 1} de {items.length} · {good} {good === 1 ? 'certa' : 'certas'}</span>
        <button className="btn sm ghost" onClick={onStop}>Parar</button>
      </div>
      <One key={it.theme + it.i} it={it} hide={hide} last={k + 1 === items.length} place={review ? undefined : place} onNext={(ok, o) => {
        if (!review) logOutcome('finais', o)
        log.current.push({ theme: it.theme, i: it.i, ok, o })
        if (k + 1 < items.length) setK(k + 1)
        else onEnd(log.current)
      }} />
    </div>
  )
}

function One({ it, hide, last, place, onNext }: { it: Item; hide?: boolean; last: boolean; place?: Place; onNext: (ok: boolean, o: Outcome) => void }) {
  const { d } = it
  const me = turnOf(d.f)
  const theme = themeOf(it.theme)!
  const [step, setStep] = useState<'result' | 'move' | 'end'>(d.n ? 'move' : 'result')
  const [ok, setOk] = useState(true)
  const [slow, setSlow] = useState(false)
  const q = useSequence()
  useEffect(() => { if (place) remember(place, d.f, me) }, []) // eslint-disable-line
  const [view, setView] = useState<{ fen: string; last: [string, string] | null; arrows: Shape[] }>({ fen: d.f, last: null, arrows: [] })
  const [msg, setMsg] = useState<{ t: string; e: Tone }>({ t: d.n ? `Mate em ${d.n}. Qual é o primeiro lance?` : `${theme.motor ? 'Avaliação do motor, em profundidade: esta posição tem peças demais para a tabela exata. ' : ''}As ${moverName(d.f)} jogam. Com os melhores lances dos dois lados, como está para elas?`, e: 'pensar' })
  const line = useMemo(() => formatLine(d.f, uciLineToSan(d.f, d.l)), [d])
  const keeps = useMemo(() => d.ok.map((u) => sanPt(uciLineToSan(d.f, [u])[0])), [d])

  const finish = (right: boolean, t: string) => {
    setOk(right)
    setStep('end')
    if (right) closeLast(d.f)
    setMsg({ t, e: right ? 'certo' : 'atencao' })
    sfx(right ? 'win' : 'fail')
  }
  const judge = (r: Drill['r']) => {
    const right = r === d.r
    if (d.r === 'd') {
      if (!right) setView({ fen: d.f, last: null, arrows: d.l.slice(0, 2).map((u, i) => arrow(u, i ? 'R' : 'B')) })
      return finish(right, `${right ? 'Isso' : 'Não'}: está perdido. Mesmo resistindo ao máximo: ${line}.`)
    }
    if (!d.ok.length) return finish(right, `${right ? 'Isso' : 'Não'}: está empatado, e nenhum lance muda isso.`)
    setStep('move')
    setOk(right)
    setMsg({ t: `${right ? 'Isso' : 'Não'}: está ${NAME[d.r]}. Agora ache um lance que mantém o resultado.`, e: right ? 'certo' : 'atencao' })
  }
  const onMove = (a: string, b: string, p?: string) => {
    const ch = safeChess(d.f)
    const m = playUci(ch, a + b + (p ?? ''))
    if (!m) return
    sfxForSan(m.san)
    const uci = m.from + m.to + (m.promotion ?? '')
    const g = gradeMove(d, uci)
    const others = keeps.filter((x) => x !== sanPt(m.san))
    if (g === 'lento' && !slow) {
      setSlow(true)
      return setMsg({ t: `${sanPt(m.san)} mantém a vitória, mas há mate em ${d.n}. Tente mais uma vez.`, e: 'pensar' })
    }
    if (g === 'errado') {
      const ref = d.b?.[uci] ?? []
      setView({ fen: ch.fen(), last: [m.from, m.to], arrows: ref.slice(0, 1).map((u) => arrow(u, 'R')) })
      const after = ch.isStalemate() ? ' O rei adversário ficou afogado.' : ref.length ? ` A resposta é ${formatLine(ch.fen(), uciLineToSan(ch.fen(), ref))}.` : ''
      return finish(false, `${sanPt(m.san)} deixa o resultado escapar.${after} ${keeps.length === 1 ? 'Só mantinha' : 'Mantinham'} ${keeps.slice(0, 5).join(', ')}.`)
    }
    setView({ fen: ch.fen(), last: [m.from, m.to], arrows: [] })
    if (g === 'lento') return finish(false, `${sanPt(m.san)} ainda ganha, mas não é o mate em ${d.n}. A linha era ${line}.`)
    const rest = others.length ? ` Também ${others.length === 1 ? 'servia' : 'serviam'} ${others.slice(0, 4).join(', ')}.` : ' Era o único lance.'
    finish(ok, d.n ? `Certo.${d.l[0] === uci ? ` ${line}.` : ''}${rest}` : `${ok ? 'Certo' : 'O lance está certo, mas a avaliação não estava'}.${d.l[0] === uci && d.r === 'v' ? ` Uma continuação: ${line}.` : ''}${rest}`)
  }
  return (
    <div className="study">
      <div className="board-col"><Board fen={q.cur?.fen ?? view.fen} orientation={me} lastMove={q.cur ? q.cur.last : view.last} autoShapes={q.cur ? [] : view.arrows} movable={step === 'move' ? me : 'none'} onMove={step === 'move' ? onMove : undefined} /></div>
      <div className="panel">
        {(!hide || step === 'end') && <h2 style={{ margin: 0 }}>{theme.name}</h2>}
        <Coach text={msg.t} tone={msg.e} />
        {step === 'result' && <div className="row" role="group" aria-label="Avaliação da posição">{ASK.map(([r, t]) => <button key={r} className="btn" onClick={() => judge(r)}>{t}</button>)}</div>}
        {step === 'end' && (
          <>
            {!ok && <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{theme.rules.map((r) => <li key={r}>{r}</li>)}</ul>}
            <SeqControls q={q} label="Linha principal" />
            <div className="row">
              <button className="btn pri" onClick={() => onNext(ok, !ok ? 'erro' : slow ? 'nova' : 'primeira')}>{last ? 'Ver resultado' : 'Próxima'}</button>
              {!q.n && d.l.length > 1 && <button className="btn" onClick={() => q.play(d.f, d.l)}><Icon n="play" />Ver a linha</button>}
              {!q.n && view.last && <button className="btn" onClick={() => setView({ fen: d.f, last: null, arrows: d.l.slice(0, 1).map((u) => arrow(u, 'G')) })}><Icon n="undo" />Ver a posição</button>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
