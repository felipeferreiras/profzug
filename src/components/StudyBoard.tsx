import { Icon } from './Icon'
/** Visualizador/editor de um capítulo de estudo (árvore + comentários + desenhos + modo prática). */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Board from './Board'
import MoveTree from './MoveTree'
import Coach from './Coach'
import EnginePanel, { useLiveEngine } from './EnginePanel'
import EvalBar from './EvalBar'
import { useTree } from '../lib/useTree'
import { toast } from '../lib/router'
import { parsePgn, toPgn, mainline, type Shape, type GameTree } from '../lib/pgn'
import { sanPt, safeChess, playUci, type Color } from '../lib/chessutil'
import { sfx, sfxForSan } from '../lib/sound'
import { PAUSE } from '../lib/movimento'

export default function StudyBoard({ pgn, editable, onChange, compact, afterPractice, start = 0, onAt }: { pgn: string; editable?: boolean; onChange?: (pgn: string) => void; compact?: boolean; afterPractice?: ReactNode; /** lance da linha principal em que abre */ start?: number; onAt?: (ply: number, fen: string) => void }) {
  const initial = useMemo<GameTree>(() => parsePgn(pgn), [pgn])
  const t = useTree(initial)
  const trainColor = (initial.headers.Treino as Color | undefined) ?? null
  const [orientation, setOrientation] = useState<Color>(trainColor ?? (initial.headers.Orientation === 'black' ? 'b' : 'w'))
  const [engineOn, setEngineOn] = useState(false)
  const [practice, setPractice] = useState(false)
  const [pMsg, setPMsg] = useState('')
  const [pScore, setPScore] = useState({ ok: 0, total: 0 })
  const live = useLiveEngine(t.node.fen, engineOn)

  useEffect(() => {
    if (initial.truncated) toast('Capítulo muito longo: mostrando só o começo.')
    t.load(initial)
    const n = start > 0 ? mainline(initial.root)[start] : undefined
    if (n) t.goTo(n.id)
  }, [initial]) // eslint-disable-line
  useEffect(() => {
    if (!onAt || practice) return
    const ply = mainline(t.tree.root).indexOf(t.node)
    // só depois que o aluno para num lance: passar rápido não conta
    const id = ply > 0 ? setTimeout(() => onAt(ply, t.node.fen), 500) : 0
    return () => clearTimeout(id)
  }, [t.node, practice]) // eslint-disable-line

  const changed = () => {
    t.refresh()
    onChange?.(toPgn(t.tree))
  }
  const onShapes = (s: Shape[]) => {
    t.node.shapes = s
    changed()
  }
  const onMove = (from: string, to: string, promotion?: string) => {
    if (practice) return practiceMove(from + to + (promotion ?? ''))
    t.play(from, to, promotion)
    if (editable) onChange?.(toPgn(t.tree))
  }

  /* modo prática: o aluno joga os lances do seu lado na linha principal */
  const myColor: Color = trainColor ?? orientation
  const practiceMove = (uci: string) => {
    const expected = t.node.children[0]
    if (!expected) return
    if (expected.uci === uci || (expected.uci?.slice(0, 4) === uci.slice(0, 4) && !uci[4])) {
      sfxForSan(expected.san ?? '')
      setPScore((s) => ({ ok: s.ok + 1, total: s.total + 1 }))
      t.goTo(expected.id)
      setPMsg(expected.comment ? `Certo. ${expected.comment}` : 'Certo, é esse')
      const reply = expected.children[0]
      if (reply) setTimeout(() => { t.goTo(reply.id); sfxForSan(reply.san ?? ''); if (!reply.children[0]) setPMsg('Fim da linha. Muito bem.') }, PAUSE)
      else setPMsg('Fim da linha. Muito bem.')
    } else {
      const ch = safeChess(t.node.fen)
      const m = playUci(ch, uci)
      sfx('fail')
      setPScore((s) => ({ ok: s.ok, total: s.total + 1 }))
      setPMsg(`${m ? sanPt(m.san) : 'Esse lance'} não é a linha do estudo. Tente de novo (dica: ${sanPt(expected.san ?? '').charAt(0)}…)`)
    }
  }
  const startPractice = () => {
    setPractice(true)
    setPScore({ ok: 0, total: 0 })
    t.first()
    setOrientation(myColor)
    setPMsg(`Jogue os lances das ${myColor === 'w' ? 'brancas' : 'pretas'}. O tabuleiro responde com a linha do estudo.`)
    const root = t.tree.root
    if (safeChess(root.fen).turn() !== myColor && root.children[0]) setTimeout(() => t.goTo(root.children[0].id), PAUSE)
  }

  const comment = t.node.comment || (t.node === t.tree.root ? t.tree.root.comment : '')
  const ml = mainline(t.tree.root)
  return (
    <div className={compact ? 'col' : 'study'}>
      <div className="board-col">
        <div className={'board-wrap' + (engineOn ? '' : ' nobar')}>
          {engineOn && <EvalBar fen={t.node.fen} line={live?.lines[0]} orientation={orientation} />}
          <Board
            fen={t.node.fen}
            orientation={orientation}
            onMove={onMove}
            movable={practice ? myColor : 'both'}
            lastMove={t.node.uci ? [t.node.uci.slice(0, 2), t.node.uci.slice(2, 4)] : null}
            shapes={practice ? [] : t.node.shapes}
            onShapesChange={editable ? onShapes : (s) => { t.node.shapes = s; t.refresh() }}
          />
        </div>
        <div className="ctrl">
          <button className="btn icon" onClick={t.first} title="Início" aria-label="Início"><Icon n="inicio" /></button>
          <button className="btn icon" onClick={t.prev} title="Anterior" aria-label="Anterior"><Icon n="ant" /></button>
          <button className="btn icon" onClick={t.next} title="Próximo" aria-label="Próximo"><Icon n="prox" /></button>
          <button className="btn icon" onClick={t.last} title="Fim" aria-label="Fim"><Icon n="fim" /></button>
          <button className="btn icon" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} title="Virar tabuleiro" aria-label="Virar tabuleiro"><Icon n="flip" /></button>
          {!compact && <button className={'btn icon' + (engineOn ? ' pri' : '')} onClick={() => setEngineOn((v) => !v)} title="Motor" aria-label="Motor"><Icon n="motor" /></button>}
        </div>
      </div>
      <div className="panel">
        {practice ? (
          <div className="card flat">
            <Coach compact text={pMsg} tone={pMsg.startsWith('Certo') || pMsg.startsWith('Fim') ? 'certo' : 'pensar'} />
            <div className="row mt">
              <span className="tag ok">{pScore.ok}/{pScore.total} certos</span>
              <button className="btn sm" onClick={() => setPractice(false)}>Sair da prática</button>
            </div>
            {pMsg.startsWith('Fim') && afterPractice}
          </div>
        ) : (
          <div className="card flat" style={{ minHeight: 90 }}>
            {comment ? <p style={{ margin: 0, fontWeight: 600 }}>{comment}</p> : <p className="muted small" style={{ margin: 0 }}>{t.node.san ? 'Sem comentário neste lance.' : 'Use os botões ou as setas do teclado para avançar'}</p>}
            {editable && (
              <textarea className="input mt" style={{ minHeight: 70, fontFamily: 'inherit' }} placeholder="Escreva o comentário deste lance…" value={t.node === t.tree.root ? t.tree.root.comment : t.node.comment} onChange={(e) => { t.node.comment = e.target.value; changed() }} />
            )}
          </div>
        )}
        <MoveTree root={t.tree.root} currentId={t.node.id} onSelect={t.goTo} showComments={!compact} />
        {!compact && engineOn && <EnginePanel fen={t.node.fen} res={live} />}
        {!compact && ml.length > 2 && !practice && <button className="btn pri" onClick={startPractice}><Icon n="alvo" />Praticar esta linha ({myColor === 'w' ? 'brancas' : 'pretas'})</button>}
        {editable && <div className="tiny muted">Dica: botão direito arrasta setas (Shift = vermelho, Alt = azul, Ctrl = amarelo) e clica para círculos. Jogue lances diferentes para criar variantes.</div>}
      </div>
    </div>
  )
}
