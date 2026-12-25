/** Abertura da apresentação: a cena em 3D. Ao aceitar o desafio, a câmera sobe até ver o tabuleiro de cima e ele passa a ser jogado de verdade.
    Peças e filme: ver public/licencas/pecas-3d.txt. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatLine, playUci, safeChess, sanPt, uciLineToSan } from '../lib/chessutil'
import { calm, PAUSE } from '../lib/movimento'
import { sfxForSan } from '../lib/sound'
import Board from './Board'
import { Icon } from './Icon'

const FEN = 'r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1'
const LINE = ['f6a6', 'f7f6', 'e5f6', 'g8g7', 'a6a8']
const ASK = 'As brancas jogam e dão mate em três. Sua vez.'
/** Tamanho dos filmes e onde o tabuleiro termina neles: lado sobre a altura (deitado) ou a largura (em pé), e centro. */
const WIDE = { w: 1600, h: 900, side: 720, dx: 160 }, TALL = { w: 720, h: 1280, side: 576, dx: 0 }
const HEAD = 72

type Phase = 'capa' | 'subindo' | 'jogo'
export default function Palco({ back }: { back?: boolean }) {
  const box = useRef<HTMLElement>(null)
  const film = useRef<HTMLVideoElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [tall, setTall] = useState(() => window.innerWidth < window.innerHeight)
  const [at, setAt] = useState({ side: 0, x: 0, y: 0 })
  const [phase, setPhase] = useState<Phase>('capa')
  const kind = tall ? 'retrato' : 'paisagem'

  // o tabuleiro de verdade cai em cima do tabuleiro do último quadro
  useLayoutEffect(() => {
    const el = box.current!
    const put = () => {
      const { width: W, height: H } = el.getBoundingClientRect()
      const t = W < H, m = t ? TALL : WIDE
      const k = Math.max(W / m.w, H / m.h)
      const side = Math.floor(Math.min(m.side * k, W - 24, t ? H - 330 : H - HEAD - 40) / 8) * 8
      setTall(t)
      setAt({ side, x: Math.min(W / 2 + m.dx * k, W - side / 2 - 12), y: t ? Math.min(H / 2, H - side / 2 - 200) : Math.max(H / 2, HEAD + side / 2 + 8) })
    }
    put()
    const r = new ResizeObserver(put)
    r.observe(el)
    return () => r.disconnect()
  }, [])

  const play = () => {
    const v = film.current
    if (calm() || !v) return setPhase('jogo')
    setPhase('subindo')
    v.currentTime = 0
    v.play().catch(() => setPhase('jogo'))
  }
  useEffect(() => {
    if (phase === 'jogo') title.current?.focus({ preventScroll: true })
    if (phase !== 'subindo') return
    // filme que não carrega não prende ninguém
    const t = window.setTimeout(() => setPhase('jogo'), 4000)
    return () => clearTimeout(t)
  }, [phase])
  const leave = () => { setPhase('capa'); if (film.current) { film.current.pause(); film.current.currentTime = 0 } }

  return (
    <section ref={box} className={`palco p-${phase}`} aria-label="Abertura">
      <div className="palco-cena" aria-hidden>
        <picture><source media="(max-aspect-ratio: 1/1)" srcSet="arte/abertura-retrato.webp" /><img src="arte/abertura-paisagem.webp" alt="" fetchPriority="high" /></picture>
        <video key={kind} ref={film} muted playsInline preload="auto" onEnded={() => setPhase('jogo')}><source src={`arte/abertura-${kind}.mp4`} type="video/mp4" /><source src={`arte/abertura-${kind}.webm`} type="video/webm" /></video>
      </div>
      <div className="palco-sombra" aria-hidden />
      <div className="palco-capa" inert={phase !== 'capa'}>
        <h1>Descubra onde você perde pontos. Treine exatamente isso.</h1>
        <p>Análise das suas partidas, táticas, finais e aberturas num só lugar, com um plano curto para cada dia.</p>
        <div className="palco-acoes">
          <a className="btn pri big" href="#/hoje">{back ? 'Voltar ao treino' : 'Começar a treinar'}</a>
          <button className="btn big vidro" onClick={play}><Icon n="play" />Jogar esta posição</button>
        </div>
        <p className="small">Sem cadastro. Seu progresso fica guardado neste navegador.</p>
      </div>
      {phase === 'jogo' && <Desafio at={at} title={title} leave={leave} back={back} />}
    </section>
  )
}

/** Sacrifício e mate: dá para sentir o treino sem sair da página. */
function Desafio({ at, title, leave, back }: { at: { side: number; x: number; y: number }; title: React.RefObject<HTMLHeadingElement | null>; leave: () => void; back?: boolean }) {
  const [fen, setFen] = useState(FEN)
  const [last, setLast] = useState<[string, string] | null>(null)
  const [i, setI] = useState(0)
  const [bad, setBad] = useState(0)
  const [msg, setMsg] = useState('Procure o xeque descoberto: a torre sai e o bispo ataca o rei.')
  const [wait, setWait] = useState(false)
  const t = useRef(0)
  useEffect(() => () => clearTimeout(t.current), [])
  const put = (f: string, l: [string, string] | null) => { setFen(f); setLast(l) }
  const onMove = (a: string, b: string, p?: string) => {
    const ch = safeChess(fen)
    const m = playUci(ch, a + b + (p ?? ''))
    if (!m) return
    sfxForSan(m.san)
    const before = fen
    put(ch.fen(), [m.from, m.to])
    setWait(true)
    if (m.from + m.to !== LINE[i]) {
      setBad((x) => x + 1)
      setMsg(`${sanPt(m.san)} ainda não. Há um lance mais forte com xeque.`)
      t.current = window.setTimeout(() => { put(before, null); setWait(false) }, PAUSE)
      return
    }
    if (i + 1 >= LINE.length) { setI(LINE.length); return setMsg('Mate. É assim que se treina aqui: você joga, o adversário responde e a ideia fica.') }
    setMsg('Certo. O adversário responde…')
    t.current = window.setTimeout(() => {
      const r = playUci(ch, LINE[i + 1])!
      sfxForSan(r.san)
      put(ch.fen(), [r.from, r.to])
      setI(i + 2)
      setMsg(`Ele jogou ${sanPt(r.san)}. Continue.`)
      setWait(false)
    }, PAUSE)
  }
  const over = i >= LINE.length
  const sans = uciLineToSan(FEN, LINE.slice(0, i))
  const again = () => { put(FEN, null); setI(0); setWait(false); setMsg('De novo, agora sem ajuda.') }
  return (
    <>
      <div className={'palco-tab' + (over ? ' fx-ok' : bad ? ` fx-bad${bad % 2}` : '')} style={{ width: at.side, left: at.x - at.side / 2, top: at.y - at.side / 2 }}>
        <Board fen={fen} orientation="w" movable={over || wait ? 'none' : 'w'} onMove={over || wait ? undefined : onMove} lastMove={last} coords={false} />
      </div>
      <div className="palco-jogo">
        <h2 ref={title} tabIndex={-1}>{over ? 'Xeque-mate' : ASK}</h2>
        <p aria-live="polite">{msg}</p>
        {sans.length > 0 && <p className="meta">{formatLine(FEN, sans)}</p>}
        <div className="palco-acoes">
          {over ? <><a className="btn pri big" href="#/hoje">{back ? 'Voltar ao treino' : 'Começar a treinar'}</a><button className="btn vidro big" onClick={again}>De novo</button></>
            : <><button className="btn vidro" onClick={() => setMsg(`A linha: ${formatLine(fen, uciLineToSan(fen, LINE.slice(i)))}.`)}>Ver a linha</button><button className="btn ghost" onClick={leave}>Voltar</button></>}
        </div>
      </div>
    </>
  )
}
