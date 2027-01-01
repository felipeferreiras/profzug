/** Terceira revalidação do site, no navegador: descanso, foco, desistência, motor, XP e busca. */
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const KEY = 'fortaleza-v1'
const bank = JSON.parse(readFileSync(new URL('../../src/data/banco.json', import.meta.url), 'utf8')) as { p: [string, string, string, number, number[]][] }
const ids = bank.p.filter((p) => !p[2].includes(' ')).slice(0, 40).map((p) => 'lb:' + p[0])
let errors: string[]
test.beforeEach(async ({ page, context }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await context.route(/^https:/, (r) => r.abort())
})
test.afterEach(() => expect(errors).toEqual([]))
const seed = async (page: Page, state: object) => {
  await page.goto('/licencas/montserrat-OFL.txt')
  await page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify({ version: 1, ...state })])
}
const xp = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').xp, KEY)
const closed = (mode: string) => ({ past: [], cur: { id: 1, mode, minutes: 150, days: 5, level: 900, order: ids, frozen: true, cycles: [{ start: '2026-12-25', end: '2026-12-25', log: Object.fromEntries(ids.map((x, i) => [x, i < 2 ? [1, 1, 1, 20] : [0, 0, 1, 0, 1]])), days: { '2026-12-25': 60 } }], why: {}, tests: [] } })

test('descanso fiel: hoje, amanhã e a volta dizem o mesmo em todas as telas, e o dia vira com a página aberta', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T23:59:00-03:00') })
  await seed(page, { xp: 9, streak: { days: 3, last: '2026-12-25' }, ciclos: closed('fiel') })
  await page.goto('/#/taticas/ciclos')
  await expect(page.getByRole('heading', { name: 'Amanhã é dia de descanso' })).toBeVisible()
  await expect(page.getByText(/Retome em 27\/12\/2026/)).toBeVisible()
  await expect(page.getByText(/40 trabalhadas, 2 resolvidas sem ajuda/)).toBeVisible()
  await expect(page.getByText(/Hoje é dia/)).toHaveCount(0)
  // sem recarregar
  await page.clock.runFor(90_000)
  await expect(page.getByRole('heading', { name: 'Hoje é dia de descanso' })).toBeVisible()
  await page.goto('/#/hoje')
  await expect(page.locator('.sumula-dia li')).toHaveCount(1)
  await expect(page.getByText('Dia de descanso').first()).toBeVisible()
  await page.goto('/#/taticas/ciclos')
  await page.clock.setFixedTime(new Date('2026-12-27T00:00:05-03:00'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ciclo 2: 14 dias' })).toBeVisible()
  await page.getByRole('button', { name: 'Começar o ciclo 2' }).click()
  await expect(page.getByText(/posição 1 de 40/)).toBeVisible()
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).ciclos.cur.order, KEY)).toEqual(ids)
})

test('descanso flexível: o ciclo seguinte abre amanhã', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00-03:00') })
  await seed(page, { ciclos: closed('livre') })
  await page.goto('/#/taticas/ciclos')
  await expect(page.getByRole('heading', { name: 'O ciclo 2 abre amanhã' })).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-26T00:00:05-03:00'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Começar o ciclo 2' })).toBeVisible()
})

test('foco do dia: o cartão só diz que está no treino quando está', async ({ page }) => {
  await page.goto('/#/perfil')
  await page.getByRole('button', { name: /demonstração/i }).first().click()
  await expect(page.getByText(/Raio-X pronto/).first()).toBeVisible({ timeout: 20_000 })
  await page.goto('/#/hoje')
  for (const min of [15, 20, 40]) {
    await page.goto('/#/partidas')
    const card = page.locator('section').filter({ has: page.getByRole('heading', { name: /Focos da semana/ }) }).last()
    const href = await card.locator('a').first().getAttribute('href')
    await page.goto('/#/hoje')
    await page.getByRole('group', { name: 'Tempo disponível' }).getByRole('button', { name: `${min} min` }).click()
    const [na, extra] = [await page.locator(`.dia > .sumula-dia a[href="${href}"]`).count(), await page.locator(`.abre .sumula-dia a[href="${href}"]`).count()]
    await page.goto('/#/partidas')
    await expect(card.getByText(na ? 'Está na missão de hoje' : extra ? 'Está nos treinos extras de hoje' : `Adiado: os ${min} minutos de hoje`)).toBeVisible()
  }
})

test('uma partida analisada: amostra pequena avisada, e a mesma agenda nas telas', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/#/perfil')
  await page.getByRole('button', { name: /demonstração/i }).first().click()
  await page.getByRole('button', { name: 'Analisar 10 partidas' }).click({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Parar depois desta' }).click()
  await expect(page.getByText(/precisão abertura/)).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/amostra pequena/).first()).toBeVisible()
  await expect(page.getByText('—%')).toHaveCount(0)
  await expect(page.getByText('0/0')).toHaveCount(0)
  await page.goto('/#/hoje')
  await page.getByRole('group', { name: 'Tempo disponível' }).getByRole('button', { name: '40 min' }).click()
  // a mesma agenda em Hoje, no Treinador e em Perguntar
  const agenda = await page.locator('.sumula-dia a').evaluateAll((l) => l.map((a) => a.getAttribute('href')))
  await page.goto('/#/treinador')
  await expect(page.getByRole('heading', { name: 'Plano de hoje' })).toBeVisible()
  await expect.poll(() => page.locator('.sumula-dia a').evaluateAll((l) => l.map((a) => a.getAttribute('href')))).toEqual(agenda)
  await page.goto('/#/treinador/perguntar')
  await page.getByRole('button', { name: /hoje/i }).first().click()
  await expect(page.getByRole('heading', { name: 'Hoje, em 40 minutos' })).toBeVisible()
  expect(await page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Hoje, em 40 minutos' }) }).locator('a').evaluateAll((l) => l.map((a) => a.getAttribute('href')))).toEqual(agenda)
})

test('motor: em mate e afogamento diz o resultado; voltar um lance volta a calcular', async ({ page }) => {
  for (const [fen, t] of [['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'Afogamento: empate.'], ['7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', 'Xeque-mate. As brancas venceram.']]) {
    await page.goto('/#/hoje')
    await page.goto('/#/analise/fen/' + encodeURIComponent(fen))
    await expect(page.getByText(t)).toBeVisible()
    await expect(page.getByText('pensando…')).toHaveCount(0)
  }
  // direto de uma posição para outra, sem passar por outra página
  await page.goto('/#/analise/fen/' + encodeURIComponent('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))
  await expect(page.getByText('Afogamento: empate.')).toBeVisible()
  await page.goto('/#/analise')
  await expect(page.getByText('Afogamento: empate.')).toBeVisible()
})

test('XP: revisar de novo a mesma partida, mesmo com outro cabeçalho, não paga; outra paga', async ({ page }) => {
  await page.goto('/#/analise')
  const review = async (pgn: string) => {
    await page.getByRole('button', { name: 'Importar / Exportar' }).click()
    await page.locator('textarea').first().fill(pgn)
    await page.getByRole('button', { name: 'Importar', exact: true }).click()
    await page.getByRole('button', { name: 'Revisar partida' }).click()
    await expect(page.getByText('Precisão por fase')).toBeVisible({ timeout: 30_000 })
    await page.waitForTimeout(400)
    return xp(page)
  }
  const a = await review('1. f3 e5 2. g4 Qh4# 0-1')
  expect(a).toBeGreaterThanOrEqual(30)
  expect(await review('[Event "Outro"]\n[White "Ana"]\n\n1.f3 e5 2.g4 {feio} Qh4# 0-1')).toBe(a)
  await page.getByRole('button', { name: 'Motor' }).click()
  await page.getByRole('button', { name: 'Fim' }).click()
  await expect(page.getByText('Xeque-mate. As pretas venceram.')).toBeVisible()
  await page.getByRole('button', { name: 'Anterior' }).click()
  await expect(page.getByText(/^profundidade \d+/)).toBeVisible({ timeout: 20_000 })
  expect(await review('1. e4 e5 2. Nf3 Nc6 *')).toBeGreaterThanOrEqual(a + 30)
})

test('busca: nomes dos métodos, aberturas e finais', async ({ page }) => {
  await page.goto('/#/treinos')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Control+k')
  const q = page.getByRole('combobox', { name: 'Buscar treino, estudo ou tela' })
  for (const [text, hit] of [['Woodpecker', 'Ciclos de táticas'], ['pica-pau', 'Ciclos de táticas'], ['Silman', 'Curso de finais'], ['Defesa Philidor', 'Defesa Philidor'], ['posição de Philidor', 'Posição de Philidor'], ['afogamento', 'Afogamento']]) {
    await q.fill(text)
    await expect(page.getByRole('option').first()).toContainText(new RegExp(hit, 'i'))
  }
})

test('configurações mostram a data da versão', async ({ page }) => {
  await page.goto('/#/config')
  await expect(page.getByText(/^Versão de \d\d\/\d\d\/\d{4}/)).toBeVisible()
})
