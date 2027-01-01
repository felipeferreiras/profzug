/** Apresentação para quem está conhecendo: a proposta, os cursos, uma posição para jogar e os planos. Sem dados do aluno. */
import { useState, type ReactNode } from 'react'
import Ofertas from '../components/Ofertas'
import { Logo } from '../components/Logo'
import Palco, { Desafio } from '../components/Palco'
import { BRAND } from '../config/brand'
import { STUDIES } from '../data/studies'
import { useAcesso } from '../lib/acesso'
import { lastChannel } from '../lib/channel'

export function PublicShell({ back, stage, entrada, children }: { back?: boolean; /** já está na tela de entrar */ entrada?: boolean; /** abertura de ponta a ponta, por baixo do cabeçalho */ stage?: ReactNode; children: ReactNode }) {
  const fora = useAcesso() === 'fora'
  return (
    <div className={'pub' + (stage ? ' pub-over' : '')}>
      <header className="pub-head">
        <a className="brand" href="#/conhecer"><Logo size={36} /><div><b>{BRAND.name}</b></div></a>
        <nav className="row" aria-label="Apresentação" style={{ gap: 4 }}>
          <a className="btn ghost" href="#/planos">Planos</a>
          {fora && <a className="btn ghost" href="#/entrar">Entrar</a>}
          {!(fora && entrada) && <a className="btn" href="#/hoje">{fora ? 'Criar conta' : back ? 'Meu treino' : 'Treinar'}</a>}
        </nav>
      </header>
      <main>{stage}<div className="pub-main">{children}</div></main>
      <footer className="pub-foot small"><a href="#/config">Créditos e licenças</a></footer>
    </div>
  )
}

const COURSES: { img: string; t: string; d: string; href: string }[] = [
  { img: 'taticas', t: 'Táticas', d: 'Reconhecer o golpe antes de calcular.', href: '#/taticas' },
  { img: 'finais', t: 'Finais', d: 'Só os finais que servem ao seu nível.', href: '#/finais' },
  { img: 'repertorio', t: 'Repertório', d: 'Suas aberturas na memória, com o porquê.', href: '#/aberturas' },
]
export default function Vitrine({ back: jaTreina }: { back?: boolean }) {
  // quem chegou como visitante continua visitante até sair desta página
  const [back] = useState(jaTreina)
  const ch = lastChannel()
  const study = ch?.featuredStudy ? STUDIES.find((x) => x.id === ch.featuredStudy) : undefined
  return (
    <PublicShell back={back} stage={<Palco />}>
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
              <span className="cena-txt"><h3>{c.t}</h3><b>{c.d}</b></span>
            </a>
          ))}
        </div>
      </section>
      <Desafio />
      <section aria-labelledby="planos">
        <h2 id="planos">Planos</h2>
        <Ofertas nivel="h3" resumo />
        <p className="mt"><a href="#/planos">Ver todos os detalhes dos planos</a></p>
      </section>
    </PublicShell>
  )
}
