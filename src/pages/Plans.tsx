import Coach from '../components/Coach'
import { BRAND } from '../config/brand'

const PLANS = [
  { name: 'Peão', price: 'Grátis', sub: 'para sempre', cta: 'Você já está aqui', feats: ['Raio-X básico (estatísticas)', 'Puzzles do dia + 5 puzzles/dia', 'Estudos públicos dos vídeos', 'Análise com Stockfish no navegador', '1 final teórico por semana'], hl: false },
  { name: 'Aluno', price: 'R$ 29,90', sub: '/mês · ou R$ 249/ano', cta: 'Assinatura em breve', feats: ['Raio-X profundo ilimitado + atualização semanal automática', 'Seus erros viram puzzles (ilimitado)', 'Todas as trilhas: táticas, estratégia, finais, repertório', 'Plano semanal adaptativo + missões', 'Estudos exclusivos de cada vídeo', 'Relatório mensal em PDF'], hl: true },
  { name: 'Turma / Clube', price: 'R$ 149', sub: '/mês · até 25 alunos', cta: 'Falar com a equipe', feats: ['Painel do professor: Raio-X de cada aluno', 'Tarefas e estudos para a turma', 'Ranking e torneios internos de puzzles', 'Ideal para escolas, projetos e clubes', 'Integração com aulas ao vivo'], hl: false },
]

export default function Plans() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Planos</h1>
          <p>Proposta de monetização (MVP: tudo liberado para testes).</p>
        </div>
      </div>
      <div className="grid g3">
        {PLANS.map((p) => (
          <div key={p.name} className={'card' + (p.hl ? ' hl' : '')}>
            {p.hl && <span className="tag roxo">Mais popular</span>}
            <h2 style={{ marginTop: 8 }}>{p.name}</h2>
            <div className="price">{p.price}</div>
            <div className="small muted">{p.sub}</div>
            <ul className="feat">{p.feats.map((f) => <li key={f}>{f}</li>)}</ul>
            {p.name.startsWith('Turma') && BRAND.contact ? (
              <a className="btn" style={{ width: '100%', justifyContent: 'center' }} href={`mailto:${BRAND.contact}?subject=${encodeURIComponent('Plano para turma · ' + BRAND.name)}`}>{p.cta}</a>
            ) : (
              <button className={'btn ' + (p.hl ? 'gold' : '')} style={{ width: '100%' }} disabled>{p.name.startsWith('Turma') ? 'Contato em breve' : p.cta}</button>
            )}
          </div>
        ))}
      </div>
      <div className="mt">
        <Coach tone="neutro" text="Pagamento previsto via Pix e cartão (Mercado Pago/Stripe/Asaas). Quem chega por um dos canais de divulgação pode ganhar dias grátis com o cupom do vídeo." />
      </div>
    </div>
  )
}
