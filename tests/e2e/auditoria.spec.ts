/** Fluxos da auditoria no navegador, com relógio controlado e sem rede externa. */
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const KEY = 'fortaleza-v1'
const DEMO = 'fortaleza-demo-v1'
const bank = JSON.parse(readFileSync(new URL('../../src/data/banco.json', import.meta.url), 'utf8')) as { p: [string, string, string, number, number[]][] }
// posições jogadas pelas brancas, resolvidas em um lance, fora das reservadas pela própria tela
const one = bank.p.filter((p) => !p[2].includes(' ') && p[2].length === 4)
const ids = (n: number) => one.slice(0, n).map((p) => 'lb:' + p[0])
const line = new Map(bank.p.map((p) => ['lb:' + p[0], p]))

let errors: string[]
test.beforeEach(async ({ page, context }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // nada sai para sites de fora: o teste não depende deles nem os incomoda
  await context.route(/^https:/, (r) => r.abort())
})
test.afterEach(() => expect(errors).toEqual([]))

const seed = async (page: Page, state: object) => {
  // num arquivo sem o aplicativo, para ele não gravar o próprio estado por cima
  await page.goto('/licencas/montserrat-OFL.txt')
  await page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify({ version: 1, ...state })])
  await page.goto('/#/config')
}
const saved = (page: Page, key = KEY) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), key)
/** Clica nas casas de um lance, com o tabuleiro virado para quem joga. */
async function move(page: Page, uci: string, black: boolean) {
  const b = page.locator('.board').last()
  await b.scrollIntoViewIfNeeded()
  const r = (await b.boundingBox())!
  for (const s of [uci.slice(0, 2), uci.slice(2, 4)]) {
    let [x, y] = [s.charCodeAt(0) - 97, 8 - +s[1]]
    if (black) [x, y] = [7 - x, 7 - y]
    await page.mouse.click(r.x + ((x + 0.5) * r.width) / 8, r.y + ((y + 0.5) * r.height) / 8)
  }
}
const camp = (order: string[], o: object = {}) => ({ id: 1, mode: 'fiel', minutes: 150, days: 5, level: 1500, order, frozen: true, cycles: [{ start: '2026-12-07', end: '2026-12-07', log: Object.fromEntries(order.map((x) => [x, [1, 2, 2, 20]])), days: { '2026-12-07': 600 } }], why: {}, tests: [], ...o })

test('demonstração: aviso em todas as telas, e cada perfil recupera só o que é seu', async ({ page }) => {
  await seed(page, { xp: 500, name: 'Aluno', streak: { days: 4, last: '2020-01-01' } })
  await page.goto('/#/perfil')
  await page.getByRole('button', { name: /demonstração/i }).first().click()
  const bar = page.getByText('Demonstração · dados fictícios.')
  await expect(bar).toBeVisible()
  for (const r of ['inicio', 'treinador', 'finais', 'taticas', 'taticas/ciclos', 'progresso', 'planos', 'config']) {
    await page.goto('/#/' + r)
    await expect(bar).toBeVisible()
  }
  await expect(page.getByText('Saia dela para exportar')).toBeVisible()
  expect((await saved(page)).xp).toBe(500)
  expect((await saved(page)).profile?.report).toBeUndefined()
  await page.goto('/#/finais')
  await page.getByRole('button', { name: 'Sair da demonstração' }).click()
  await expect(bar).toBeHidden()
  expect((await saved(page)).xp).toBe(500)
  expect((await saved(page, DEMO)).profile.report.users.chesscom).toBe('demo')
  await page.reload()
  await expect(bar).toBeHidden()
})

test('radar: sem finais nem relógio não há nota, e há de onde ver cada uma', async ({ page }) => {
  await page.goto('/#/perfil')
  await page.getByRole('button', { name: /demonstração/i }).first().click()
  await expect(page.getByRole('img', { name: /Finais: sem dados/ })).toBeVisible()
  await page.getByText('De onde vem cada nota').click()
  await expect(page.getByText('Finais: sem dados suficientes')).toBeVisible()
  await expect(page.getByText(/min\/dia|min por dia/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Fazer a prova de finais' })).toBeVisible()
})

test('abertura: a recomendação abre as partidas dela e a posição para repetir', async ({ page }) => {
  await page.goto('/#/perfil')
  await page.getByRole('button', { name: /demonstração/i }).first().click()
  const link = page.locator('a[href^="#/perfil/abertura/"]').first()
  const href = (await link.getAttribute('href'))!
  await link.click()
  await expect(page.locator('h1')).toHaveText(decodeURIComponent(href.split('/').pop()!))
  await expect(page.locator('.board').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Partidas' })).toBeVisible()
  await page.getByRole('button', { name: 'Achar o primeiro erro' }).click()
  await expect(page.getByText('O primeiro erro da linha que você mais joga')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Treinar esta posição' }).click()
  await expect(page.getByRole('button', { name: /dica/i }).first()).toBeVisible({ timeout: 30_000 })
})

test('W2: ciclo fechado na segunda às 22h: terça de descanso, ciclo 2 na quarta à 0h', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-07T22:00:00-03:00') })
  await seed(page, { xp: 9, streak: { days: 6, last: '2026-12-07' }, ciclos: { cur: camp(ids(40)), past: [] } })
  await page.clock.setFixedTime(new Date('2026-12-08T12:00:00-03:00'))
  await page.goto('/#/inicio')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sem missão hoje' })).toBeVisible()
  await page.goto('/#/taticas/ciclos')
  await expect(page.getByRole('button', { name: 'Começar o ciclo 2' })).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-12-08T23:59:30-03:00'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Começar o ciclo 2' })).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-12-09T00:00:05-03:00'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Começar o ciclo 2' })).toBeVisible()
  await page.goto('/#/progresso')
  await expect(page.getByText(/^6$/).filter({ visible: true }).first()).toBeVisible()
})

test('W5: recarregar e responder em duas abas deixa uma tentativa só e não repete XP', async ({ page, context }) => {
  const order = ids(40)
  await seed(page, { ciclos: { cur: camp(order, { mode: 'livre', cycles: [{ start: '2026-12-07', log: {}, days: {} }] }), past: [] }, settings: { sound: false } })
  await page.goto('/#/taticas/ciclos/treino')
  await expect(page.locator('.board').last()).toBeVisible()
  await page.reload()
  await expect(page.locator('.board').last()).toBeVisible()
  expect(Object.keys((await saved(page)).ciclos.cur.cycles[0].log)).toEqual([])
  const other = await context.newPage()
  await other.goto('/#/taticas/ciclos/treino')
  await expect(other.locator('.board').last()).toBeVisible()
  const p = line.get(order[0])!
  const black = p[1].split(' ')[1] === 'b'
  await move(page, p[2], black)
  await expect(page.getByRole('button', { name: /^(Próxima|Concluir)$/ })).toBeVisible()
  await expect.poll(async () => Object.keys((await saved(page)).ciclos.cur.cycles[0].log).length).toBe(1)
  const first = await saved(page)
  await other.bringToFront()
  if (await other.getByRole('button', { name: 'Não achei' }).count()) await other.getByRole('button', { name: 'Não achei' }).click()
  await other.waitForTimeout(600)
  const s = await saved(page)
  expect(s.ciclos.cur.cycles[0].log[order[0]]).toEqual(first.ciclos.cur.cycles[0].log[order[0]])
  expect(s.xp).toBe(first.xp)
})

test('W7: conjunto de 250 com o plano Grátis continua inteiro, com aviso', async ({ page }) => {
  const order = bank.p.slice(0, 250).map((p) => 'lb:' + p[0])
  await seed(page, { settings: { plan: 'gratis' }, ciclos: { cur: camp(order, { mode: 'livre' }), past: [] } })
  await page.goto('/#/taticas/ciclos')
  await expect(page.getByText(/continua inteiro até o fim, sem cortes/)).toBeVisible()
  expect((await saved(page)).ciclos.cur.order).toHaveLength(250)
})

test('S6: tabela fora do ar: avisa, não penaliza e não gasta a rodada', async ({ page }) => {
  await seed(page, { settings: { plan: 'gratis' } })
  await page.goto('/#/finais/etapa/mates/dama')
  await expect(page.locator('.board').last()).toBeVisible()
  await expect(page.getByText(/indisponível/i).first()).toBeVisible({ timeout: 20_000 })
  const s = await saved(page)
  expect(s.usage?.finals).toBeUndefined()
  expect(s.finalsCourse?.exec?.dama?.tries ?? 0).toBe(0)
})

test('ideias de finais: a decisão vale de 0 a 2 pontos', async ({ page }) => {
  await page.goto('/#/finais')
  await page.getByRole('button', { name: 'Decidir uma posição' }).first().click()
  await page.getByRole('button', { name: 'Re2' }).click()
  await page.getByRole('button', { name: /Passar a vez/ }).click()
  await expect(page.getByText('2 de 2.')).toBeVisible()
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await page.getByRole('button', { name: 'd5', exact: true }).click()
  await page.getByRole('button', { name: /Passar a vez/ }).click()
  await expect(page.getByText('1 de 2.')).toBeVisible()
  await expect(page.getByText('Com d5 fica empate.')).toBeVisible()
})

test('backup no meio do ciclo 3: exportar, apagar e importar devolve tudo', async ({ page }) => {
  const order = ids(40)
  const full = (d: string, n = 40) => ({ start: d, ...(n === 40 ? { end: d } : {}), log: Object.fromEntries(order.slice(0, n).map((x) => [x, [1, 2, 2, 20]])), days: { [d]: 600 } })
  await seed(page, { xp: 77, ciclos: { cur: camp(order, { cycles: [full('2026-12-01'), full('2026-12-04'), full('2026-12-06', 17)] }), past: [] }, srs: { ['lb:' + one[50][0]]: { ease: 2.5, interval: 1, due: 5, reps: 1, lapses: 0 } } })
  const before = await saved(page)
  await page.goto('/#/config')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /exportar/i }).click()])
  const path = await file.path()
  await page.goto('/licencas/montserrat-OFL.txt')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/#/config')
  page.on('dialog', (d) => void d.accept())
  await page.locator('input[type=file]').first().setInputFiles(path)
  await page.getByRole('button', { name: 'Trocar pelo arquivo' }).click()
  await expect.poll(async () => (await saved(page)).xp).toBe(77)
  const after = await saved(page)
  expect(after.ciclos.cur.cycles).toEqual(before.ciclos.cur.cycles)
  expect(after.ciclos.cur.order).toEqual(before.ciclos.cur.order)
  expect(after.srs).toEqual(before.srs)
})

test('endereço trocado enquanto o site abre: a tela acompanha', async ({ page }) => {
  // troca o endereço logo depois do primeiro desenho, antes de os efeitos rodarem
  await page.addInitScript(() => {
    const o = new MutationObserver(() => { if (document.querySelector('main')) { o.disconnect(); location.hash = '#/planos' } })
    o.observe(document, { childList: true, subtree: true })
  })
  await page.goto('/#/config')
  await expect(page.locator('h1')).toHaveText('Escolha o seu plano')
})

test('todas as telas abrem com a política de segurança e cabem na largura', async ({ page }) => {
  const csp: string[] = []
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()) })
  await page.goto('/#/perfil')
  await page.getByRole('button', { name: /demonstração/i }).first().click()
  for (const r of ['inicio', 'perfil', 'perfil/abertura/b/Defesa%20Philidor', 'treinador', 'treinador/vantagens/piores', 'treinador/repertorio', 'taticas', 'taticas/ciclos', 'taticas/ciclos/ideias', 'finais', 'finais/etapa/mates', 'finais/etapa/mates/afogamento', 'finais/tema/lucena', 'planos', 'config', 'progresso', 'estudos', 'analise']) {
    await page.goto('/#/' + r)
    await expect(page.locator('main')).not.toBeEmpty()
    await page.waitForTimeout(150)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), r).toBeLessThanOrEqual(0)
  }
  expect(csp).toEqual([])
})
