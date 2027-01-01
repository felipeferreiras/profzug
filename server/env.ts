/** O que vem de fora. Segredos ficam no painel da hospedagem, nunca no repositório. */
export interface Env {
  /** endereço do Postgres; sem ele, o site funciona como antes, sem contas */
  DATABASE_URL?: string
  HYPERDRIVE?: { connectionString: string }
  /** chave que assina as sessões: 32 caracteres ou mais */
  BETTER_AUTH_SECRET?: string
  /** endereço público, quando não for o da própria visita */
  SITE_URL?: string
  /** quem tem o código pode criar conta enquanto o cadastro não abre */
  CONVITE?: string
  /** 'aberto' libera o cadastro a todos; exige envio de e-mail funcionando */
  CADASTRO?: string
  /** e-mail da conta que administra: cupons, dias grátis e convites */
  ADMIN_EMAIL?: string
  /** envio de e-mail da Cloudflare */
  EMAIL?: { send(m: { to: string; from: string; subject: string; text: string }): Promise<unknown> }
  EMAIL_DE?: string
  /** chave secreta da Stripe: sk_test_… no Modo Teste */
  STRIPE_CHAVE?: string
  /** segredo do aviso (webhook), que a Stripe mostra ao cadastrá-lo: whsec_… */
  STRIPE_AVISO?: string
  /** 'sim' aceita chave de produção. Sem isso, só a de teste funciona */
  PAGAMENTO_REAL?: string
  /** só nos testes: endereço que imita a Stripe */
  STRIPE_API?: string
}
export const temEmail = (e: Env) => !!(e.EMAIL && e.EMAIL_DE)
/** Sem convite e sem abertura explícita, ninguém se cadastra. */
export const cadastro = (e: Env): 'aberto' | 'convite' | 'fechado' => (e.CADASTRO === 'aberto' && temEmail(e) ? 'aberto' : (e.CONVITE?.length ?? 0) >= 8 ? 'convite' : 'fechado')
export const contasAtivas = (e: Env) => !!(e.DATABASE_URL || e.HYPERDRIVE) && (e.BETTER_AUTH_SECRET?.length ?? 0) >= 32

/** Erro com mensagem que o aluno pode ler. */
export class Aviso extends Error {
  status: number
  constructor(status: number, msg: string) {
    super(msg)
    this.status = status
  }
}
/** Compara sem revelar, pelo tempo, quantos caracteres bateram. */
export async function igual(a: string, b: string): Promise<boolean> {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [x, y] = await Promise.all([h(a), h(b)])
  let d = 0
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]
  return d === 0
}
