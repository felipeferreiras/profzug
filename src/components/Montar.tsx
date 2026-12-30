/** Montar uma posição casa a casa, do zero ou a partir do que foi lido de uma imagem. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Board, { pieceUrl } from './Board'
import { Icon } from './Icon'
import type { Box, Img, Read } from '../lib/foto'
import { START_FEN, type Color } from '../lib/chessutil'
import { build, castles, cellSq, fromCells, fromFen, placement, spin, type Pieces } from '../lib/montar'

const NAMES: Record<string, string> = { K: 'Rei', Q: 'Dama', R: 'Torre', B: 'Bispo', N: 'Cavalo', P: 'Peão' }
const name = (p: string) => `${NAMES[p[1]]} ${p[1] === 'Q' || p[1] === 'R' ? (p[0] === 'w' ? 'branca' : 'preta') : p[0] === 'w' ? 'branco' : 'preto'}`
const CASTLE: [string, string][] = [['K', 'Brancas, pequeno'], ['Q', 'Brancas, grande'], ['k', 'Pretas, pequeno'], ['q', 'Pretas, grande']]
const MAX = 1400

export default function Montar({ file, fen, onDone, onCancel }: { /** imagem a ler; sem ela, começa por `fen` */ file?: File; fen?: string; onDone: (fen: string, side: Color) => void; onCancel: () => void }) {
  const [im, setIm] = useState<Img | null>(null)
  const [read, setRead] = useState<Read | null>(null)
  const [st, setSt] = useState<'lendo' | 'canto1' | 'canto2' | 'editar' | 'erro'>(file ? 'lendo' : 'editar')
  const [corner, setCorner] = useState<[number, number] | null>(null)
  const [pieces, setPieces] = useState<Pieces>(() => fromFen(fen ?? START_FEN))
  const [doubt, setDoubt] = useState<string[]>([])
  const [side, setSide] = useState<Color>('w')
  const [turn, setTurn] = useState<Color>(fen?.split(' ')[1] === 'b' ? 'b' : 'w')
  const [off, setOff] = useState('')
  const [tool, setTool] = useState<string>('apagar')
  const pic = useRef<HTMLCanvasElement>(null)

  const load = async (img: Img, box?: Box) => {
    const { readBoard, fromBlack } = await import('../lib/foto')
    const r = readBoard(img, box)
    if (!r) return setSt('canto1')
    const black = fromBlack(r.cells)
    setRead(r)
    setPieces(fromCells(r.cells, black))
    setDoubt(r.doubt.map((i) => cellSq(i, black)))
    setSide(black ? 'b' : 'w')
    setSt('editar')
  }
  useEffect(() => {
    if (!file) return
    let live = true
    void (async () => {
      try {
        // a imagem é aberta e lida aqui mesmo: nada é enviado
        const bmp = await createImageBitmap(file)
        const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(bmp.width * k))
        c.height = Math.max(1, Math.round(bmp.height * k))
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.fillStyle = '#fff'
        g.fillRect(0, 0, c.width, c.height)
        g.drawImage(bmp, 0, 0, c.width, c.height)
        bmp.close()
        const img = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }
        if (!live) return
        setIm(img)
        await load(img)
      } catch {
        if (live) setSt('erro')
      }
    })()
    return () => { live = false }
  }, [file]) // eslint-disable-line
  // a imagem inteira para marcar os cantos; depois, só o tabuleiro recortado
  const crop = st === 'editar' ? read?.box : undefined
  useEffect(() => {
    const c = pic.current
    if (!c || !im) return
    const full = document.createElement('canvas')
    full.width = im.w
    full.height = im.h
    full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(im.data), im.w, im.h), 0, 0)
    const b = crop ? { x: crop.x, y: crop.y, w: crop.s * 8, h: crop.s * 8 } : { x: 0, y: 0, w: im.w, h: im.h }
    c.width = Math.round(b.w)
    c.height = Math.round(b.h)
    const g = c.getContext('2d')!
    g.drawImage(full, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height)
    if (corner) { g.fillStyle = '#e4b04a'; g.beginPath(); g.arc(corner[0], corner[1], Math.max(5, im.w / 80), 0, 7); g.fill() }
  }, [im, crop, corner, st])
  const mark = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!im || (st !== 'canto1' && st !== 'canto2')) return
    const r = e.currentTarget.getBoundingClientRect()
    const at: [number, number] = [((e.clientX - r.left) / r.width) * im.w, ((e.clientY - r.top) / r.height) * im.h]
    if (st === 'canto1' || !corner) { setCorner(at); return setSt('canto2') }
    const s = (Math.abs(at[0] - corner[0]) + Math.abs(at[1] - corner[1])) / 16
    const box = { x: Math.min(at[0], corner[0]), y: Math.min(at[1], corner[1]), s }
    setCorner(null)
    if (s < 8) return setSt('canto1')
    void load(im, box)
  }

  const can = castles(pieces)
  const res = useMemo(() => build(pieces, turn, [...can].filter((c) => !off.includes(c)).join('')), [pieces, turn, off, can])
  const put = (sq: string) => {
    setDoubt((d) => d.filter((x) => x !== sq))
    const now = pieces[sq]
    const next = { ...pieces }
    if (tool === 'apagar' || now === tool) delete next[sq]
    else next[sq] = tool
    setPieces(next)
    return next[sq] ? `${name(next[sq])} em ${sq}` : `${sq} vazia`
  }
  const turnRound = () => { setPieces(spin(pieces)); setDoubt((d) => Object.keys(spin(Object.fromEntries(d.map((x) => [x, 'x']))))); setSide(side === 'w' ? 'b' : 'w') }
  if (st !== 'editar') return (
    <div className="col" style={{ maxWidth: 720 }}>
      <h2 className="sec" style={{ margin: 0 }}>Ler um tabuleiro da imagem</h2>
      {st === 'erro' ? <div className="notice err">Não consegui abrir essa imagem. Tente em PNG ou JPG.</div>
        : <p style={{ margin: 0 }} role="status">{st === 'lendo' ? 'Procurando o tabuleiro…' : st === 'canto1' ? 'Não achei o tabuleiro sozinho. Toque no canto de cima à esquerda dele.' : 'Agora toque no canto de baixo à direita.'}</p>}
      {st !== 'erro' && <canvas ref={pic} className="foto" onClick={mark} aria-label="Imagem enviada" />}
      <p className="small muted" style={{ margin: 0 }}>Funciona com captura de tela e diagrama reto. Foto de tabuleiro de verdade, tirada em ângulo, não dá para ler.</p>
      <div className="row"><button className="btn ghost" onClick={onCancel}>Cancelar</button>{st !== 'lendo' && <button className="btn" onClick={() => { setPieces({}); setSt('editar') }}>Montar à mão</button>}</div>
    </div>
  )
  return (
    <div className="study">
      <div className="board-col">
        <Board fen={placement(pieces) + ' w - - 0 1'} orientation={side} movable="none" onSquare={put} highlights={Object.fromEntries(doubt.map((s) => [s, 'rgba(228,176,74,.6)']))} />
        <div className="pecas" role="group" aria-label="Peça a colocar">
          {['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'apagar', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'].map((p) => {
            const t = p === 'apagar' ? 'Apagar peça' : name(p)
            return <button key={p} className={tool === p ? 'on' : ''} aria-pressed={tool === p} aria-label={t} title={t} onClick={() => setTool(p)}>{p === 'apagar' ? <Icon n="lixo" size={20} /> : <img src={pieceUrl(p)} alt="" draggable={false} />}</button>
          })}
        </div>
      </div>
      <div className="panel">
        <h2 className="sec" style={{ margin: 0 }}>{read ? 'Confira a posição' : 'Montar posição'}</h2>
        <p className="small" style={{ margin: 0 }}>{read ? <>A leitura é um palpite. {doubt.length ? `Olhe primeiro ${doubt.length === 1 ? 'a casa marcada' : `as ${doubt.length} casas marcadas`}. ` : ''}Compare com a imagem, casa a casa.</> : 'Escolha uma peça embaixo do tabuleiro e toque na casa. Tocar de novo com a mesma peça apaga.'}</p>
        {read && im && <canvas ref={pic} className="foto mini" aria-label="Tabuleiro da imagem" />}
        <div className="row">
          <button className="btn sm" onClick={turnRound}><Icon n="flip" />{read ? (side === 'w' ? 'Na imagem, as pretas estão embaixo' : 'Na imagem, as brancas estão embaixo') : 'Girar as peças'}</button>
          <button className="btn sm ghost" onClick={() => { setPieces({}); setDoubt([]) }}>Limpar</button>
          {!read && <button className="btn sm ghost" onClick={() => setPieces(fromFen(START_FEN))}>Posição inicial</button>}
        </div>
        <div><span className="lbl" id="vez">Quem joga</span><div className="row" role="group" aria-labelledby="vez">{(['w', 'b'] as const).map((c) => <button key={c} className={'theme-chip' + (turn === c ? ' on' : '')} aria-pressed={turn === c} onClick={() => setTurn(c)}>{c === 'w' ? 'Brancas' : 'Pretas'}</button>)}</div>{read && <p className="tiny muted" style={{ margin: '6px 0 0' }}>A imagem não diz de quem é a vez. Escolha aqui.</p>}</div>
        {can && <fieldset className="roques"><legend className="lbl">Roque ainda possível</legend>{CASTLE.filter(([c]) => can.includes(c)).map(([c, t]) => <label key={c} className="small"><input type="checkbox" checked={!off.includes(c)} onChange={() => setOff(off.includes(c) ? off.replace(c, '') : off + c)} /> {t}</label>)}</fieldset>}
        {res.error && <div className="notice err" role="status">{res.error}</div>}
        <div className="row"><button className="btn pri" disabled={!!res.error} onClick={() => onDone(res.fen, side)}>{read ? 'Está certo, analisar' : 'Analisar'}</button><button className="btn ghost" onClick={onCancel}>Cancelar</button></div>
      </div>
    </div>
  )
}
