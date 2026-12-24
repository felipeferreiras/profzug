/** Cobertura: o que o adversário costuma jogar e ainda não tem resposta no repertório do aluno. */
import { useEffect, useMemo, useState } from 'react'
import Board from '../../components/Board'
import Coach from '../../components/Coach'
import { coverage, deviations, loadBook, practice, type Book, type BookSite, type Gap } from '../../lib/coverage'
import { plannedMoves, lineStudy } from '../../lib/lines'
import { br, lineText, type RepNode } from '../../lib/coach'
import { engine, winPct, type Line } from '../../lib/engine'
import { sanPt, uciLineToSan, formatLine, turnOf, type Color } from '../../lib/chessutil'
import { useStore, setState } from '../../lib/store'
import type { Report } from '../../lib/profile'

const pct = (x: number) => br(Math.round(x * 1000) / 10) + '%'
export default function CoverageCard({ nodes, report, color, onShow }: { nodes: Map<string, RepNode>; report: Report; color: Color; onShow: (path: string[]) => void }) {
  const studies = useStore((s) => s.studies)
  const trained = useStore((s) => s.repertoire)
  const planned = useMemo(() => plannedMoves({ studies, repertoire: trained }, color), [studies, trained, color])
  const [book, setBook] = useState<Book | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => void loadBook().then(setBook, () => setErr(true)), [])
  const games = report.games
  const [site, setSite] = useState<BookSite>(() => (games.filter((g) => g.site === 'chesscom').length > games.length / 2 ? 'chesscom' : 'lichess'))
  const [pickedMoves, setMoves] = useState<number | null>(null)
  const last = [...games].sort((a, b) => b.date - a.date).find((g) => g.site === site)
  const [picked, setBand] = useState<number | null>(null)
  const auto = book ? Math.max(0, book.bands.findLastIndex((b) => (last?.oppRating ?? last?.myRating ?? 1500) >= b)) : 0
  const band = picked ?? auto
  const [cov, moves] = useMemo(() => {
    if (!book) return [null, 5] as const
    const at = (n: number) => coverage({ nodes, planned, book, site, band, color, moves: n })
    if (pickedMoves) return [at(pickedMoves), pickedMoves] as const
    // sem escolha do aluno: o lance mais distante que os dados ainda sustentam
    for (const n of [6, 5, 4]) {
      const c = at(n)
      if (c.unknown <= 0.3) return [c, n] as const
    }
    return [at(3), 3] as const
  }, [book, nodes, planned, site, band, color, pickedMoves])
  const dev = useMemo(() => deviations(games, planned, color), [games, planned, color])
  const [open, setOpen] = useState<Gap | null>(null)
  if (err) return <div className="notice err">Não consegui carregar as frequências de abertura. Recarregue a página.</div>
  if (!book || !cov) return <p className="muted">Carregando frequências…</p>
  const known = cov.covered + cov.gap
  const name = (b: number) => `${b} a ${b + 299}`
  return (
    <div className="card">
      <h3>Seu repertório cobre o que jogam contra você?</h3>
      <div className="row mb" style={{ gap: 14 }}>
        <label className="small">Site <select className="input" value={site} onChange={(e) => { setSite(e.target.value as BookSite); setBand(null) }}><option value="lichess">Lichess</option><option value="chesscom">Chess.com</option></select></label>
        <label className="small">Rating do adversário <select className="input" value={band} onChange={(e) => setBand(+e.target.value)}>{book.bands.map((b, i) => <option key={b} value={i}>{name(b)}</option>)}</select></label>
        <label className="small">Até o lance <select className="input" value={moves} onChange={(e) => setMoves(+e.target.value)}>{[3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      </div>
      <p style={{ margin: 0 }}>{cov.unknown > 0.4 ? <>Até o lance {moves}, faltam dados para {pct(cov.unknown)} das partidas dessa faixa, então não dou uma nota. {moves > 3 ? 'Escolha um lance menor' : site === 'lichess' ? 'Veja também com a base do Chess.com, que é maior' : 'Escolha outra faixa'}; as lacunas abaixo continuam valendo.</> : known > 0.05 ? <><b>{pct(cov.covered / known)}</b> das partidas de {color === 'w' ? 'brancas' : 'pretas'} chegam ao lance {moves} com você sabendo o que jogar, entre as que dá para medir.</> : 'Ainda não dá para medir: faltam partidas suas ou dados dessa faixa.'}</p>
      <p className="small muted">Conta como resposta sua uma linha que você marcou para treinar ou um lance jogado em 2 partidas ou mais. Fora da conta: {pct(cov.rare)} de lances raros{cov.unknown <= 0.4 && <> e {pct(cov.unknown)} de posições com poucos dados</>}. Base: {book.games[site][band].toLocaleString('pt-BR')} partidas públicas de blitz e rápida dessa faixa, {book.when}; em posições com poucas partidas entram também as faixas vizinhas.</p>
      {cov.gaps.length > 0 && (
        <>
          <h4>Sem resposta sua</h4>
          <div className="col" style={{ gap: 8 }}>
            {cov.gaps.slice(0, 5).map((g) => (
              <button key={g.fen} className={'card flat click brk' + (open === g ? ' hl' : '')} aria-expanded={open === g} onClick={() => { setOpen(open === g ? null : g); onShow(g.path) }}>
                <b>{lineText(g.path) || 'Primeiro lance'}</b>
                <span className="small muted">Aparece em {pct(g.p)} das partidas. {g.seen ? `Você passou por aqui ${g.seen === 1 ? 'uma vez' : `${g.seen} vezes, com lances diferentes`}.` : 'Nunca apareceu nas suas partidas.'}</span>
              </button>
            ))}
          </div>
          {open && <Answer key={open.fen} g={open} book={book} site={site} color={color} onDone={() => setOpen(null)} />}
        </>
      )}
      {cov.fragile.length > 0 && (
        <>
          <h4>Resposta frágil</h4>
          <p className="small muted">Você tem uma resposta, mas ela custa caro em média. Ordem: frequência vezes custo.</p>
          <div className="col" style={{ gap: 8 }}>{cov.fragile.slice(0, 3).map((g) => <button key={g.fen} className="card flat click brk" onClick={() => onShow([...g.path, g.san!])}><b>{lineText([...g.path, g.san!])}</b><span className="small muted">{pct(g.p)} das partidas; custa em média {br(Math.round(g.loss! * 10) / 10)} pontos nas suas {g.seen} partidas, com {g.score}% de aproveitamento.{g.score! >= 50 && ' Se for uma aposta que você faz de propósito, pode manter.'}</span></button>)}</div>
        </>
      )}
      {dev.length > 0 && (
        <>
          <h4>Quando você saiu do que planejou</h4>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{dev.slice(0, 5).map((d) => <li key={d.url + d.ply}>{d.line}, lance {Math.ceil(d.ply / 2)}: jogou {sanPt(d.played)}, o plano era {sanPt(d.plan)}. <a href={'#/analise/fen/' + encodeURIComponent(d.fen)}>Ver posição</a></li>)}</ul>
        </>
      )}
    </div>
  )
}

/** Sugestões do motor ao lado do que se joga na prática; o aluno escolhe e a linha vai para o Repertório. */
function Answer({ g, book, site, color, onDone }: { g: Gap; book: Book; site: BookSite; color: Color; onDone: () => void }) {
  const [lines, setLines] = useState<Line[] | null>(null)
  const [err, setErr] = useState(false)
  const [saved, setSaved] = useState('')
  useEffect(() => {
    let live = true
    engine.analyse(g.fen, { depth: 14, multipv: 3 }).then((r) => live && setLines(r.lines.filter(Boolean)), () => live && setErr(true))
    return () => {
      live = false
    }
  }, [g])
  const prac = practice(book, site, g.fen)
  const total = prac.reduce((x, p) => x + p.n, 0)
  if (err) return <div className="notice err mt">O motor não abriu neste navegador.</div>
  if (saved) return <div className="mt"><Coach tone="certo" text={<>Linha criada. <a href={'#/aberturas/' + saved}>Treinar agora</a></>} /><button className="btn sm mt" onClick={onDone}>Fechar</button></div>
  if (!lines) return <p className="muted mt" role="status">Procurando boas respostas…</p>
  const pov = (l: Line) => Math.round(turnOf(g.fen) === 'w' ? winPct(l) : 100 - winPct(l))
  const add = (sans: string[]) => {
    const st = lineStudy([...g.path, ...sans], color, `${lineText([...g.path, sans[0]])}`)
    setState((s) => (s.studies = [...s.studies, st]))
    setSaved(st.id)
  }
  return (
    <div className="spots mt">
      <div className="spots-board"><Board fen={g.fen} orientation={color} movable="none" autoShapes={lines.slice(0, 1).map((l) => ({ orig: l.pv[0].slice(0, 2), dest: l.pv[0].slice(2, 4), brush: 'G' as const }))} /></div>
      <div className="col spots-side">
        <p className="small" style={{ margin: 0 }}>Escolha a que combina com o seu jogo. Diferença de até 3 ou 4 pontos quase não pesa.</p>
        {lines.map((l) => {
          const sans = uciLineToSan(g.fen, l.pv, 5)
          const p = prac.find((x) => x.san === sans[0])
          return (
            <div key={l.pv[0]} className="card flat col" style={{ gap: 6 }}>
              <b>{sanPt(sans[0])}</b>
              <span className="small">Motor: {pov(l)}% de chance de vitória. {p && total >= 25 ? `Na prática: ${Math.round((p.n / total) * 100)}% escolhem${p.n >= 100 ? `, com ${p.score}% de aproveitamento` : ''} (${p.n} partidas).` : 'Pouco jogado na base.'}</span>
              <span className="small muted">{formatLine(g.fen, sans)}</span>
              <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => add(sans)}>Pôr no meu repertório</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
