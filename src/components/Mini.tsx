/** Tabuleiro pequeno e parado, para reconhecer uma posição na lista. O nome vem escrito ao lado. */
import { useMemo } from 'react'
import { piecesFromFen, sqToXY, type Color } from '../lib/chessutil'
import { useStore } from '../lib/store'

export default function Mini({ fen, side = 'w' }: { fen: string; side?: Color }) {
  const theme = useStore((s) => s.settings.boardTheme)
  const list = useMemo(() => piecesFromFen(fen), [fen])
  return (
    <span className={'mini m-' + theme} aria-hidden>
      {list.map(({ sq, p }) => { const [x, y] = sqToXY(sq, side); return <img key={sq} src={`pieces/${p}.svg`} alt="" loading="lazy" draggable={false} style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }} /> })}
    </span>
  )
}
