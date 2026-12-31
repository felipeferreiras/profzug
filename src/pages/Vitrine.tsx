/** Apresentação para quem está conhecendo: a proposta, os cursos, como funciona e os planos. Sem dados do aluno. */
import { useEffect, type ReactNode } from 'react'
import { Logo } from '../components/Logo'
import Palco from '../components/Palco'
import { BRAND } from '../config/brand'
import { ENFORCE, PLANS, PLAN_IDS } from '../config/plans'
import { STUDIES } from '../data/studies'
import { carregar, useConta } from '../lib/conta'
import { lastChannel } from '../lib/channel'

export function PublicShell({ back, stage, children }: { back?: boolean; /** abertura de ponta a ponta, por baixo do cabeçalho */ stage?: ReactNode; children: ReactNode }) {
  const { d } = useConta()
  useEffect(() => { if (!d) void carregar() }, []) // oxlint-disable-line react-hooks/exhaustive-deps
  const contas = d?.ativo && !d.user
  return (
    <div className={'pub' + (stage ? ' pub-over' : '')}>
      <header className="pub-head">
        <a className="brand" href="#/conhecer"><Logo size={36} /><div><b>{BRAND.name}</b></div></a>
        <nav className="row" aria-label="Apresentação" style={{ gap: 4 }}>
          <a className="btn ghost" href="#/planos">Planos</a>
          {contas && <a className="btn ghost" href="#/conta">Entrar</a>}
          <a className="btn" href="#/hoje">{back ? 'Voltar ao treino' : 'Entrar no treino'}</a>
        </nav>
      </header>
      <main>{stage}<div className="pub-main">{children}</div></main>
      <footer className="pub-foot small">Motor: Stockfish 18 (GPLv3) no seu navegador · Peças: cburnett (GPLv2+) · Puzzles: Lichess (CC0) · Peças em 3D: ASWF e Ed Mackey (CC BY 4.0) · <a href="#/config">Créditos e dados</a></footer>
    </div>
  )
}

const COURSES: { img: string; t: string; d: string; p: string; href: string }[] = [
  { img: 'taticas', t: 'Táticas', d: 'Reconhecer o golpe antes de calcular.', p: 'Mais de 2.400 posições por tema e nível. Em ciclos, você repete o mesmo conjunto cada vez mais rápido, e o que erra volta no dia certo.', href: '#/taticas' },
  { img: 'finais', t: 'Finais', d: 'Só os finais que servem ao seu nível.', p: 'Oito etapas, da base ao complexo, com o resultado conferido em tabelas exatas e jogo até o fim contra a melhor defesa.', href: '#/finais' },
  { img: 'repertorio', t: 'Repertório', d: 'Suas aberturas na memória, com o porquê.', p: 'Linhas treinadas lance a lance. As que falham voltam antes.', href: '#/aberturas' },
]
/** Como numa súmula: o lance do aluno e a resposta da plataforma. */
const HOW: [string, string][] = [
  ['Informa o usuário do Chess.com ou do Lichess, ou só diz o seu nível.', 'Lê as suas partidas públicas e aponta onde os pontos se perdem.'],
  ['Escolhe quanto tempo tem hoje, de 15 a 40 minutos.', 'Monta um plano curto com revisões, táticas e finais na dose certa.'],
  ['Joga os lances no tabuleiro, com dica se precisar.', 'Responde, explica e separa o que saiu sozinho do que pediu ajuda.'],
  ['Refaz os que precisaram de ajuda.', 'Traz cada um de volta no dia em que você começaria a esquecer.'],
]
const num = (v: number) => (v === Infinity ? 'Sem limite' : v.toLocaleString('pt-BR'))
const PLAN_ROWS: [string, (l: (typeof PLANS)['pro']['limits']) => string][] = [
  ['Partidas lidas no Raio-X', (l) => num(l.xray)],
  ['Partidas analisadas por mês', (l) => num(l.deep)],
  ['Puzzles novos por dia', (l) => num(l.puzzles)],
  ['Rodadas de finais por dia', (l) => num(l.finals)],
]

export default function Vitrine({ back }: { back?: boolean }) {
  const ch = lastChannel()
  const study = ch?.featuredStudy ? STUDIES.find((x) => x.id === ch.featuredStudy) : undefined
  return (
    <PublicShell back={back} stage={<Palco back={back} />}>
      {study && (
        <section className="faixa-estudo" aria-label="Estudo do vídeo">
          <div><h2>{study.title}</h2><p className="muted">Você chegou pelo {ch!.name}. Este é o estudo que acompanha o vídeo.</p></div>
          <a className="btn" href={`#/estudos/${study.id}`}>Abrir o estudo</a>
        </section>
      )}
      <section aria-labelledby="cursos">
        <h2 id="cursos">Três cursos, um tabuleiro</h2>
        <div className="vc">
          {COURSES.map((c) => (
            <a key={c.t} className="cena surge" href={c.href}>
              <img src={`arte/${c.img}.webp`} alt="" loading="lazy" width={1200} height={800} />
              <span className="cena-txt"><h3>{c.t}</h3><b>{c.d}</b><span>{c.p}</span></span>
            </a>
          ))}
        </div>
      </section>
      <section aria-labelledby="como" className="como">
        <h2 id="como">Uma partida em quatro lances</h2>
        <table className="sumula">
          <thead><tr><th scope="col"><span className="sr-only">Lance</span></th><th scope="col">Você</th><th scope="col">{BRAND.short}</th></tr></thead>
          <tbody>{HOW.map(([a, b], i) => <tr key={a} className="surge"><th scope="row">{i + 1}.</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
        </table>
      </section>
      <section aria-labelledby="planos">
        <h2 id="planos">Planos</h2>
        {!ENFORCE && <p className="sec-intro">A plataforma está em teste: tudo está liberado, de graça, e ainda não há assinatura. Estes são os planos previstos, e os números podem mudar.</p>}
        <table className="planos-t">
          <thead><tr><td />{PLAN_IDS.map((id) => <th key={id} scope="col"><b>{PLANS[id].name}</b><span>{PLANS[id].who}</span></th>)}</tr></thead>
          <tbody>{PLAN_ROWS.map(([t, f]) => <tr key={t}><th scope="row">{t}</th>{PLAN_IDS.map((id) => <td key={id}>{f(PLANS[id].limits)}</td>)}</tr>)}</tbody>
        </table>
        <p className="mt"><a href="#/planos">Comparar os planos em detalhe</a></p>
      </section>
    </PublicShell>
  )
}
