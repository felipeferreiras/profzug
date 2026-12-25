/** Apresentação para quem está conhecendo: a proposta, os cursos, como funciona e os planos. Sem dados do aluno. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Board from '../components/Board'
import Gravura, { type Art } from '../components/Gravura'
import { Logo } from '../components/Logo'
import { BRAND } from '../config/brand'
import { ENFORCE, PLANS, PLAN_IDS } from '../config/plans'
import { STUDIES } from '../data/studies'
import { lastChannel } from '../lib/channel'
import { formatLine, playUci, safeChess, sanPt, uciLineToSan } from '../lib/chessutil'
import { PAUSE } from '../lib/movimento'
import { sfxForSan } from '../lib/sound'

export function PublicShell({ back, children }: { back?: boolean; children: ReactNode }) {
  return (
    <div className="pub">
      <header className="pub-head">
        <a className="brand" href="#/conhecer"><Logo size={36} /><div><b>{BRAND.name}</b></div></a>
        <nav className="row" aria-label="Apresentação" style={{ gap: 4 }}>
          <a className="btn ghost" href="#/planos">Planos</a>
          <a className="btn" href="#/hoje">{back ? 'Voltar ao treino' : 'Entrar no treino'}</a>
        </nav>
      </header>
      <main className="pub-main">{children}</main>
      <footer className="pub-foot small">Motor: Stockfish 18 (GPLv3) no seu navegador · Peças: cburnett (GPLv2+) · Puzzles: Lichess (CC0) · <a href="#/config">Créditos e dados</a></footer>
    </div>
  )
}

/** Sacrifício e mate: dá para sentir o treino sem sair da página. */
const TRY = { fen: 'r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1', line: ['f6a6', 'f7f6', 'e5f6', 'g8g7', 'a6a8'] }
function TryIt() {
  const [fen, setFen] = useState(TRY.fen)
  const [last, setLast] = useState<[string, string] | null>(null)
  const [i, setI] = useState(0)
  const [msg, setMsg] = useState('Brancas jogam e dão mate em três. Tente.')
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
    if (m.from + m.to !== TRY.line[i]) {
      setMsg(`${sanPt(m.san)} ainda não. Procure o xeque descoberto.`)
      t.current = window.setTimeout(() => put(before, null), PAUSE)
      return
    }
    if (i + 1 >= TRY.line.length) { setI(TRY.line.length); return setMsg('Mate. É assim que se treina aqui: você joga, o adversário responde, e a ideia fica.') }
    setMsg('Certo. O adversário responde…')
    t.current = window.setTimeout(() => {
      const r = playUci(ch, TRY.line[i + 1])!
      sfxForSan(r.san)
      put(ch.fen(), [r.from, r.to])
      setI(i + 2)
      setMsg(`Ele jogou ${sanPt(r.san)}. Continue.`)
    }, PAUSE)
  }
  const over = i >= TRY.line.length
  const show = () => setMsg(`A linha: ${formatLine(fen, uciLineToSan(fen, TRY.line.slice(i)))}.`)
  return (
    <div className="try">
      <Board fen={fen} orientation="w" movable={over ? 'none' : 'w'} onMove={over ? undefined : onMove} lastMove={last} coords={false} />
      <div className="try-msg"><span aria-live="polite">{msg}</span>{over ? <button className="btn sm" onClick={() => { put(TRY.fen, null); setI(0); setMsg('Brancas jogam e dão mate em três. Tente.') }}>De novo</button> : <button className="btn sm ghost" onClick={show}>Ver a linha</button>}</div>
    </div>
  )
}

const COURSES: { art: Art; t: string; d: string; p: string[]; href: string }[] = [
  { art: 'cavalo', t: 'Táticas', d: 'Reconhecer o golpe antes de calcular.', p: ['Mais de 2.400 posições, por tema e nível', 'Ciclos: o mesmo conjunto, cada vez mais rápido', 'O que você erra volta no dia certo'], href: '#/taticas' },
  { art: 'torre', t: 'Finais', d: 'Só os finais que servem ao seu nível.', p: ['Oito etapas, da base ao complexo', 'Resultado conferido em tabelas exatas', 'Jogo até o fim contra a melhor defesa'], href: '#/finais' },
  { art: 'livro', t: 'Repertório', d: 'Suas aberturas na memória, com o porquê.', p: ['Linhas treinadas lance a lance', 'Comentários dos estudos que acompanham os vídeos', 'As linhas que falham voltam antes'], href: '#/aberturas' },
]
const HOW: [string, string][] = [
  ['Mostre como você joga', 'Informe o usuário do Chess.com ou do Lichess. O Raio-X lê as partidas públicas e aponta onde os pontos se perdem. Sem partidas, basta dizer o seu nível.'],
  ['Treine o que falta', 'Todo dia há um plano curto, de 15 a 40 minutos, com revisões, táticas e finais na dose certa para você.'],
  ['Veja o que aprendeu', 'O que você acertou de primeira, o que precisou de dica e o que só saiu com a solução ficam separados. No fim da sessão, você refaz os que precisaram de ajuda.'],
]
const num = (v: number) => (v === Infinity ? 'sem limite' : v.toLocaleString('pt-BR'))

export default function Vitrine({ back }: { back?: boolean }) {
  const ch = lastChannel()
  const study = ch?.featuredStudy ? STUDIES.find((x) => x.id === ch.featuredStudy) : undefined
  return (
    <PublicShell back={back}>
      <section className="hero">
        <div>
          <h1>Descubra onde você perde pontos. Treine exatamente isso.</h1>
          <p>Análise das suas partidas, táticas, finais e aberturas num só lugar, com um plano curto para cada dia.</p>
          <div className="row"><a className="btn pri" href="#/hoje">{back ? 'Voltar ao treino' : 'Começar a treinar'}</a><a className="btn" href="#/planos">Ver os planos</a></div>
          <p className="small hero-note">Sem cadastro. Seu progresso fica guardado neste navegador.</p>
        </div>
        <TryIt />
      </section>
      {study && (
        <section className="card row" aria-label="Estudo do vídeo" style={{ justifyContent: 'space-between' }}>
          <div><h2 style={{ margin: 0 }}>{study.title}</h2><p className="small muted" style={{ margin: 0 }}>Você chegou pelo {ch!.name}. Este é o estudo que acompanha o vídeo.</p></div>
          <a className="btn" href={`#/estudos/${study.id}`}>Abrir o estudo</a>
        </section>
      )}
      <section aria-labelledby="cursos">
        <h2 id="cursos">Três cursos, um tabuleiro</h2>
        <div className="courses">
          {COURSES.map((c) => (
            <a key={c.t} className="course" href={c.href}>
              <Gravura n={c.art} h={190} />
              <h3>{c.t}</h3>
              <p>{c.d}</p>
              <ul>{c.p.map((x) => <li key={x}>{x}</li>)}</ul>
            </a>
          ))}
        </div>
      </section>
      <section aria-labelledby="como">
        <h2 id="como">Como funciona</h2>
        <ol className="how">{HOW.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
      </section>
      <section aria-labelledby="planos">
        <h2 id="planos">Planos</h2>
        {!ENFORCE && <p className="muted">A plataforma está em teste: tudo está liberado, de graça, e ainda não há assinatura. Estes são os planos previstos, e os números podem mudar.</p>}
        <div className="grid g3">
          {PLAN_IDS.map((id) => { const { name, who, limits: l } = PLANS[id]; return (
            <div key={id} className="card col">
              <div><h3 className="plan-name">{name}</h3><p className="small muted" style={{ margin: 0 }}>{who}</p></div>
              <ul className="plain small"><li>Raio-X das últimas {num(l.xray)} partidas</li><li>{num(l.deep)} partidas analisadas por mês</li><li>Puzzles novos: {num(l.puzzles)}{l.puzzles !== Infinity && ' por dia'}</li><li>Rodadas de finais: {num(l.finals)}{l.finals !== Infinity && ' por dia'}</li></ul>
            </div>) })}
        </div>
        <p className="mt"><a href="#/planos">Comparar os planos em detalhe</a></p>
      </section>
    </PublicShell>
  )
}
