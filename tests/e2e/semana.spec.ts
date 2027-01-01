/** Prova da semana, patente e cartão no navegador. */
import { expect, test, type Page } from '@playwright/test'
import banco from '../../src/data/banco.json' with { type: 'json' }
import extra from '../../src/data/banco-extra.json' with { type: 'json' }

const KEY = 'fortaleza-v1'
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), KEY)
// no fuso do navegador dos testes (playwright.config.ts), não no da máquina
const dia = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' })
const bandeiras = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [dia(-i - 1), 'Missão']))
async function abre(page: Page, extra: object, hash = '/#/hoje') {
  await page.goto('/#/hoje')
  await expect.poll(async () => (await saved(page)).missao?.passos.length).toBeGreaterThan(0)
  await page.evaluate(([k, e]) => localStorage.setItem(k as string, JSON.stringify({ ...JSON.parse(localStorage.getItem(k as string)!), missao: undefined, ...(e as object) })), [KEY, extra] as const)
  await page.reload()
  await page.goto(hash)
}

test('na quinta missão a prova abre, guarda a resposta e continua depois de recarregar', async ({ page }) => {
  await abre(page, { bandeiras: bandeiras(4), semana: { ini: dia(-4), tema: 'garfo', provas: [] } })
  await expect(page.getByText('A prova está aberta e é a missão de hoje.')).toBeVisible()
  await page.locator('.dia').getByRole('link', { name: /Prova da semana: Garfo/ }).click()
  await page.getByRole('button', { name: 'Começar a prova' }).click()
  await expect(page.getByText('posição 1 de 10')).toBeVisible()
  await page.getByRole('button', { name: 'Ver solução' }).click()
  await expect.poll(async () => (await saved(page)).semana.provas[0]?.r).toEqual([0])
  await expect(page.getByText('posição 1 de 10')).toBeVisible()
  await page.reload()
  await expect(page.getByText('posição 2 de 10')).toBeVisible()
})
test('fora da hora, a prova diz quantas missões faltam', async ({ page }) => {
  await abre(page, { bandeiras: bandeiras(3), semana: { ini: dia(-4), tema: 'garfo', provas: [] } }, '/#/hoje/prova')
  await expect(page.getByText('Falta 1 missão para a prova abrir.')).toBeVisible()
})
test('a décima resposta certa dá o selo e a patente; o cartão sai como imagem', async ({ page }) => {
  const x = banco.p.find((p) => (p[2] as string).split(' ').length === 1 && !(extra.fora as string[]).includes(p[0] as string))!
  const ids = Array.from({ length: 9 }, (_, i) => 'x' + i).concat('lb:' + x[0])
  await abre(page, { bandeiras: bandeiras(10), semana: { ini: dia(-10), tema: 'garfo', provas: [{ day: dia(0), ids, r: [1, 1, 1, 1, 1, 1, 0, 0, 0] }] } }, '/#/hoje/prova')
  await expect(page.getByText('posição 10 de 10')).toBeVisible()
  const board = page.locator('.board').last()
  await board.scrollIntoViewIfNeeded()
  const r = (await board.boundingBox())!, mv = x[2] as string, preto = (x[1] as string).split(' ')[1] === 'b'
  for (const s of [mv.slice(0, 2), mv.slice(2, 4)]) {
    let [a, b] = [s.charCodeAt(0) - 97, 8 - +s[1]]
    if (preto) [a, b] = [7 - a, 7 - b]
    await page.mouse.click(r.x + ((a + 0.5) * r.width) / 8, r.y + ((b + 0.5) * r.height) / 8)
  }
  await expect(page.getByText('Nova patente: Cavalo.')).toBeVisible()
  await page.getByRole('button', { name: /Próximo/ }).click()
  await expect(page.getByRole('heading', { name: 'Selo conquistado: Garfo' })).toBeVisible()
  await page.goto('/#/hoje')
  await expect(page.getByRole('heading', { name: 'Agora você é Cavalo' })).toBeVisible()
  await page.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: () => false }) })
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Cartão para postar' }).click()])
  expect(d.suggestedFilename()).toBe('patente-cavalo.png')
  await page.getByRole('region', { name: 'Nova patente' }).getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Agora você é Cavalo' })).toHaveCount(0)
  await page.goto('/#/progresso')
  await expect(page.getByRole('region', { name: 'Patente' }).getByText('Garfo')).toBeVisible()
  await page.goto('/#/config')
  await expect(page.getByRole('button', { name: 'Grafite' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Violeta' })).toHaveCount(0)
})
