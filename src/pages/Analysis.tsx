import { glide } from '../lib/gestos'
import { Icon } from '../components/Icon'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { pack, unpack, fitsLink } from '../lib/share'
import Board from '../components/Board'
import EvalBar from '../components/EvalBar'
import EvalGraph from '../components/EvalGraph'
import MoveTree from '../components/MoveTree'
import Montar from '../components/Montar'
import EnginePanel, { useLiveEngine } from '../components/EnginePanel'
import Explorer from '../components/Explorer'
import HumanPanel from '../components/Human'
import Coach, { type Tone } from '../components/Coach'
import { useTree } from '../lib/useTree'
import { parsePgn, newTree, toPgn, mainline, splitPgn, deleteNode, promoteVariation, findPath, type GameTree, type Shape } from '../lib/pgn'
import { START_FEN, sanPt, uciLineToSan, formatLine, type Color } from '../lib/chessutil'
import { reviewGame, KLASS_INFO, type GameReview, type Klass } from '../lib/review'
import { explainMove, MOTIF_LABEL } from '../lib/explain'
import { hash } from '../lib/ciclos'
import { gainOnce, setState } from '../lib/store'
import { toast } from '../lib/router'
import { ENGINE_INFO, fmtEval } from '../lib/engine'

const DEPTH = 12
function initialTree(args: string[]): GameTree {
  try {
    if (args[0] === 'fen' && args[1]) return newTree(decodeURIComponent(args[1]))
    if (args[0] === 'pgn' && args[1]) return parsePgn(unpack(args[1]) || '')
    if (args[0] === 'sessao') {
      const p = sessionStorage.getItem('fx-analise')
      if (p) return parsePgn(p)
    }
  } catch {
    /* cai no padrão */
  }
  return newTree()
}

export default function Analysis({ args }: { args: string[] }) {
  const t = useTree(useMemo(() => initialTree(args), [args.join('/')])) // eslint-disable-line
  const [orientation, setOrientation] = useState<Color>(() => (args[2] === 'b' || t.tree.headers.Orientation === 'black' ? 'b' : 'w'))
  const [engineOn, setEngineOn] = useState(true)
  const [tab, setTab] = useState<'lances' | 'explorador' | 'humano' | 'importar'>('lances')
  const [review, setReview] = useState<GameReview | null>(null)
  const [reviewMap, setReviewMap] = useState<Record<string, Klass>>({})
  /** montando uma posição, do zero ou de uma imagem */
  const [mount, setMount] = useState<{ file?: File; fen?: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [pgnText, setPgnText] = useState('')
  const live = useLiveEngine(t.node.fen, engineOn)
  const best = live?.lines[0]

  useEffect(() => {
    const ml = mainline(t.tree.root)
    if (ml.length > 1 && args[0] === 'sessao') t.last()
  }, []) // eslint-disable-line

  const onShapes = (s: Shape[]) => {
    t.node.shapes = s
    t.refresh()
  }
  const playUciMove = (u: string) => t.play(u.slice(0, 2), u.slice(2, 4), u[4])
  const engineShapes: Shape[] = engineOn && best?.pv[0] ? [{ orig: best.pv[0].slice(0, 2), dest: best.pv[0].slice(2, 4), brush: 'B' }] : []

  const runReview = async () => {
    const ml = mainline(t.tree.root)
    if (ml.length < 3) return toast('Jogue ou importe uma partida primeiro.')
    engine_stop()
    setProgress(0)
    const moves = ml.slice(1).map((n, i) => ({ san: n.san!, uci: n.uci!, fenBefore: ml[i].fen, fenAfter: n.fen }))
    setFailed(false)
    let r: GameReview
    try {
      r = await reviewGame(moves, ml[0].fen, { depth: DEPTH, onProgress: (d, total) => setProgress(Math.round((d / total) * 100)) })
    } catch {
      setProgress(null)
      return setFailed(true)
    }
    setReview(r)
    const map: Record<string, Klass> = {}
    r.moves.forEach((m, i) => (map[ml[i + 1].id] = m.klass))
    setReviewMap(map)
    setProgress(null)
    // a mesma partida, com outro cabeçalho ou outra formatação, continua sendo a mesma
    const paid = gainOnce('rev:' + hash([ml[0].fen, ...moves.map((m) => m.uci)].join(' ')).toString(36), 1, 30, 'review')
    toast(paid ? 'Revisão pronta · +30 XP' : 'Revisão pronta. O XP desta partida já foi contado.')
  }
  const engine_stop = () => setEngineOn(false)

  const ml = mainline(t.tree.root)
  const mlIndex = ml.findIndex((n) => n.id === t.node.id)
  const mr = review && mlIndex > 0 ? review.moves[mlIndex - 1] : null
  const white = t.tree.headers.White || 'Brancas'
  const black = t.tree.headers.Black || 'Pretas'

  const bad = !!mr && ['imprecisao', 'erro', 'capivarada', 'perdido'].includes(mr.klass)
  const expl = useMemo(() => (mr && bad ? explainMove(mr) : null), [mr, bad])
  const autoShapes: Shape[] = expl ? expl.shapes : engineShapes

  const coach = (): { text: React.ReactNode; tone: Tone } => {
    if (!mr) return { text: review ? 'Navegue pelos lances para ver o comentário de cada um.' : 'Cole um PGN em "Importar" ou jogue no tabuleiro. Depois clique em "Revisar partida" para classificar cada lance.', tone: 'neutro' }
    const k = KLASS_INFO[mr.klass]
    const bestSan = mr.bestUci ? uciLineToSan(mr.fenBefore, mr.bestLine, 6) : []
    const phrase = k.notes[mr.ply % k.notes.length]
    return {
      text: (
        <span>
          <b style={{ color: k.color }}>{sanPt(mr.san)} — {k.label} {k.sym}</b>
          <br />
          {!expl && phrase}
          {expl ? (
            <span className="explain">
              <span className="motif">{MOTIF_LABEL[expl.motif]}</span>
              {expl.why.map((w, i) => <span key={i} className="explain-line">{w}</span>)}
              {expl.better && <span className="explain-line better">{expl.better}</span>}
              {(expl.motif === 'peca-solta' || expl.motif === 'troca-ruim') && <a href="#/taticas/penduradas">Treinar peças penduradas</a>}
              <span className="explain-key small muted">No tabuleiro: seta vermelha é a resposta do adversário, seta verde é o lance melhor na posição anterior.</span>
            </span>
          ) : bad && bestSan.length > 0 ? (
            <>
              <br />
              Melhor era <b>{formatLine(mr.fenBefore, bestSan)}</b> ({fmtEval(mr.evalBefore)}).
            </>
          ) : null}
        </span>
      ),
      tone: mr.klass === 'capivarada' ? 'atencao' : mr.klass === 'erro' || mr.klass === 'perdido' ? 'atencao' : mr.klass === 'brilhante' || mr.klass === 'otimo' ? 'certo' : 'neutro',
    }
  }
  const c = coach()

  const importPgn = (text: string) => {
    const games = splitPgn(text)
    const first = games[0] ?? text
    let tree: GameTree
    if (/^\s*([rnbqkpRNBQKP1-8]+\/){7}/.test(first.trim())) tree = newTree(first.trim())
    else tree = parsePgn(first)
    if (!tree.root.children.length && tree.root.fen === START_FEN) return toast('Não reconheci esse PGN/FEN.')
    t.load(tree)
    setReview(null)
    setReviewMap({})
    setTab('lances')
    toast(tree.truncated ? 'Partida muito longa: importei só o começo.' : games.length > 1 ? `Importei a 1ª de ${games.length} partidas.` : 'Partida importada.')
  }
  const toTrainMistakes = () => {
    if (!review) return
    const bad = review.moves.filter((m) => (m.klass === 'capivarada' || m.klass === 'erro') && m.bestUci)
    if (!bad.length) return toast('Nenhum erro grave nesta partida')
    setState((s) => {
      for (const m of bad) {
        const id = 'an-' + m.fenBefore.split(' ').slice(0, 2).join('').replace(/\//g, '')
        if (s.own.some((o) => o.id === id)) continue
        s.own.unshift({ id, fen: m.fenBefore, best: m.bestUci!, bestSan: sanPt(uciLineToSan(m.fenBefore, [m.bestUci!])[0] ?? ''), played: sanPt(m.san), loss: Math.round(m.loss), phase: m.phase, date: Date.now(), opening: t.tree.headers.Opening })
      }
    })
    toast(`${bad.length} posição(ões) enviadas para "Seus erros".`)
  }
  const shareLink = () => {
    const z = pack(toPgn(t.tree))
    if (!fitsLink(z)) return toast('Esta análise é grande demais para um link. Baixe o PGN e envie o arquivo.')
    const url = window.location.href.split('#')[0] + '#/analise/pgn/' + z
    navigator.clipboard?.writeText(url)
    toast('Link copiado')
  }
  const downloadPgn = () => {
    const blob = new Blob([toPgn(t.tree)], { type: 'application/x-chess-pgn' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'analise.pgn'
    a.click()
  }
  const curPath = findPath(t.tree.root, t.node.id) ?? []
  const byImage = (f?: File | null) => {
    if (!f) return
    if (f.size > 20e6) return toast('Imagem grande demais. O limite é 20 MB.')
    setEngineOn(false)
    setMount({ file: f })
  }
  // colar uma captura de tela em qualquer ponto da análise
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'))
      if (f) { e.preventDefault(); byImage(f) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, []) // eslint-disable-line

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Análise</h1>
          <p>Stockfish 18 no seu navegador · setas com botão direito (Shift=vermelho, Alt=azul, Ctrl=amarelo) · ← → para navegar</p>
        </div>
      </div>
      {mount ? <Montar file={mount.file} fen={mount.fen} onCancel={() => { setMount(null); setEngineOn(true) }} onDone={(fen, side) => {
        t.load(newTree(fen))
        setReview(null)
        setReviewMap({})
        setOrientation(side)
        setMount(null)
        setEngineOn(true)
        setTab('lances')
        toast('Posição pronta para analisar.')
      }} /> : <div className="study">
        <div className="board-col">
          <div className="player"><span className="clr" style={{ background: orientation === 'w' ? '#333' : '#eee' }} />{orientation === 'w' ? black : white}</div>
          <div className={'board-wrap' + (engineOn ? '' : ' nobar')}>
            {engineOn && <EvalBar fen={t.node.fen} line={best} orientation={orientation} />}
            <Board
              fen={t.node.fen}
              orientation={orientation}
              onMove={(f, to, p) => t.play(f, to, p)}
              movable="both"
              lastMove={t.node.uci ? [t.node.uci.slice(0, 2), t.node.uci.slice(2, 4)] : null}
              shapes={t.node.shapes}
              autoShapes={autoShapes}
              onShapesChange={onShapes}
              highlights={mr && mr.klass !== 'livro' && t.node.uci ? { [t.node.uci.slice(2, 4)]: KLASS_INFO[mr.klass].color } : undefined}
            />
          </div>
          <div className="player"><span className="clr" style={{ background: orientation === 'w' ? '#eee' : '#333' }} />{orientation === 'w' ? white : black}</div>
          <div className="ctrl">
            <button className="btn icon" onClick={t.first} title="Início" aria-label="Início"><Icon n="inicio" /></button>
            <button className="btn icon" onClick={t.prev} title="Anterior" aria-label="Anterior"><Icon n="ant" /></button>
            <button className="btn icon" onClick={t.next} title="Próximo" aria-label="Próximo"><Icon n="prox" /></button>
            <button className="btn icon" onClick={t.last} title="Fim" aria-label="Fim"><Icon n="fim" /></button>
            <button className="btn icon" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} title="Virar tabuleiro" aria-label="Virar tabuleiro"><Icon n="flip" /></button>
            <button className={'btn icon' + (engineOn ? ' pri' : '')} onClick={() => setEngineOn((v) => !v)} title="Motor"><Icon n="motor" />Motor</button>
          </div>
          {review && <EvalGraph wp={review.wp} current={Math.max(0, mlIndex)} onSelect={(i) => t.goTo(ml[i].id)} moves={review.moves} />}
        </div>
        <div className="panel">
          <Coach text={c.text} tone={c.tone} compact />
          {engineOn && <EnginePanel fen={t.node.fen} res={live} onPlay={playUciMove} />}
          <div className="tabs" ref={glide}>
            <button className={tab === 'lances' ? 'on' : ''} onClick={() => setTab('lances')}>Lances</button>
            <button className={tab === 'explorador' ? 'on' : ''} onClick={() => setTab('explorador')}>Explorador</button>
            <button className={tab === 'humano' ? 'on' : ''} onClick={() => setTab('humano')}>Humano</button>
            <button className={tab === 'importar' ? 'on' : ''} onClick={() => setTab('importar')}>Importar / Exportar</button>
          </div>
          {tab === 'lances' && (
            <>
              <MoveTree root={t.tree.root} currentId={t.node.id} onSelect={t.goTo} klass={reviewMap} />
              {t.node.san && (
                <div className="row">
                  <input className="input" style={{ flex: 1 }} placeholder="Comentário neste lance…" value={t.node.comment} onChange={(e) => { t.node.comment = e.target.value; t.refresh() }} />
                  {curPath.length > 1 && curPath[curPath.length - 2].children[0] !== t.node && (
                    <button className="btn sm" onClick={() => { promoteVariation(t.tree.root, t.node.id); t.refresh() }}><Icon n="subir" />Principal</button>
                  )}
                  <button className="btn sm" onClick={() => { const parent = curPath[curPath.length - 2]; deleteNode(t.tree.root, t.node.id); t.goTo(parent.id) }} title="Apagar variante" aria-label="Apagar variante"><Icon n="lixo" /></button>
                </div>
              )}
              {progress !== null ? (
                <div className="card flat">
                  <div className="small">Revisando com o Stockfish… {progress}%</div>
                  <div className="bar mt"><i style={{ width: `${progress}%` }} /></div>
                </div>
              ) : (
                <div className="row">
                  <button className="btn gold" onClick={runReview}><Icon n="revisar" />Revisar partida</button>
                  <span className="tiny muted">Livre: não gasta as análises do Raio-X. O XP vale uma vez por partida.</span>
                  {review && <button className="btn" onClick={toTrainMistakes}><Icon n="alvo" />Treinar meus erros</button>}
                </div>
              )}
              {failed && <div className="notice err">O motor não abriu neste navegador. A partida continua aqui: tente de novo.</div>}
              {review && (
                <div className="card flat">
                  <div className="row" style={{ justifyContent: 'space-around' }}>
                    <div className="kpi center"><b>{review.accuracy.w}%</b><span>precisão {white}</span></div>
                    <div className="kpi center"><b>{review.accuracy.b}%</b><span>precisão {black}</span></div>
                  </div>
                  <div className="klass-grid mt">
                    <span />
                    <span className="tiny muted">Br</span>
                    <span className="tiny muted">Pr</span>
                    {(Object.keys(KLASS_INFO) as Klass[]).filter((k) => k !== 'livro').map((k) => (
                      <Fragment key={k}>
                        <span className="k"><span className="klass-dot" style={{ background: KLASS_INFO[k].color }}>{KLASS_INFO[k].sym}</span>{KLASS_INFO[k].label}</span>
                        <b>{review.counts.w[k]}</b>
                        <b>{review.counts.b[k]}</b>
                      </Fragment>
                    ))}
                  </div>
                  <div className="small muted mt">Precisão por fase — Brancas: {Object.entries(review.phaseAcc.w).map(([k, v]) => `${k} ${v}%`).join(' · ')}<br />Pretas: {Object.entries(review.phaseAcc.b).map(([k, v]) => `${k} ${v}%`).join(' · ')}</div>
                  <p className="tiny muted" style={{ marginBottom: 0 }}>{ENGINE_INFO(DEPTH)}. A mesma partida dá sempre os mesmos números.</p>
                </div>
              )}
            </>
          )}
          {tab === 'explorador' && <Explorer fen={t.node.fen} onPlay={playUciMove} />}
          {tab === 'humano' && <HumanPanel fen={t.node.fen} onPlay={playUciMove} />}
          {tab === 'importar' && (
            <div className="col">
              <label className="lbl">Cole um PGN (Chess.com, Lichess, ChessBase…) ou um FEN</label>
              <textarea className="input" value={pgnText} onChange={(e) => setPgnText(e.target.value)} placeholder='[Event "..."]&#10;1. e4 e5 2. Nf3 ...' />
              <div className="row">
                <button className="btn pri" onClick={() => importPgn(pgnText)}>Importar</button>
                <label className="btn">
                  <Icon n="arquivo" />Arquivo .pgn
                  <input type="file" accept=".pgn,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) importPgn(await f.text()) }} />
                </label>
                <label className="btn">
                  <Icon n="imagem" />Imagem do tabuleiro
                  <input type="file" accept="image/*" hidden onChange={(e) => { byImage(e.target.files?.[0]); e.target.value = '' }} />
                </label>
                <button className="btn" onClick={() => { setEngineOn(false); setMount({ fen: t.node.fen }) }}><Icon n="editar" />Montar posição</button>
                <button className="btn ghost" onClick={() => { t.load(newTree()); setReview(null); setReviewMap({}) }}>Novo tabuleiro</button>
              </div>
              <p className="tiny muted" style={{ margin: 0 }}>A imagem é lida no seu aparelho e não é enviada. Também dá para colar uma captura de tela com {/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'} V.</p>
              <label className="lbl mt">Exportar</label>
              <div className="row">
                <button className="btn" onClick={() => { navigator.clipboard?.writeText(toPgn(t.tree)); toast('PGN copiado') }}>Copiar PGN</button>
                <button className="btn" onClick={downloadPgn}>Baixar .pgn</button>
                <button className="btn" onClick={shareLink}><Icon n="link" />Link da análise</button>
                <button className="btn" onClick={() => { navigator.clipboard?.writeText(t.node.fen); toast('FEN copiado') }}>Copiar FEN</button>
                <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://lichess.org/analysis/${t.node.fen.replace(/ /g, '_')}`}>Abrir no Lichess ↗</a>
              </div>
              <div className="small muted">FEN: <code>{t.node.fen}</code></div>
            </div>
          )}
        </div>
      </div>}
    </div>
  )
}

