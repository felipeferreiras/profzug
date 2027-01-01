/** O que pode ser assinado. `valor` é o preço com que cada um nasce na Stripe; com pagamento real, quem manda é o painel deles. */
import type { PlanId } from '../src/config/plans.ts'

export type Ciclo = 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY'
export interface Oferta { id: string; plano: PlanId; ciclo: Ciclo; nome: string; /** centavos */ valor: number }
export const OFERTAS: Oferta[] = [
  { id: 'aluno-mensal', plano: 'aluno', ciclo: 'MONTHLY', nome: 'Aluno, por mês', valor: 1990 },
  { id: 'aluno-trimestral', plano: 'aluno', ciclo: 'QUARTERLY', nome: 'Aluno, 3 meses', valor: 4990 },
  { id: 'aluno-anual', plano: 'aluno', ciclo: 'ANNUALLY', nome: 'Aluno, por ano', valor: 17900 },
  { id: 'pro-mensal', plano: 'pro', ciclo: 'MONTHLY', nome: 'Pro, por mês', valor: 3990 },
  { id: 'pro-trimestral', plano: 'pro', ciclo: 'QUARTERLY', nome: 'Pro, 3 meses', valor: 9990 },
  { id: 'pro-anual', plano: 'pro', ciclo: 'ANNUALLY', nome: 'Pro, por ano', valor: 35900 },
]
/** Como a Stripe chama cada ciclo. */
export const CICLO: Record<Ciclo, { interval: 'month' | 'year'; interval_count: number }> = {
  MONTHLY: { interval: 'month', interval_count: 1 }, QUARTERLY: { interval: 'month', interval_count: 3 }, ANNUALLY: { interval: 'year', interval_count: 1 },
}
