/** Laboratório: exercícios que treinam o olhar, não só a solução. */
import { Icon, type IconName } from '../components/Icon'
import { useStore } from '../lib/store'
import Vision from './lab/Vision'
import Real from './lab/Real'
import { Sacrifices, Trades } from './lab/Judge'
import Intuition from './lab/Intuition'
import Prophylaxis from './lab/Prophylaxis'
import Masters from './lab/Masters'
import Estruturas from './lab/Estruturas'
import Skills from './lab/Skills'
import Challenge from './lab/Challenge'

const LABS: { id: string; t: string; d: string; ic: IconName; keys: string[]; href?: string }[] = [
  { id: 'competencias', t: 'Competências', d: 'Uma prova de entrada mede seis assuntos em separado. Depois, você sobe de nível em cada um.', ic: 'check', keys: [] },
  { id: 'desafio', t: 'Desafio da semana', d: 'Dez posições iguais para todos. Faça e chame um amigo para tentar as mesmas.', ic: 'ofensiva', keys: [] },
  { id: 'real', t: 'Partida real', d: 'Posições misturadas, sem dizer o tema. Primeiro você diz o que a posição pede; depois joga.', ic: 'taticas', keys: ['real'] },
  { id: 'visao', t: 'Visão', d: 'Xeques, capturas, casas de fuga, atacantes e defensores, memória, coordenadas e tática às cegas.', ic: 'raiox', keys: ['xeques', 'capturas', 'fuga', 'contar', 'memoria', 'coordenadas', 'cegas'] },
  { id: 'profilaxia', t: 'O que ele quer?', d: 'Descubra a ameaça do adversário antes de escolher o seu lance. Às vezes não há nenhuma.', ic: 'alerta', keys: ['profilaxia'] },
  { id: 'sacrificios', t: 'Sacrifícios: funciona ou não?', d: 'Uns são corretos, outros só são bonitos. Decida antes de ver a resposta.', ic: 'dica', keys: ['sacrificios'] },
  { id: 'trocas', t: 'Trocar ou manter?', d: 'Uma troca possível, uma decisão. O motor mostra o que ela custa ou rende.', ic: 'estrategia', keys: ['trocas'] },
  { id: 'intuicao', t: 'Qual lance foi o erro?', d: 'Uma sequência de lances seus. Ache o que mudou a partida.', ic: 'revisar', keys: ['intuicao'] },
  { id: 'estruturas', t: 'Estruturas de peões', d: 'Reconheça a estrutura pelos peões e escolha o plano que ela pede.', ic: 'fortaleza', keys: ['estruturas'] },
  { id: 'mestres', t: 'Jogue como os mestres', d: 'Assuma o lado do mestre numa partida histórica, ou traga a partida de um vídeo, e compare as suas escolhas.', ic: 'estudos', keys: ['mestres'] },
  { id: 'calculo', t: 'Teste de cálculo', d: 'Mede em separado: ver, escolher, prever a resposta, seguir a linha e avaliar.', ic: 'analise', keys: ['calculo'], href: '#/treinador/calculo' },
]

export default function Lab({ args }: { args: string[] }) {
  const labs = useStore((s) => s.labs)
  const cur = LABS.find((l) => l.id === args[0] && !l.href)
  return (
    <div>
      <div className="page-head"><div>
        {cur && <a className="small" href="#/laboratorio">← Laboratório</a>}
        <h1>{cur ? cur.t : 'Laboratório'}</h1>
        <p>{cur ? cur.d : 'Treinos curtos para ver mais no tabuleiro e decidir melhor.'}</p>
      </div></div>
      {cur?.id === 'real' ? <Real /> : cur?.id === 'visao' ? <Vision mode={args[1]} /> : cur?.id === 'sacrificios' ? <Sacrifices /> : cur?.id === 'trocas' ? <Trades /> : cur?.id === 'estruturas' ? <Estruturas /> : cur?.id === 'intuicao' ? <Intuition /> : cur?.id === 'profilaxia' ? <Prophylaxis /> : cur?.id === 'competencias' ? <Skills /> : cur?.id === 'desafio' ? <Challenge key={args.join('/')} args={args.slice(1)} /> : cur?.id === 'mestres' ? <Masters args={args.slice(1)} /> : (
        <div className="grid g3">
          {LABS.map((l) => {
            const v = l.keys.reduce((x, k) => ({ ok: x.ok + (labs[k]?.ok ?? 0), total: x.total + (labs[k]?.total ?? 0) }), { ok: 0, total: 0 })
            return (
              <a key={l.id} className="card click" href={l.href ?? '#/laboratorio/' + l.id}>
                <h3 className="trail-t"><Icon n={l.ic} size={18} />{l.t}</h3>
                <p className="small muted" style={{ margin: 0 }}>{l.d}</p>
                {v.total > 0 && <span className="meta mt">{v.ok} de {v.total} certas até hoje</span>}
              </a>
            )
          })}
        </div>
      )}
    </div>
  )
}
