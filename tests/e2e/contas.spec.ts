import { expect, test, type Browser, type Page } from '@playwright/test'

const SITE = 'http://127.0.0.1:4188'
const SENHA = 'uma senha comprida'
const semear = async (b: Browser, extra: Record<string, unknown> | null) => {
  const ctx = await b.newContext({ baseURL: SITE })
  const page = await ctx.newPage()
  if (extra) { await page.goto('/favicon.svg'); await page.evaluate((x) => localStorage.setItem('fortaleza-v1', JSON.stringify({ version: 1, ...x })), extra) }
  return page
}
const aluno = (xp: number) => ({ xp, name: 'Ana', puzzle: { rating: 1500, attempts: xp / 10, solved: 1, byTheme: {}, seen: {}, best: { rush: 0 } }, settings: { lichessToken: 'segredo-lichess' } })
const xp = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('fortaleza-v1') ?? '{}').xp ?? 0)
const criar = async (p: Page, email: string) => {
  await p.goto('/#/conta')
  await p.getByRole('button', { name: 'Criar conta' }).click()
  await p.getByLabel('Código de convite').fill('convite-teste')
  await p.getByLabel('Nome').fill('Ana')
  await p.getByLabel('E-mail').fill(email)
  await p.getByLabel(/Senha/).fill(SENHA)
  await p.getByRole('button', { name: 'Criar conta' }).click()
}
const entrar = async (p: Page, email: string, senha = SENHA) => {
  await p.goto('/#/conta')
  await p.getByLabel('E-mail').fill(email)
  await p.getByLabel('Senha').fill(senha)
  await p.getByRole('button', { name: 'Entrar', exact: true }).click()
}
const guardado = (p: Page) => expect(p.getByText(/Progresso guardado às/)).toBeVisible({ timeout: 15_000 })
const email = (t: string) => `${t}-${test.info().project.name}-${Date.now()}@exemplo.com`

test('site sem servidor de contas: a tela continua dizendo que não há login', async ({ page }) => {
  await page.goto('/#/conta')
  await expect(page.getByText('Ainda não há login')).toBeVisible()
  await page.goto('/#/planos')
  await expect(page.getByRole('heading', { name: 'Assinar' })).toHaveCount(0)
})

test('conta criada num aparelho leva o progresso ao outro, e os treinos se somam', async ({ browser }) => {
  const e = email('dois')
  const a = await semear(browser, aluno(100))
  await criar(a, e)
  await guardado(a)
  // aparelho novo: baixa sem perguntar
  const b = await semear(browser, null)
  await entrar(b, e, 'senha errada mesmo')
  await expect(b.getByRole('alert')).toHaveText('E-mail ou senha não conferem.')
  await entrar(b, e)
  await guardado(b)
  await expect.poll(() => xp(b)).toBe(100)
  expect(await b.evaluate(() => localStorage.getItem('fortaleza-v1'))).not.toContain('segredo-lichess')
  expect(await a.evaluate(() => localStorage.getItem('fortaleza-v1'))).toContain('segredo-lichess')
  // os dois treinam separados
  const mais = (p: Page, n: number) => p.evaluate((x) => { const s = JSON.parse(localStorage.getItem('fortaleza-v1')!); s.xp += x; localStorage.setItem('fortaleza-v1', JSON.stringify(s)) }, n)
  for (const [p, n] of [[a, 20], [b, 7]] as const) { await p.goto('/favicon.svg'); await mais(p, n) }
  await a.goto('/#/conta'); await guardado(a)
  await b.goto('/#/conta'); await guardado(b)
  await expect.poll(() => xp(b)).toBe(127)
  await a.getByRole('button', { name: 'Guardar agora' }).click()
  await expect.poll(() => xp(a)).toBe(127)
  // sair e apagar: some daqui, continua na conta
  await b.getByRole('button', { name: 'Sair', exact: true }).click()
  await b.getByRole('button', { name: 'Sair e apagar daqui' }).click()
  await expect(b.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  expect(await xp(b)).toBe(0)
  await entrar(b, e)
  await expect.poll(() => xp(b)).toBe(127)
})

test('progresso nos dois lados: pergunta antes, e juntar soma', async ({ browser }) => {
  const e = email('junta')
  const a = await semear(browser, aluno(50))
  await criar(a, e)
  await guardado(a)
  const b = await semear(browser, aluno(30))
  await entrar(b, e)
  await expect(b.getByRole('heading', { name: 'Há progresso aqui e na conta' })).toBeVisible()
  expect(await xp(b)).toBe(30)
  await b.getByRole('button', { name: 'Juntar os dois' }).click()
  await guardado(b)
  await expect.poll(() => xp(b)).toBe(80)
  // outra pessoa entra no mesmo navegador
  await b.getByRole('button', { name: 'Sair', exact: true }).click()
  await b.getByRole('button', { name: 'Sair e manter aqui' }).click()
  await b.getByRole('button', { name: 'Criar conta' }).waitFor()
  await criar(b, email('outra'))
  await expect(b.getByRole('heading', { name: 'O progresso deste navegador é de outra conta' })).toBeVisible()
  await b.getByRole('button', { name: 'Usar o da minha conta' }).click()
  await guardado(b)
  await expect.poll(() => xp(b)).toBe(0)
  expect(await b.evaluate(() => localStorage.getItem('fortaleza-v1'))).not.toContain('segredo-lichess')
})

test('assinar no Modo Teste: avisa que é fictício, paga na página deles e volta com o plano', async ({ browser }) => {
  const p = await semear(browser, aluno(10))
  const csp: string[] = []
  p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()) })
  await p.goto('/#/planos')
  await expect(p.getByText('Os valores são fictícios e ninguém é cobrado')).toBeVisible()
  await p.getByRole('link', { name: 'Entrar para assinar' }).first().click()
  await criar(p, email('paga'))
  await guardado(p)
  await p.goto('/#/planos')
  await p.getByRole('button', { name: 'Assinar Aluno por mês' }).click()
  await expect(p.getByRole('heading', { name: 'Confira antes de pagar' })).toBeFocused()
  await expect(p.getByText(/use o mesmo e-mail da sua conta.*paga.*@/)).toBeVisible()
  await p.getByRole('button', { name: 'Voltar', exact: true }).click()
  await p.getByRole('button', { name: 'Assinar Aluno por mês' }).click()
  await p.screenshot({ path: test.info().outputPath('conferir.png') })
  await p.getByRole('button', { name: 'Ir para o pagamento' }).click()
  await p.getByRole('link', { name: 'Simular Pagamento' }).click()
  await expect(p.getByText('Pagamento confirmado. Seu plano é o Aluno. Foi um teste: nada foi cobrado.')).toBeVisible({ timeout: 15_000 })
  await expect(p.getByText(/renova em/)).toBeVisible()
  await p.goto('/#/planos')
  await expect(p.getByText('Você já assina o Aluno.')).toBeVisible()
  await expect(p.getByRole('button', { name: 'Assinar Pro por mês' })).toBeDisabled()
  await p.goto('/#/conta')
  await p.getByRole('button', { name: 'Cancelar assinatura' }).click()
  await expect(p.getByText(/Você continua com o plano até/)).toBeVisible()
  await p.screenshot({ path: test.info().outputPath('cancelar.png') })
  await p.getByRole('button', { name: 'Manter plano' }).click()
  await expect(p.getByText(/renova em/)).toBeVisible()
  await p.getByRole('button', { name: 'Cancelar assinatura' }).click()
  await p.getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await expect(p.getByText(/cancelado, vale até/)).toBeVisible()
  await expect(p.getByRole('button', { name: 'Cancelar assinatura' })).toHaveCount(0)
  await p.getByRole('button', { name: 'Excluir a conta' }).click()
  await p.getByLabel('Sua senha').fill(SENHA)
  await p.getByRole('button', { name: 'Excluir para sempre' }).click()
  await expect(p.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  expect(await xp(p)).toBe(10)
  expect(csp).toEqual([])
})
