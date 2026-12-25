/** Demonstração lance a lance: avança e volta, com o lance feito em verde e a explicação de cada um. */
import { useEffect, useState } from 'react'
import Board from '../../components/Board'
import { Icon } from '../../components/Icon'
import { sanPt, safeChess, playUci, type Color } from '../../lib/chessutil'
import type { Shape } from '../../lib/pgn'
import { sfxForSan } from '../../lib/sound'
import { BEAT, useCalm } from '../../lib/movimento'

export default function Demo({ fen, shapes, moves, orientation = 'w', intro, legend }: { fen: string; shapes?: Shape[]; /** [lance, o que ele faz] */ moves: (readonly [string, string])[]; orientation?: Color; intro: string; legend?: boolean }) {
  const [at, setAt] = useState(0)
  const [auto, setAuto] = useState(false)
  const calm = useCalm()
  const ch = safeChess(fen)
  const line = [{ fen, san: '', uci: '' }]
  for (const [uci] of moves) {
    const m = playUci(ch, uci)
    if (!m) break
    line.push({ fen: ch.fen(), san: m.san, uci })
  }
  const last = line.length - 1
  const cur = line[at]
  const label = (i: number) => { const p = line[i - 1].fen.split(' '); return `${+p[5] - +(fen.split(' ')[5] ?? 1) + 1}${p[1] === 'w' ? '.' : '…'} ${sanPt(line[i].san)}` }
  const go = (i: number) => { setAt(i); if (i > at && line[i].san) sfxForSan(line[i].san) }
  // sozinha, cada lance fica o tempo de ler a explicação dele
  useEffect(() => {
    if (!auto) return
    if (at >= last) return setAuto(false)
    const t = setTimeout(() => go(at + 1), at ? BEAT + moves[at - 1][1].length * 45 : 300)
    return () => clearTimeout(t)
  }, [auto, at]) // eslint-disable-line
  const text = at ? `${label(at)} ${moves[at - 1][1]}`.trim() : intro
  return (
    <>
      <Board fen={cur.fen} orientation={orientation} movable="none" lastMove={at ? [cur.uci.slice(0, 2), cur.uci.slice(2, 4)] : undefined} autoShapes={at ? [] : shapes ?? []} />
      {last > 0 && (
        <div className="row" role="group" aria-label="Demonstração lance a lance">
          <button className="btn" disabled={!at} onClick={() => { setAuto(false); go(at - 1) }}><Icon n="ant" size={16} />Voltar</button>
          <button className="btn pri" disabled={at === last} onClick={() => { setAuto(false); go(at + 1) }}>{at ? 'Avançar' : 'Ver lance a lance'}<Icon n="prox" size={16} /></button>
          {!calm && at < last && <button className="btn" aria-pressed={auto} onClick={() => setAuto(!auto)}>{auto ? 'Pausar' : <><Icon n="play" />Reproduzir</>}</button>}
          <span className="small muted">{at} de {last}</span>
          {at > 0 && <button className="btn ghost sm" onClick={() => { setAuto(false); go(0) }}>Do começo</button>}
        </div>
      )}
      <p className="small" aria-live="polite">{text}</p>
      {legend && !at && !!shapes?.length && <p className="tiny muted" style={{ margin: 0 }}>{shapes.some((s) => s.brush === 'G') && 'Verde: o lance de agora. '}{shapes.some((s) => s.brush === 'B') && 'Azul: ideia para depois, linha ou casa importante. '}{shapes.some((s) => s.brush === 'R') && 'Vermelho: casa proibida, ataque ou alvo.'}</p>}
    </>
  )
}
