import { useEffect, useMemo, useRef, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { loadBank, pick } from '../../lib/bank'
import { isSacrifice } from '../../lib/review'
import { safeChess, playUci, formatLine, uciLineToSan, turnOf, sanPt } from '../../lib/chessutil'
import { sfx } from '../../lib/sound'
import { shuffle, fresh, loadPositions, logLab, type Position } from './util'

interface Q { fen: string; uci: string; yes: boolean; why: string }
const ROUND = 8
/** Quantas respostas "sim" na rodada: varia, para não dar para deduzir. */
const yesCount = () => 3 + Math.floor(Math.random() * 3)
const moveSan = (fen: string, uci: string) => sanPt(uciLineToSan(fen, [uci])[0] ?? uci)

async function sacs(): Promise<Q[]> {
  const [bank, pos] = await Promise.all([loadBank(), loadPositions()])
  const n = yesCount()
  const good = pick(bank.filter((p) => p.themes.includes('sacrificio') && p.moves.length > 1 && isSacrifice(p.fen, p.moves[0])), n)
  return shuffle([
    ...good.map((p) => ({ fen: p.fen, uci: p.moves[0], yes: true, why: `Funciona: ${formatLine(p.fen, uciLineToSan(p.fen, p.moves))}.` })),
    ...fresh(pos.filter((p) => p.k === 'falso'), ROUND - n).map((p) => ({ fen: p.fen, uci: p.uci!, yes: false, why: `Não funciona: custa ${p.loss} pontos de chance de vitória. A resposta: ${after(p)}. Melhor era ${moveSan(p.fen, p.best!)}.` })),
  ])
}
async function trades(): Promise<Q[]> {
  const pos = (await loadPositions()).filter((p) => p.k === 'troca')
  const n = yesCount()
  const yes = pos.filter((p) => !p.keep), no = pos.filter((p) => p.keep)
  return shuffle([
    ...fresh(yes, n).map((p) => ({ fen: p.fen, uci: p.uci!, yes: true, why: `Trocar era o melhor lance, por ${p.loss} pontos. Sem a troca, a melhor opção seria ${moveSan(p.fen, p.best!)}.` })),
    ...fresh(no, ROUND - n).map((p) => ({ fen: p.fen, uci: p.uci!, yes: false, why: `A troca custa ${p.loss} pontos de chance de vitória. Depois dela: ${after(p)}. Melhor era ${moveSan(p.fen, p.best!)}.` })),
  ])
}
function after(p: Position): string {
  const ch = safeChess(p.fen)
  playUci(ch, p.uci!)
  return formatLine(ch.fen(), uciLineToSan(ch.fen(), p.line ?? [], 5))
}

export const Sacrifices = () => <Judge id="sacrificios" load={sacs} yes="Funciona" no="Não funciona" ask={(m) => `O sacrifício ${m} funciona? Calcule a melhor resposta do adversário antes de decidir.`} />
export const Trades = () => <Judge id="trocas" load={trades} yes="Trocar" no="Manter" ask={(m) => `A troca ${m} é boa agora? Pense em quem ganha atividade e que final sobra.`} />

function Judge({ id, load, yes, no, ask }: { id: string; load: () => Promise<Q[]>; yes: string; no: string; ask: (m: string) => string }) {
  const [list, setList] = useState<Q[] | null>(null)
  const [err, setErr] = useState(false)
  const [i, setI] = useState(0)
  const [ans, setAns] = useState<boolean | null>(null)
  const res = useRef({ ok: 0, trusted: 0 })
  const start = () => {
    res.current = { ok: 0, trusted: 0 }
    setI(0)
    setAns(null)
    load().then(setList, () => setErr(true))
  }
  useEffect(start, []) // eslint-disable-line
  const q = list?.[i]
  const san = useMemo(() => (q ? moveSan(q.fen, q.uci) : ''), [q])
  if (err) return <div className="notice err">Não consegui carregar as posições. Recarregue a página.</div>
  if (!list) return <p className="muted">Carregando posições…</p>
  if (!q) {
    const { ok, trusted } = res.current
    const wrong = list.length - ok
    return (
      <div className="col" style={{ maxWidth: 680 }}>
        <Coach tone={ok >= list.length - 1 ? 'certo' : 'neutro'} text={`${ok} de ${list.length}. ${wrong < 2 ? '' : trusted > wrong / 2 ? `Na maioria dos erros você disse “${yes.toLowerCase()}” e não era: procure a melhor defesa do adversário.` : `Na maioria dos erros você desconfiou de um lance que funcionava: calcule uma jogada a mais antes de descartar.`}`} />
        <NextSteps steps={[{ onClick: start, label: 'Outra rodada', icon: 'retry' }, { href: '#/laboratorio', label: 'Outros exercícios' }]} />
      </div>
    )
  }
  const right = ans === q.yes
  const answer = (v: boolean) => {
    setAns(v)
    const good = v === q.yes
    if (good) res.current.ok++
    else if (v) res.current.trusted++
    sfx(good ? 'ok' : 'fail')
    logLab(id, good)
  }
  const msg: [string, Tone] = ans === null ? [ask(san), 'pensar'] : [`${right ? 'Certo.' : 'Não.'} ${q.why}`, right ? 'certo' : 'atencao']
  return (
    <div className="col">
      <div className="small muted">Posição {i + 1} de {list.length} · {turnOf(q.fen) === 'w' ? 'brancas' : 'pretas'} jogam</div>
      <div className="study">
        <div className="board-col"><Board fen={q.fen} orientation={turnOf(q.fen)} movable="none" autoShapes={[{ orig: q.uci.slice(0, 2), dest: q.uci.slice(2, 4), brush: ans === null ? 'P' : q.yes ? 'G' : 'R' }]} /></div>
        <div className="panel">
          <Coach text={msg[0]} tone={msg[1]} />
          <div className="row">
            {ans === null ? <><button className="btn" onClick={() => answer(true)}>{yes}</button><button className="btn" onClick={() => answer(false)}>{no}</button></>
              : <><button className="btn gold" onClick={() => { setAns(null); setI(i + 1) }}>Próxima →</button><a className="btn ghost" href={`#/analise/fen/${encodeURIComponent(q.fen)}`}>Analisar posição</a></>}
          </div>
        </div>
      </div>
    </div>
  )
}
