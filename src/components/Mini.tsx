/** Tabuleiro pequeno e parado, para reconhecer uma posição na lista. O nome vem escrito ao lado. */
import { useMemo, type CSSProperties } from 'react'
import { piecesFromFen, sqToXY, type Color } from '../lib/chessutil'
import { TABULEIROS } from '../lib/patentes'
import { useStore } from '../lib/store'

export default function Mini({ fen, side = 'w' }: { fen: string; side?: Color }) {
  const theme = useStore((s) => s.settings.boardTheme)
  const [l, d] = (TABULEIROS[theme] ?? TABULEIROS.verde).cores
  const list = useMemo(() => piecesFromFen(fen), [fen])
  return (
    <span className="mini" style={{ '--l': l, '--d': d } as CSSProperties} aria-hidden>
      {list.map(({ sq, p }) => { const [x, y] = sqToXY(sq, side); return <img key={sq} src={`pieces/${p}.svg`} alt="" loading="lazy" draggable={false} style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }} /> })}
    </span>
  )
}
