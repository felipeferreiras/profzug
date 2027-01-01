/** O visitante tentou abrir uma área de treino: cria a conta ou entra, e a página que ele queria abre em seguida. */
import { Entrada } from '../components/ContaPainel'
import { passarNaPrevia, PREVIA } from '../lib/acesso'
import { carregar } from '../lib/conta'
import { useStore } from '../lib/store'

const NOME: Record<string, string> = { taticas: 'as táticas', finais: 'os finais', aberturas: 'o repertório', trilha: 'a trilha', estudos: 'os estudos', estudo: 'o estudo', estrategia: 'a estratégia', analise: 'o tabuleiro de análise' }
export default function Porta({ route, falhou }: { route: string[]; falhou?: boolean }) {
  const pronta = useStore((s) => !!s.profile.report) && route[0] === 'perfil'
  if (falhou) return (
    <div className="porta"><h1>Sem resposta do servidor</h1><p>Confira a internet e tente de novo.</p><button className="btn pri big" onClick={() => void carregar()}>Tentar de novo</button></div>
  )
  const entrar = route[0] === 'entrar'
  return (
    <div className="porta">
      <h1>{entrar ? 'Que bom ter você de volta' : pronta ? 'Sua análise está pronta' : NOME[route[0]] ? `Crie sua conta para abrir ${NOME[route[0]]}` : 'Crie sua conta para treinar'}</h1>
      {!entrar && <p>{pronta ? 'Crie sua conta grátis para ver tudo e treinar o que mais custa pontos.' : 'É grátis. Seu progresso fica guardado e abre em qualquer aparelho.'}</p>}
      {PREVIA && <div className="notice"><b>Site de teste.</b> Aqui o cadastro não funciona. <button className="btn sm" onClick={passarNaPrevia}>Entrar sem conta</button></div>}
      <Entrada criarJa={!entrar} />
    </div>
  )
}
