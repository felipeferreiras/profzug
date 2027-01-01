/** Missão do dia no navegador: abrir não conta, resolver conta, e a bandeira vem uma vez. */
import { expect, test, type Page } from '@playwright/test'
import puzzles from '../../src/data/puzzles.json' with { type: 'json' }

const KEY = 'fortaleza-v1'
const p = puzzles[0]
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), KEY)
const hash = '#/taticas/p/' + p.id
/** Uma missão de um passo só, com um exercício conhecido. */
async function umPasso(page: Page) {
  await page.goto('/#/hoje')
  await expect.poll(async () => (await saved(page)).missao?.passos.length).toBe(3)
  await page.evaluate(([k, h]) => {
    const s = JSON.parse(localStorage.getItem(k)!)
    s.missao.passos = [{ ...s.missao.passos[0], id: 'teste', title: 'Um exercício', href: h, alvo: 1, feitos: 0, secs: 15 }]
    s.xp = 1 // já treinou alguma vez: a primeira visita tem tela própria
    localStorage.setItem(k, JSON.stringify(s))
  }, [KEY, hash])
  await page.reload()
  await page.locator('.dia').getByRole('link', { name: /Um exercício/ }).click()
  await expect(page.getByRole('button', { name: 'Ver solução' })).toBeVisible()
}

test('abrir o passo ou olhar a solução não dá bandeira', async ({ page }) => {
  await umPasso(page)
  await page.getByRole('button', { name: 'Ver solução' }).click()
  await expect(page.getByRole('group', { name: 'Sequência da solução' })).toBeVisible()
  await page.goto('/#/hoje')
  await expect(page.getByText('Cumpra o passo e ganhe a bandeira de hoje.')).toBeVisible()
  expect((await saved(page)).bandeiras).toEqual({})
})

test('resolver fecha a missão: aviso, bandeira e semana marcada, sem repetir ao recarregar', async ({ page }) => {
  await umPasso(page)
  const board = page.locator('.board').last()
  await board.scrollIntoViewIfNeeded()
  const black = p.fen.split(' ')[1] === 'b'
  for (let i = 0; i < p.moves.length; i += 2) {
    const r = (await board.boundingBox())!
    for (const s of [p.moves[i].slice(0, 2), p.moves[i].slice(2, 4)]) {
      let [x, y] = [s.charCodeAt(0) - 97, 8 - +s[1]]
      if (black) [x, y] = [7 - x, 7 - y]
      await page.mouse.click(r.x + ((x + 0.5) * r.width) / 8, r.y + ((y + 0.5) * r.height) / 8)
    }
    await page.waitForTimeout(1200)
  }
  await expect(page.getByText('Missão cumprida. A bandeira de hoje é sua.')).toBeVisible()
  await page.goto('/#/hoje')
  await expect(page.getByText('Bandeira de hoje conquistada.')).toBeVisible()
  await page.goto('/#/progresso')
  await expect(page.getByRole('region', { name: 'Seu ritmo' }).getByText('missão cumprida', { exact: true })).toHaveCount(1)
  await page.goto('/#/hoje')
  await page.reload()
  await expect(page.getByText('Bandeira de hoje conquistada.')).toBeVisible()
  expect(Object.keys((await saved(page)).bandeiras)).toHaveLength(1)
})
