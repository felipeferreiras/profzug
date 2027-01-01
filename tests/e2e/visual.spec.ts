/** Abertura em 3D que vira tabuleiro, busca, aviso com desfazer, botão de segurar e sanfona. */
import { expect, test, type Page } from '@playwright/test'
import { chesscom } from './chesscom'

const click = async (page: Page, sq: string) => {
  await page.locator('.jogue .board').scrollIntoViewIfNeeded()
  const b = (await page.locator('.jogue .board').boundingBox())!
  await page.mouse.click(b.x + ((sq.charCodeAt(0) - 97 + 0.5) * b.width) / 8, b.y + ((8 - Number(sq[1]) + 0.5) * b.width) / 8)
}
test('abertura: o usuário digitado vira o que custa pontos, com a última derrota no tabuleiro', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await chesscom(page)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Voltar ao treino/ })).toHaveCount(0)
  await page.getByLabel('Seu usuário no Chess.com').fill('ninguem')
  await page.getByRole('button', { name: 'Descobrir' }).click()
  await expect(page.getByRole('alert')).toContainText('Não achei partidas de “ninguem” no Chess.com')
  await page.getByLabel('Seu usuário no Chess.com').fill('visitante')
  await page.getByRole('button', { name: 'Descobrir' }).click()
  await expect(page.getByRole('heading', { name: 'Você perde pontos aqui' })).toBeFocused({ timeout: 10_000 })
  await expect(page.getByText('10 de 10 derrotas em até 25 lances')).toBeVisible()
  await expect(page.getByText('Sua última derrota, contra rival9')).toBeVisible()
  await page.waitForTimeout(900)
  const b = (await page.locator('.palco-tab').boundingBox())!, t = (await page.locator('.perdas').boundingBox())!, v = page.viewportSize()!
  expect(b.x).toBeGreaterThanOrEqual(0)
  expect(b.x + b.width).toBeLessThanOrEqual(v.width)
  expect(b.y + b.height <= t.y + 1 || t.x + t.width <= b.x + 1).toBe(true)
  await page.getByRole('link', { name: 'Treinar o primeiro' }).click()
  await expect(page).toHaveURL(/perfil\/abertura\/b\//)
  expect(errors).toEqual([])
})

test('com movimento reduzido o resultado aparece sem o filme', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await chesscom(page)
  await page.goto('/')
  await page.getByLabel('Seu usuário no Chess.com').fill('visitante')
  await page.getByRole('button', { name: 'Descobrir' }).click()
  await expect(page.locator('.palco-tab .board')).toBeVisible({ timeout: 2500 })
})

test('apresentação: o mate se joga até o fim na própria página', async ({ page }) => {
  await page.goto('/#/conhecer')
  for (const [from, to, says] of [['f6', 'a6', /Ele jogou f6/], ['e5', 'f6', /Ele jogou Tg7/], ['a6', 'a8', /^Mate\./]] as const) {
    await click(page, from)
    await click(page, to)
    await expect(page.locator('.jogue-txt p').first()).toHaveText(says)
  }
  await expect(page.getByRole('heading', { name: 'Xeque-mate' })).toBeVisible()
})

test('busca: abre pelo botão ou pelo teclado e leva ao treino', async ({ page }) => {
  await page.goto('/#/treinos')
  await page.getByRole('button', { name: /^Buscar/ }).filter({ visible: true }).click()
  const q = page.getByRole('combobox', { name: 'Buscar treino, estudo ou tela' })
  await q.fill('oposicao')
  await expect(page.getByRole('option').first()).toContainText('Oposição')
  await q.press('Enter')
  await expect(page).toHaveURL(/finais\/tema\//)
  await expect(q).toBeHidden()
  await page.keyboard.press('Control+k')
  await expect(q).toBeFocused()
  await q.press('Escape')
  await expect(q).toBeHidden()
})

test('apagar um estudo dá para desfazer; capítulos trocam de ordem com o que foi escrito', async ({ page }) => {
  await page.goto('/#/estudos/novo')
  await page.getByPlaceholder(/O plano da Italiana/).fill('Meu teste')
  await page.getByRole('button', { name: /Capítulo$/ }).click()
  await page.getByPlaceholder(/Cole aqui um PGN/).fill('8/8/8/4k3/8/3K4/8/R7 w - - 0 1')
  await page.getByRole('button', { name: 'Usar' }).click()
  await page.getByRole('button', { name: 'Mover o capítulo para trás' }).click()
  await expect(page.locator('.tabs .on')).toHaveText('1. Capítulo 2')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page).toHaveURL(/estudos\/s/)
  const id = page.url().split('/').pop()
  await page.waitForTimeout(400)
  const pgn = await page.evaluate(() => JSON.parse(localStorage.getItem('fortaleza-v1')!).studies[0].pgn as string)
  expect(pgn.indexOf('Capítulo 2')).toBeLessThan(pgn.indexOf('Capítulo 1'))
  expect(pgn.indexOf('3K4')).toBeLessThan(pgn.indexOf('Capítulo 1'))
  await page.goto('/#/estudos/editar/' + id)
  await page.getByRole('button', { name: 'Apagar' }).click()
  await expect(page.getByRole('link', { name: /Meu teste/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByRole('link', { name: /Meu teste/ })).toBeVisible()
})

test('apagar tudo exige segurar; um toque só não apaga', async ({ page }) => {
  await page.goto('/#/config')
  await page.getByLabel('Como devemos te chamar?').fill('Ana')
  const b = page.getByRole('button', { name: 'Apagar tudo' })
  await b.scrollIntoViewIfNeeded()
  await b.click()
  await expect(page.getByText('Segure o botão até encher.')).toBeVisible()
  await expect(page.getByLabel('Como devemos te chamar?')).toHaveValue('Ana')
  await b.hover()
  await page.mouse.down()
  await expect(page.getByText('Tudo apagado deste navegador')).toBeVisible({ timeout: 4000 })
  await page.mouse.up()
  await expect(page.getByLabel('Como devemos te chamar?')).toHaveValue('')
})

test('finais: etapa fechada na sanfona some do teclado e abre com um clique', async ({ page }) => {
  await page.goto('/#/finais')
  const head = page.getByRole('button', { name: /Peão contra peça/ })
  await expect(head).toHaveAttribute('aria-expanded', 'false')
  const link = page.locator('.etapa', { has: head }).locator('.tema').first()
  await expect(link).not.toBeInViewport()
  await head.click()
  await expect(head).toHaveAttribute('aria-expanded', 'true')
  await link.click()
  await expect(page).toHaveURL(/finais\/tema\//)
})
