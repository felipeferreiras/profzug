/** O que pode ser assinado. O preço não fica aqui: quem manda é o produto cadastrado no painel do Abacate Pay. */
import type { PlanId } from '../src/config/plans.ts'

export interface Oferta { id: string; plano: PlanId; ciclo: 'MONTHLY' | 'ANNUALLY'; nome: string; /** centavos: valor de mentira, só para o Modo Teste */ ficticio: number }
export const OFERTAS: Oferta[] = [
  { id: 'aluno-mensal', plano: 'aluno', ciclo: 'MONTHLY', nome: 'Aluno, por mês', ficticio: 100 },
  { id: 'aluno-anual', plano: 'aluno', ciclo: 'ANNUALLY', nome: 'Aluno, por ano', ficticio: 1000 },
  { id: 'pro-mensal', plano: 'pro', ciclo: 'MONTHLY', nome: 'Pro, por mês', ficticio: 200 },
  { id: 'pro-anual', plano: 'pro', ciclo: 'ANNUALLY', nome: 'Pro, por ano', ficticio: 2000 },
]
