/**
 * Planos e limites de uso. É o único lugar para mudar números.
 * Enquanto não houver conta e pagamento, ENFORCE fica falso e todos usam o nível mais alto.
 * Aqui o limite é só de tela: o que tem custo no servidor (IA, sincronização) precisa ser contado lá.
 */
export type PlanId = 'gratis' | 'aluno' | 'pro'
export const PLAN_IDS = ['gratis', 'aluno', 'pro'] as const
export const ENFORCE = false

export interface Limits {
  /** partidas mais recentes que entram no Raio-X, somando os sites */
  xray: number
  /** escolher o ritmo de jogo no Raio-X */
  tempo: boolean
  /** partidas por mês na análise lance a lance */
  deep: number
  /** puzzles novos por dia; revisão e erros próprios não contam */
  puzzles: number
  /** maior conjunto das táticas por ciclos; resolver o conjunto não gasta puzzles do dia */
  set: number
  /** rodadas de finais por dia (treino, provas e misturada); revisão não conta */
  finals: number
  /** adversários preparados por mês */
  opponents: number
  /** mensagens por mês ao Professor com IA, quando existir */
  ai: number
  /** levar o progresso para outro aparelho pela conta, quando existir */
  sync: boolean
}
const INF = Infinity
export const PLANS: Record<PlanId, { name: string; who: string; limits: Limits }> = {
  gratis: { name: 'Grátis', who: 'Para conhecer e treinar um pouco por dia.', limits: { xray: 15, tempo: false, deep: 5, puzzles: 10, set: 50, finals: 3, opponents: 1, ai: 0, sync: false } },
  aluno: { name: 'Aluno', who: 'Para quem treina toda semana.', limits: { xray: 100, tempo: false, deep: 40, puzzles: 60, set: 200, finals: 12, opponents: 10, ai: 60, sync: true } },
  pro: { name: 'Pro', who: 'Para quem joga torneio e quer ir fundo.', limits: { xray: 300, tempo: true, deep: 200, puzzles: INF, set: 800, finals: INF, opponents: 60, ai: 120, sync: true } },
}
