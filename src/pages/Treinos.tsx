/** Tudo o que se treina, com os três cursos na frente. */
import Academies from '../components/Academies'
import { Icon, type IconName } from '../components/Icon'

const MORE: [string, IconName, string, string][] = [
  ['#/taticas/revisao', 'revisao', 'Revisão', 'Os puzzles e as posições das suas partidas que venceram hoje.'],
  ['#/estrategia', 'estrategia', 'Estratégia dos clássicos', 'Capablanca, Nimzowitsch e Lasker em lições de “encontre o plano”, com o motor conferindo.'],
  ['#/laboratorio', 'alvo', 'Laboratório', 'Visão, sacrifícios, trocas e posições misturadas, como numa partida real.'],
  ['#/treinador/erros', 'raiox', 'Suas dificuldades', 'Treinos feitos com os erros que se repetem nas suas partidas.'],
  ['#/treinador/repertorio', 'revisar', 'Preparação', 'O repertório das suas partidas, o próximo adversário, o diário e o teste de cálculo.'],
  ['#/taticas/corrida', 'ofensiva', 'Corrida', 'Três minutos, três vidas, puzzles cada vez mais difíceis.'],
]
export default function Treinos() {
  return (
    <div>
      <div className="page-head"><div><h1>Treinos</h1><p>Cada curso guarda onde você parou.</p></div></div>
      <Academies />
      <h2 style={{ marginTop: 34 }}>Outros treinos</h2>
      <div className="grid g3">
        {MORE.map(([href, ic, t, d]) => <a key={href} className="card click" href={href}><h3 className="trail-t"><Icon n={ic} size={18} />{t}</h3><p className="small muted" style={{ margin: 0 }}>{d}</p></a>)}
      </div>
    </div>
  )
}
