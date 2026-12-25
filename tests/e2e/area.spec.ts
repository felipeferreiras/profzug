/** Vitrine separada da área do aluno, última posição, sessão com revisão e sequência animada. */
import { expect, test, type Page } from '@playwright/test'

const PUZZLE = '/#/taticas/p/'
import puzzles from '../../src/data/puzzles.json' with { type: 'json' }
const id = puzzles[0].id
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fortaleza-v1') ?? '{}'))

test('visitante vê a apresentação e os planos; quem já treinou cai em Hoje na última posição', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Descubra onde você perde pontos')
  await expect(page.getByRole('navigation', { name: 'Menu' })).toHaveCount(0)
  await expect(page.getByText(/ainda não há assinatura/)).toBeVisible()
  await page.goto(PUZZLE + id)
  await expect(page.getByRole('button', { name: 'Ver solução' })).toBeVisible()
  await page.goto('/#/inicio')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Continue de onde parou')
  await expect(page.getByRole('region', { name: 'Continuar' }).getByText(/^(Brancas|Pretas) jogam$/)).toBeVisible()
  await page.getByRole('link', { name: 'Continuar', exact: true }).click()
  await expect(page).toHaveURL(new RegExp('taticas/p/' + id))
  await page.goto('/#/conhecer')
  await expect(page.getByRole('link', { name: 'Voltar ao treino' }).first()).toBeVisible()
})

test('menu com cinco seções, também embaixo no celular', async ({ page, isMobile }) => {
  await page.goto('/#/hoje')
  const menu = page.getByRole('navigation', { name: 'Menu' }).filter({ visible: true })
  for (const t of ['Hoje', 'Treinos', 'Análise', 'Estudos', 'Progresso']) await expect(menu.getByRole('link', { name: t, exact: true })).toBeVisible()
  await menu.getByRole('link', { name: 'Treinos', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Treinos')
  if (isMobile) {
    await page.getByRole('link', { name: 'Conta' }).filter({ visible: true }).click()
    await page.getByRole('link', { name: /^Planos/ }).click()
  } else await page.getByRole('link', { name: 'Planos' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Planos')
})

test('solução consultada toca a linha, conta separado e volta na revisão sem mudar os números', async ({ page }) => {
  await page.goto(PUZZLE + id)
  await page.getByRole('button', { name: 'Ver solução' }).click()
  const seq = page.getByRole('group', { name: 'Sequência da solução' })
  await expect(seq.locator('.mv.cur')).toBeVisible()
  await expect(page.locator('.mark-from')).toHaveCount(1)
  await expect(page.locator('.mark-to')).toHaveCount(1)
  await page.getByRole('button', { name: 'Encerrar e ver o resumo' }).click()
  const end = page.getByRole('region', { name: 'Resumo da sessão' })
  await expect(end.locator('.k-c dd')).toHaveText('1')
  await expect(end.locator('.k-a dd')).toHaveText('0')
  const before = await stored(page)
  await end.getByRole('button', { name: 'Revisar os que precisei de ajuda' }).click()
  await expect(page.getByText('Revisão: 1 de 1')).toBeVisible()
  await page.getByRole('button', { name: 'Ver solução' }).click()
  await page.getByRole('button', { name: 'Ver o resumo', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Revisão concluída' })).toBeVisible()
  const after = await stored(page)
  expect(after.learn).toEqual(before.learn)
  expect(after.puzzle.rating).toBe(before.puzzle.rating)
  await page.goto('/#/progresso')
  await expect(page.getByRole('region', { name: 'O que aprendi' }).locator('.k-c dd')).toHaveText('1')
})

test('movimento reduzido: a solução espera o aluno avançar', async ({ page }) => {
  await page.goto('/#/config')
  await page.getByLabel('Reduzir movimento').check()
  await page.goto(PUZZLE + id)
  await page.getByRole('button', { name: 'Ver solução' }).click()
  const seq = page.getByRole('group', { name: 'Sequência da solução' })
  await page.waitForTimeout(1500)
  await expect(seq.locator('.mv.cur')).toHaveCount(0)
  await seq.getByRole('button', { name: 'Avançar' }).click()
  await expect(seq.locator('.mv.cur')).toHaveCount(1)
})

test('repertório: dica e lance mostrado contam como ajuda, e a linha continua de onde parou', async ({ page }) => {
  await page.goto('/#/treinos')
  await page.getByRole('region', { name: 'Academia de Repertório' }).getByRole('link').click()
  await page.getByRole('button', { name: 'Dica' }).click()
  await expect(page.getByText(/Quem joga é/)).toBeVisible()
  await page.getByRole('button', { name: 'Ver o lance' }).click()
  await expect(page.getByText(/Jogue-o no tabuleiro/)).toBeVisible()
  await page.goto('/#/hoje')
  await expect(page.getByText(/^Repertório: /)).toBeVisible()
})
