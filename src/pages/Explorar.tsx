/** O que não é obrigatório na trilha: cursos para abrir direto e treinos avulsos. */
import Academies from '../components/Academies'
import { Icon, type IconName } from '../components/Icon'

type Linha = [string, IconName, string, string]
const GRUPOS: [string, Linha[]][] = [
  ['Treinos curtos', [
    ['#/taticas/trilha', 'taticas', 'Puzzles por tema', 'Mais de 2.400, por tema, nível e abertura.'],
    ['#/taticas/corrida', 'ofensiva', 'Corrida', 'Três minutos, três vidas.'],
    ['#/laboratorio/desafio', 'ofensiva', 'Desafio da semana', 'Dez posições iguais para todos.'],
    ['#/laboratorio', 'alvo', 'Laboratório', 'Visão, sacrifícios, trocas e cálculo.'],
  ]],
  ['Para estudar', [
    ['#/estudos', 'livro', 'Estudos', 'Os estudos dos vídeos, e os que você criar.'],
    ['#/estrategia', 'estrategia', 'Estratégia dos clássicos', 'Capablanca, Nimzowitsch e Lasker.'],
    ['#/laboratorio/mestres', 'estudos', 'Jogue como os mestres', 'Compare as suas escolhas com as deles.'],
    ['#/laboratorio/competencias', 'check', 'Competências', 'Uma prova que mede seis assuntos.'],
  ]],
]
export default function Explorar() {
  return (
    <div>
      <div className="page-head"><div><h1>Explorar</h1><p>Tudo o que dá para treinar fora da trilha.</p></div></div>
      {GRUPOS.map(([g, l]) => <section key={g}><h2 className="sec">{g}</h2><div className="linhas duas">{l.map(([h, ic, t, d]) => <a key={h} href={h}><Icon n={ic} size={20} /><span><b>{t}</b><span>{d}</span></span><Icon n="prox" size={18} /></a>)}</div></section>)}
      <h2 className="sec">Cursos completos</h2>
      <Academies />
    </div>
  )
}
