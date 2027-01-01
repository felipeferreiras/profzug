/** Login por e-mail e senha (better-auth, MIT), no nosso banco: não prende as contas a nenhuma empresa. */
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import type { Pool } from 'pg'
import { BRAND } from '../src/config/brand.ts'
import { Aviso, cadastro, igual, temEmail, type Env } from './env.ts'

/** Só o que o site usa fica exposto. */
export const ROTAS = new Set(['sign-up/email', 'sign-in/email', 'sign-out', 'change-password', 'request-password-reset', 'reset-password', 'send-verification-email', 'verify-email', 'delete-user'])

/** Cabeçalho não aceita acento: o código vem codificado. */
const decodificar = (s: string) => { try { return decodeURIComponent(s).trim() } catch { return '' } }

export function criarAuth(env: Env, pool: Pool, site: string, depois: (p: Promise<unknown>) => void, aoExcluir: (userId: string) => Promise<void>, conviteLivre: (codigo: string) => Promise<boolean>) {
  const email = temEmail(env)
  const enviar = (to: string, subject: string, text: string) => depois(env.EMAIL!.send({ to, from: env.EMAIL_DE!, subject, text }).catch((e: { code?: string }) => console.error('e-mail não saiu', e?.code)))
  return betterAuth({
    baseURL: site,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: pool,
    trustedOrigins: [site],
    telemetry: { enabled: false },
    logger: { level: 'error' },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      requireEmailVerification: email,
      revokeSessionsOnPasswordReset: true,
      ...(email && {
        // o código vai depois do #, que o navegador não manda a servidor nenhum
        sendResetPassword: async ({ user, token }: { user: { email: string }; token: string }) => enviar(user.email, `Trocar a senha do ${BRAND.name}`, `Para escolher uma senha nova, abra:\n\n${site}/#/conta/senha/${token}\n\nO link vale por 1 hora. Se não foi você que pediu, ignore este e-mail: a senha continua a mesma.`),
      }),
    },
    ...(email && {
      emailVerification: {
        sendOnSignUp: true,
        sendOnSignIn: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => {
          // confirmado, o aluno cai direto na conta
          const u = new URL(url)
          u.searchParams.set('callbackURL', `${site}/#/conta`)
          enviar(user.email, `Confirme seu e-mail no ${BRAND.name}`, `Para confirmar a conta, abra:\n\n${u}\n\nSe não foi você que criou, ignore este e-mail.`)
        },
      },
    }),
    user: { deleteUser: { enabled: true, beforeDelete: async (u: { id: string }) => { try { await aoExcluir(u.id) } catch (e) { throw new APIError('CONFLICT', { code: 'ASSINATURA_ATIVA', message: e instanceof Aviso ? e.message : 'Não consegui cancelar a assinatura.' }) } } } },
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 60,
      customRules: { '/sign-in/email': { window: 60, max: 6 }, '/sign-up/email': { window: 600, max: 8 }, '/request-password-reset': { window: 600, max: 4 }, '/send-verification-email': { window: 600, max: 4 }, '/delete-user': { window: 600, max: 6 }, '/change-password': { window: 600, max: 6 } },
    },
    advanced: { cookiePrefix: 'fx', useSecureCookies: site.startsWith('https:'), ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    hooks: {
      // depois do limite de tentativas, para o código do convite não poder ser adivinhado
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-up/email') return
        const modo = cadastro(env)
        const codigo = decodificar(ctx.headers?.get('x-convite') ?? '')
        // quem ganhou um plano também pode criar a conta com o convite
        if (modo !== 'aberto' && (await conviteLivre(codigo))) return
        if (modo === 'fechado') throw new APIError('FORBIDDEN', { code: 'CADASTRO_FECHADO' })
        if (modo === 'convite' && !(await igual(codigo, env.CONVITE!))) throw new APIError('FORBIDDEN', { code: 'CONVITE_ERRADO' })
      }),
    },
  })
}
export type Auth = ReturnType<typeof criarAuth>
