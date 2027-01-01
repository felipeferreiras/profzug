/** Apresentação para quem está conhecendo: a proposta, os cursos, como funciona e os planos. Sem dados do aluno. */
import { useEffect, type ReactNode } from 'react'
import Ofertas from '../components/Ofertas'
import { Logo } from '../components/Logo'
import Palco from '../components/Palco'
import { BRAND } from '../config/brand'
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
          <a className="btn" href="#/hoje">{back ? 'Voltar ao treino' : 'Treinar'}</a>
        </nav>
      </header>
      <main>{stage}<div className="pub-main">{children}</div></main>
      <footer className="pub-foot small"><a href="#/config">Créditos e licenças</a></footer>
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
        <Ofertas nivel="h3" resumo />
        <p className="mt"><a href="#/planos">Ver todos os detalhes dos planos</a></p>
      </section>
    </PublicShell>
  )
}
