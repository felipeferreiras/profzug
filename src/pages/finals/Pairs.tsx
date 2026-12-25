/** "O que mudou?": duas posições quase iguais, um detalhe diferente e outro resultado. Entender, não decorar. */
import { useEffect, useState } from 'react'
import Board from '../../components/Board'
import Coach, { type Tone } from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { loadPairs, loadSame, themeOf, type Pair } from '../../lib/finais'
import { formatLine, safeChess, turnOf, uciLineToSan } from '../../lib/chessutil'
import { gainXp } from '../../lib/store'
import { sfx } from '../../lib/sound'

const overText = (f: string) => (safeChess(f).isCheckmate() ? 'É mate: o rei está em xeque e não tem saída.' : safeChess(f).isStalemate() ? 'É afogamento: sem xeque e sem lance legal.' : '')

type R = 'b' | 'e' | 'p'
const SAY: Record<R, string> = { b: 'Brancas ganham', e: 'Empate', p: 'Pretas ganham' }
const NAME: Record<string, string> = { K: 'rei branco', k: 'rei preto', P: 'peão branco', p: 'peão preto', R: 'torre branca', r: 'torre preta', B: 'bispo branco', b: 'bispo preto', N: 'cavalo branco', n: 'cavalo preto', Q: 'dama branca', q: 'dama preta' }
const FEM = 'RrQq'
export const diffText = (p: Pair) => (p.w === 'vez' ? 'Só mudou a vez de jogar.' : `Só mudou ${FEM.includes(p.w[0]) ? 'a' : 'o'} ${NAME[p.w[0]]}: ${p.w.slice(1, 3)} na primeira, ${p.w.slice(3, 5)} na segunda.`)
const N = 5

export default function Pairs({ id }: { id: string }) {
  const t = themeOf(id)!
  const [list, setList] = useState<Pair[] | null>(null)
  const [err, setErr] = useState(false)
  const [i, setI] = useState(0)
  const [ok, setOk] = useState(0)
  const load = () => Promise.all([loadPairs(), loadSame()]).then(([x, same]) => {
    setI(0)
    setOk(0)
    const mix = (l: Pair[]) => l.map((p) => [Math.random(), p] as const).sort((a, b) => a[0] - b[0]).map((q) => q[1])
    // um ou dois pares com o mesmo resultado: senão "são diferentes" viraria dica
    const eq = mix(same[id] ?? []).slice(0, Math.random() < 0.5 ? 1 : 2)
    setList(mix([...eq, ...mix(x[id] ?? []).slice(0, N - eq.length)]))
  }, () => setErr(true))
  useEffect(() => void load(), []) // eslint-disable-line
  if (err) return <div className="notice err">As posições não carregaram. Confira a conexão e recarregue a página.</div>
  if (!list) return <p className="muted">Carregando posições…</p>
  if (!list.length) return <Coach text="Este tema não tem pares de posições." />
  if (i >= list.length) return (
    <div className="col">
      <Coach text={`${ok} de ${list.length} pares. ${ok === list.length ? 'Você viu o detalhe em todos.' : 'Releia as regras do tema e tente dizer, em voz alta, por que o detalhe muda tudo.'}`} tone={ok === list.length ? 'certo' : 'atencao'} />
      <NextSteps steps={[{ href: `#/finais/tema/${id}/jogar`, label: 'Jogar até o fim' }, { onClick: () => void load(), label: 'Outros pares', icon: 'retry' }, { href: `#/finais/tema/${id}`, label: 'Voltar ao tema' }]} />
    </div>
  )
  return <One key={i} p={list[i]} n={i + 1} of={list.length} rules={t.rules} onNext={(good) => { if (good) setOk(ok + 1); setI(i + 1) }} />
}

function One({ p, n, of, rules, onNext }: { p: Pair; n: number; of: number; rules: string[]; onNext: (good: boolean) => void }) {
  const [a, setA] = useState<R | null>(null)
  const [b, setB] = useState<R | null>(null)
  const [shown, setShown] = useState(false)
  const good = a === p.a.r && b === p.b.r
  const check = () => {
    setShown(true)
    sfx(good ? 'win' : 'fail')
    if (good) gainXp(6, 'endgame')
  }
  const col = (x: Pair['a'], v: R | null, set: (r: R) => void, name: string) => (
    <div className="col" style={{ gap: 10 }}>
      <Board fen={x.f} orientation="w" movable="none" autoShapes={shown && x.l[0] ? [{ orig: x.l[0].slice(0, 2), dest: x.l[0].slice(2, 4), brush: 'G' }] : []} />
      <p className="small" style={{ margin: 0 }}><b>{name}.</b> {turnOf(x.f) === 'w' ? 'Brancas' : 'Pretas'} jogam.</p>
      <div className="row" role="group" aria-label={`Resultado da ${name.toLowerCase()}`}>
        {(['b', 'e', 'p'] as const).map((r) => <button key={r} className={'btn sm' + (v === r ? ' gold' : '')} aria-pressed={v === r} disabled={shown} onClick={() => set(r)}>{SAY[r]}</button>)}
      </div>
      {shown && <p className="small" style={{ margin: 0 }}>{v === x.r ? 'Certo' : `Era: ${SAY[x.r].toLowerCase()}`}. {x.l.length > 0 ? <>Uma continuação: {formatLine(x.f, uciLineToSan(x.f, x.l))}.</> : overText(x.f)}</p>}
    </div>
  )
  const tone: Tone = shown ? (good ? 'certo' : 'atencao') : 'pensar'
  return (
    <div className="col">
      <span className="small muted">Par {n} de {of}</span>
      <Coach tone={tone} text={shown ? `${diffText(p)} ${p.a.r === p.b.r ? 'E o resultado é o mesmo: nem todo detalhe importa.' : 'Antes de seguir, diga para si mesmo por que isso muda o resultado.'}` : 'Só um detalhe muda de uma posição para a outra. Ache esse detalhe e diga o resultado de cada uma. Às vezes ele não muda nada.'} />
      <div className="grid g2">{col(p.a, a, setA, 'Primeira')}{col(p.b, b, setB, 'Segunda')}</div>
      {shown && !good && <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{rules.map((r) => <li key={r}>{r}</li>)}</ul>}
      <div className="row">{shown ? <button className="btn pri" onClick={() => onNext(good)}>{n === of ? 'Ver resultado' : 'Próximo par'}</button> : <button className="btn pri" disabled={!a || !b} onClick={check}>Conferir</button>}</div>
    </div>
  )
}
