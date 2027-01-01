/** Conta do aluno no servidor. Onde o servidor não existe, `/api/conta` responde "inativo" e o site funciona só neste navegador. */
import { useSyncExternalStore } from 'react'
import type { PlanId } from '../config/plans'
import { esquecerDono, SemLogin, sincronizar, vigiar, donoAqui, type Escolha } from './nuvem'
import { logoutLichess } from './lichessAuth'
import { isDemo, resetAll } from './store'

export interface Dados {
  ativo: boolean
  cadastro?: 'aberto' | 'convite' | 'fechado'
  /** o servidor consegue mandar e-mail: sem isso não há troca de senha esquecida */
  email?: boolean
  pagamento?: 'teste' | 'real' | null
  user?: { id: string; nome: string; email: string } | null
  assinatura?: { plano: PlanId; ate?: number; renova?: boolean; atraso?: boolean; oferta?: string; /** nos dias grátis: a primeira cobrança é em `ate` */ gratuito?: boolean; /** plano dado por convite */ convidado?: boolean }
  /** esta conta administra cupons, dias grátis e convites */
  admin?: boolean
}
export interface Oferta { id: string; plano: PlanId; ciclo: 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY'; centavos: number }
export interface Vitrine { teste: boolean; /** dias grátis para quem está vendo */ gratis: number; /** dias grátis para quem nunca assinou */ promo: number; ofertas: Oferta[] }
export interface Painel {
  pagamento: 'teste' | 'real' | null; gratis: boolean; dias: number
  cupons: { id: string; codigo: string; desconto: number; ativo: boolean; ate: number; usos: number; limite: number | null }[]
  convites: { id: string; para: string; plano: PlanId; criado: number; ate: number | null; cancelada: boolean; email: string | null }[]
}
interface Est { d: Dados | null; falhou: boolean; nuvem: 'parada' | 'indo' | 'ok' | 'erro' | 'escolher'; em?: number; aviso?: string; outroDono?: boolean }

let est: Est = { d: null, falhou: false, nuvem: 'parada' }
const ouvintes = new Set<() => void>()
const muda = (p: Partial<Est>) => { est = { ...est, ...p }; ouvintes.forEach((f) => f()) }
export const useConta = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => void ouvintes.delete(f) }, () => est)

const RECADO: Record<string, string> = {
  CONVITE_ERRADO: 'Esse código de convite não confere.',
  CADASTRO_FECHADO: 'O cadastro ainda não está aberto.',
  INVALID_EMAIL_OR_PASSWORD: 'E-mail ou senha não conferem.',
  INVALID_PASSWORD: 'A senha não confere.',
  INVALID_EMAIL: 'Confira o e-mail: parece faltar alguma coisa.',
  PASSWORD_TOO_SHORT: 'A senha precisa de pelo menos 10 caracteres.',
  PASSWORD_TOO_LONG: 'A senha pode ter até 128 caracteres.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com esse e-mail.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com esse e-mail.',
  EMAIL_NOT_VERIFIED: 'Falta confirmar o e-mail. Mandamos o link de novo: olhe também o lixo eletrônico.',
  INVALID_TOKEN: 'Esse link já foi usado ou venceu. Peça outro.',
}
async function pedir<T>(rota: string, corpo?: unknown, cab?: Record<string, string>): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/${rota}`, { method: corpo ? 'POST' : 'GET', headers: { ...(corpo ? { 'content-type': 'application/json' } : {}), ...cab }, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(40_000) })
  } catch {
    throw new Error('Sem resposta do servidor. Confira a internet e tente de novo.')
  }
  const d = (await r.json().catch(() => ({}))) as T & { erro?: string; code?: string; message?: string }
  if (r.ok) return d
  if (r.status === 429) throw new Error(d.erro ?? 'Muitas tentativas seguidas. Espere alguns minutos.')
  throw new Error(d.erro ?? RECADO[d.code ?? ''] ?? (d.code === 'ASSINATURA_ATIVA' ? d.message : undefined) ?? 'Não deu certo. Tente de novo.')
}

let parar: (() => void) | null = null
/** Traz e leva o progresso. Com os dois lados cheios na primeira vez, espera o aluno escolher. */
export async function atualizar(escolha?: Escolha): Promise<boolean> {
  const user = est.d?.user
  if (!user || isDemo() || est.nuvem === 'indo' || (est.nuvem === 'escolher' && !escolha)) return false
  muda({ nuvem: 'indo', aviso: undefined })
  try {
    const r = await sincronizar(user.id, escolha)
    if (!r.ok) { muda({ nuvem: 'escolher', outroDono: r.escolher.outroDono }); return false }
    muda({ nuvem: 'ok', em: Date.now() })
    return true
  } catch (e) {
    if (e instanceof SemLogin) { parar?.(); parar = null; muda({ nuvem: 'parada', d: est.d && { ...est.d, user: null, assinatura: undefined }, aviso: 'Sua entrada venceu. Entre de novo para continuar guardando na conta.' }) }
    else muda({ nuvem: 'erro', aviso: (e as Error).message })
    return false
  }
}
export async function carregar(pagamento = false): Promise<Dados | null> {
  try {
    const d = await pedir<Dados>(`conta${pagamento ? '?pagamento=1' : ''}`)
    const outro = d.user?.id !== est.d?.user?.id
    muda({ d, falhou: false })
    if (d.user && (outro || !parar)) { parar?.(); parar = vigiar(() => void atualizar()); void atualizar() }
    if (!d.user) { parar?.(); parar = null }
    return d
  } catch {
    muda({ falhou: true })
    return null
  }
}
/** Ao abrir o site: só quem já usou a conta neste navegador consulta o servidor. */
export const iniciar = () => { if (donoAqui() && !est.d) void carregar() }

export async function entrar(email: string, password: string) { await pedir('auth/sign-in/email', { email, password }); await carregar() }
/** Devolve true quando falta confirmar o e-mail. */
export async function criar(name: string, email: string, password: string, convite: string): Promise<boolean> {
  const r = await pedir<{ token?: string | null }>('auth/sign-up/email', { name: name.trim() || email.split('@')[0], email, password }, convite ? { 'x-convite': encodeURIComponent(convite.trim()) } : undefined)
  if (!r.token) return true
  await carregar()
  return false
}
export const pedirSenha = (email: string) => pedir('auth/request-password-reset', { email })
export const novaSenha = (token: string, newPassword: string) => pedir('auth/reset-password', { token, newPassword })
export const trocarSenha = (currentPassword: string, newPassword: string) => pedir('auth/change-password', { currentPassword, newPassword, revokeOtherSessions: true })
function desligar() { parar?.(); parar = null; muda({ nuvem: 'parada', aviso: undefined, em: undefined, d: est.d && { ...est.d, user: null, assinatura: undefined } }) }
/** Sai. Para apagar daqui, antes confirma que tudo subiu. */
export async function sair(apagar = false) {
  if (apagar && est.nuvem !== 'escolher' && !(await atualizar())) throw new Error('Não consegui guardar o que falta na conta, então nada foi apagado. Tente de novo com internet.')
  await pedir('auth/sign-out', {})
  desligar()
  if (apagar) { void logoutLichess(); resetAll() }
}
export async function excluir(password: string) {
  await pedir('auth/delete-user', { password })
  desligar()
  esquecerDono()
}
export const buscarOfertas = () => pedir<Vitrine>('ofertas')
export const assinar = async (oferta: string) => { location.href = (await pedir<{ url: string }>('assinar', { oferta })).url }
export const cancelar = async () => { await pedir('cancelar', { cancelar: true }); await carregar() }
export const retomar = async () => { await pedir('retomar', { retomar: true }); await carregar() }
export const abrirPortal = async () => { location.href = (await pedir<{ url: string }>('portal', { abrir: true })).url }
/** Ativa um ano de plano com o código do convite. */
export const usarConvite = async (codigo: string) => { const r = await pedir<{ plano: PlanId; ate: number }>('convite', { codigo }); await carregar(); return r }
export const lerPainel = () => pedir<Painel>('gestao')
export const gerir = (p: { acao: string } & Record<string, unknown>) => pedir<{ link?: string }>('gestao', p)
