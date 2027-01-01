/** Provas, finais lance a lance, passaporte, tela inicial e importação, no navegador e sem rede externa. */
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { reserved } from '../../src/lib/ciclos'

const KEY = 'fortaleza-v1'
const read = (f: string) => JSON.parse(readFileSync(new URL('../../src/data/' + f, import.meta.url), 'utf8'))
const bank = read('banco.json') as { p: [string, string, string, number, number[]][] }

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
  await page.goto('/#/config')
}
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), KEY)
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
/** Descobre qual posição a prova sorteou pelo endereço do botão Analisar, depois da resposta. */
const open = async (page: Page) => decodeURIComponent((await page.getByRole('link', { name: 'Analisar' }).getAttribute('href'))!.split('/fen/')[1])

test('prova de táticas: nada é dito antes de confirmar, dá para desfazer', async ({ page }) => {
  const one = bank.p.find((p) => !reserved('lb:' + p[0]) && p[2].split(' ').length === 3 && p[2].length === 14)!
  const id = 'lb:' + one[0]
  const day = '2026-01-10'
  await page.clock.setFixedTime(new Date('2026-01-19T15:00:00Z'))
  await seed(page, { ciclos: { past: [], entry: { kind: 'entrada', day, ok: 10, n: 24, level: 1500, secs: 20, traps: [1, 4], weak: [] }, cur: { id: 1, mode: 'livre', minutes: 90, days: 5, level: 1500, order: [id], frozen: true, why: {}, ended: day, cycles: [{ start: day, end: day, log: { [id]: [1, 2, 2, 9] }, days: { [day]: 60 } }], tests: [{ kind: 'final', day, ok: 12, n: 24, level: 1500, secs: 20, traps: [1, 4], weak: [] }] } } })
  await page.goto('/#/taticas/ciclos/lembrar')
  await expect(page.getByText('nenhum lance ainda')).toBeVisible()
  const ok = page.getByRole('button', { name: 'Confirmar resposta' })
  await expect(ok).toBeDisabled()
  const uci = one[2].split(' ')[0]
  const black = one[1].split(' ')[1] === 'b'
  await move(page, uci, black)
  await expect(ok).toBeEnabled()
  await expect(page.getByText(/^Certo/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(ok).toBeDisabled()
  await move(page, uci, black)
  await ok.click()
  await expect(page.getByText(/Certo\./)).toBeVisible()
  expect(await open(page)).toBe(one[1])
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect.poll(async () => { const t = (await saved(page)).ciclos.cur.tests.at(-1); return [t.kind, t.ok, t.n] }).toEqual(['lembrar', 1, 1])
})

test('Lucena: a sequência inteira avança, volta e termina na ponte', async ({ page }) => {
  await page.goto('/#/finais/tema/lucena')
  await expect(page.getByText(/Verde: o lance de agora/)).toBeVisible()
  await page.getByRole('button', { name: 'Ver lance a lance' }).click()
  const next = page.getByRole('button', { name: 'Avançar' })
  for (let i = 0; i < 30 && (await next.isEnabled()); i++) await next.click()
  await expect(page.getByText(/7\. Tb4 A ponte/)).toBeVisible()
  await page.getByRole('button', { name: 'Voltar', exact: true }).click()
  await expect(page.getByText('12 de 13')).toBeVisible()
  await page.getByRole('button', { name: 'Do começo' }).click()
  await expect(page.getByText('0 de 13')).toBeVisible()
})

test('finais novos: o 2 contra 1 vira Philidor, e 4 contra 3 avisa que o resultado é do motor', async ({ page }) => {
  await page.goto('/#/finais/tema/torres-dois-um')
  await page.getByRole('button', { name: 'Ver lance a lance' }).click()
  const next = page.getByRole('button', { name: 'Avançar' })
  for (let i = 0; i < 20 && (await next.isEnabled()); i++) await next.click()
  await expect(page.getByText('E continuam. Empate.')).toBeVisible()
  await page.goto('/#/finais/tema/torres-quatro-tres')
  await expect(page.getByText('De onde vem o resultado:')).toBeVisible()
  await page.goto('/#/finais/tema/torres-quatro-tres/treino')
  await expect(page.getByText(/Avaliação do motor, em profundidade/)).toBeVisible()
  // sem tabela para tantas peças, o jogo segue com o motor e diz isso
  await page.goto('/#/finais/tema/torres-quatro-tres/jogar')
  await expect(page.getByText(/Com mais de 7 peças não existe tabela pública/)).toBeVisible({ timeout: 25_000 })
})

test('hoje: aluno novo escolhe o que quer, vê a trilha, e os três cursos ficam em Explorar', async ({ page }) => {
  await page.goto('/#/hoje')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('O que você quer melhorar primeiro?')
  await expect(page.locator('.dia')).toHaveCount(0)
  await page.getByRole('radio', { name: '1400 a 1800' }).check()
  await page.getByRole('radio', { name: /Enxergar táticas/ }).check()
  await page.getByRole('link', { name: 'Começar', exact: true }).click()
  await expect(page.locator('.board').first()).toBeVisible()
  await page.goto('/#/hoje')
  await expect(page.locator('.dia')).toBeVisible()
  await page.goto('/#/trilha')
  await expect(page.getByText('Este é o seu caminho.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Etapa 4: Jogar com plano' }).getByRole('link', { name: /Raio-X/ })).toBeVisible()
  await page.getByRole('region', { name: 'Etapa 4: Jogar com plano' }).getByRole('link', { name: 'Fazer a prova da etapa' }).click()
  await page.getByRole('button', { name: 'Começar a prova' }).click()
  await expect(page.getByText('Prova da etapa 4 · posição 1 de 8')).toBeVisible()
  await page.goto('/#/treinos')
  await page.getByRole('region', { name: 'Academia de Finais' }).getByRole('link').click()
  await expect(page).toHaveURL(/#\/finais\/etapa\/mates/)
  await page.goto('/#/treinos')
  await page.getByRole('region', { name: 'Academia de Repertório' }).getByRole('link').click()
  await expect(page).toHaveURL(/#\/aberturas\/.+/)
  await page.goto('/#/treinos')
  await page.getByRole('region', { name: 'Academia de Táticas' }).getByRole('link').click()
  await expect(page.getByRole('link', { name: 'Fazer a prova de entrada' })).toBeVisible()
})

test('passaporte: abre sem partidas, filtra e leva ao treino', async ({ page }) => {
  await seed(page, { lessons: { l01: { done: true, score: 100 }, l02: { done: true, score: 100 }, l03: { done: true, score: 100 } } })
  await page.goto('/#/treinador/passaporte')
  const card = page.getByRole('article').filter({ hasText: 'Estratégia e estrutura' })
  await expect(card.getByText('Compreendida', { exact: true })).toBeVisible()
  await card.getByText('De onde vem este estado').click()
  await expect(card.getByText('3 lições concluídas.')).toBeVisible()
  await page.getByRole('combobox', { name: /Área/ }).selectOption('Finais')
  await expect(page.getByRole('article')).toHaveCount(4)
})

test('backup: mostra o que muda, avisa quando tem menos e dá para desfazer', async ({ page }) => {
  await seed(page, { xp: 900 })
  await page.setInputFiles('input[type=file]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, xp: 100, games: [] })) })
  await expect(page.getByText(/tem menos progresso/)).toBeVisible()
  expect((await saved(page)).xp).toBe(900)
  await page.getByRole('button', { name: 'Trocar pelo arquivo' }).click()
  await expect(page.getByText('Se foi engano')).toBeVisible()
  await expect.poll(async () => (await saved(page)).xp).toBe(100)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(async () => (await saved(page)).xp).toBe(900)
})

for (const width of [320, 390]) test(`telas novas cabem em ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 })
  for (const r of ['inicio', 'conhecer', 'hoje', 'trilha', 'partidas', 'treinos', 'progresso', 'conta', 'planos', 'taticas', 'aberturas', 'finais/tema/lucena', 'finais/tema/vancura', 'finais/tema/fortalezas', 'finais/tema/torres-tres-dois', 'finais/tema/bispo-cavalo', 'treinador/passaporte', 'taticas/ciclos', 'taticas/ciclos/entrada', 'config']) {
    await page.goto('/#/' + r)
    await page.waitForTimeout(500)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(over, r).toBeLessThanOrEqual(1)
  }
})
