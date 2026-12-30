/** Leitura de imagem, modo foco, confiança, estruturas e o motor que não muda de opinião. */
import { expect, test, type Page } from '@playwright/test'

const KEY = 'fortaleza-v1'
let errors: string[]
test.beforeEach(async ({ page, context }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await context.route(/^https:/, (r) => r.abort())
})
test.afterEach(() => expect(errors).toEqual([]))
const seed = async (page: Page, state: object) => {
  await page.goto('/licencas/montserrat-OFL.txt')
  await page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify({ version: 1, xp: 50, ...state })])
}
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), KEY)
const fenUrl = (f: string) => '/#/analise/fen/' + encodeURIComponent(f)
async function click(page: Page, sq: string, black = false) {
  const b = page.locator('.board').last()
  await b.scrollIntoViewIfNeeded()
  const r = (await b.boundingBox())!
  let [x, y] = [sq.charCodeAt(0) - 97, 8 - +sq[1]]
  if (black) [x, y] = [7 - x, 7 - y]
  await page.mouse.click(r.x + ((x + 0.5) * r.width) / 8, r.y + ((y + 0.5) * r.height) / 8)
}
const POS = 'r1bqk2r/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R'

for (const type of ['png', 'jpeg'] as const) test(`imagem ${type}: lê a captura da tela inteira, deixa corrigir e abre na análise`, async ({ page }) => {
  await seed(page, {})
  await page.goto(fenUrl(POS + ' w KQkq - 0 1'))
  await page.locator('.board').waitFor()
  // sem o motor não há seta por cima das peças
  await page.getByRole('button', { name: 'Motor' }).click()
  await expect(page.locator('.board-shapes line, .board-shapes path[stroke]')).toHaveCount(0)
  // o tabuleiro inteiro na tela
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  const buffer = await page.screenshot({ type, ...(type === 'jpeg' ? { quality: 70 } : {}) })
  await page.goto('/#/analise')
  await page.getByRole('button', { name: 'Importar / Exportar' }).click()
  await page.getByText('Imagem do tabuleiro').locator('input').setInputFiles({ name: 'tela.' + type, mimeType: 'image/' + type, buffer })
  await expect(page.getByRole('heading', { name: 'Confira a posição' })).toBeVisible({ timeout: 15_000 })
  // apaga uma peça lida e põe de volta
  await page.getByRole('button', { name: 'Apagar peça' }).click()
  await click(page, 'e1')
  await expect(page.getByText('Falta o rei branco.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Está certo, analisar' })).toBeDisabled()
  await page.getByRole('button', { name: 'Rei branco' }).click()
  await click(page, 'e1')
  await page.getByRole('button', { name: 'Está certo, analisar' }).click()
  await page.getByRole('button', { name: 'Importar / Exportar' }).click()
  await expect(page.locator('code')).toHaveText(POS + ' w KQkq - 0 1')
})

test('imagem que não é tabuleiro: pede os cantos e deixa montar à mão', async ({ page }) => {
  await seed(page, {})
  await page.goto('/#/progresso')
  const buffer = await page.screenshot()
  await page.goto('/#/analise')
  await page.getByRole('button', { name: 'Importar / Exportar' }).click()
  const input = page.getByText('Imagem do tabuleiro').locator('input')
  await input.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer })
  await expect(page.getByText(/Não achei o tabuleiro sozinho/)).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Montar à mão' }).click()
  await expect(page.getByText('Falta o rei branco.')).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Importar / Exportar' }).click()
  await input.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('isto não é uma imagem') })
  await expect(page.getByText(/Não consegui abrir essa imagem/)).toBeVisible()
})

test('modo foco: some o menu, o botão e o Esc devolvem', async ({ page, isMobile }) => {
  await seed(page, {})
  await page.goto('/#/taticas')
  const menu = page.getByRole('navigation', { name: 'Menu' }).locator('visible=true')
  await expect(menu).toHaveCount(1)
  await page.getByRole('button', { name: 'Modo foco' }).locator('visible=true').click()
  await expect(menu).toHaveCount(0)
  await expect(page.locator('.board')).toBeVisible()
  if (!isMobile) await page.keyboard.press('Escape')
  else await page.getByRole('button', { name: 'Sair do foco' }).click()
  await expect(menu).toHaveCount(1)
})

test('partida real: a confiança vem antes da resposta e entra no Progresso', async ({ page }) => {
  await seed(page, { labs: { 'certeza-3': { ok: 5, total: 12, level: 1 }, 'real-calma': { ok: 6, total: 10, level: 1 } } })
  await page.goto('/#/laboratorio/real')
  await page.getByRole('button', { name: 'Há algo a ganhar' }).click()
  const black = /Pretas/.test(await page.locator('.board').getAttribute('aria-label') ?? '') || (await page.locator('.board').getAttribute('data-side')) === 'b'
  // qualquer lance legal serve: toca nas casas até a pergunta aparecer
  const ask = page.getByRole('group', { name: 'O quanto você confia?' })
  const files = 'abcdefgh'
  search: for (const f of files) for (const r of [2, 3, 4, 5, 6, 7, 1, 8]) {
    await click(page, f + r, black)
    const dot = page.locator('.board-dests circle').first()
    if (await dot.count()) { const b = (await dot.boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2) }
    if (await ask.isVisible()) break search
  }
  await expect(page.getByText(/Leitura certa|A leitura era outra/)).toHaveCount(0)
  await ask.getByRole('button', { name: 'Acho que sim' }).click()
  await expect(page.getByText(/Leitura certa|A leitura era outra/)).toBeVisible({ timeout: 30_000 })
  await expect.poll(async () => (await saved(page)).labs?.['certeza-2']?.total).toBe(1)
  await page.goto('/#/progresso')
  await expect(page.getByText(/Quando você tem certeza, erra 7 de 12/)).toBeVisible()
  await expect(page.getByRole('row', { name: /Falso alarme/ })).toContainText(/%/)
})

test('estruturas: nome e plano, com as duas respostas contadas no fim', async ({ page }) => {
  await seed(page, {})
  await page.goto('/#/laboratorio/estruturas')
  for (let i = 0; i < 8; i++) {
    await page.getByRole('group', { name: 'Que estrutura é esta?' }).getByRole('button').first().click()
    await page.getByRole('group', { name: 'Qual é o plano?' }).getByRole('button').first().click()
    await page.getByRole('button', { name: 'Próxima →' }).click()
  }
  await expect(page.getByText(/Você reconheceu \d de 8 estruturas/)).toBeVisible()
  await expect.poll(async () => (await saved(page)).labs?.estruturas?.total).toBe(8)
})

test('a mesma partida revisada duas vezes dá a mesma precisão, mesmo com o motor ao vivo no meio', async ({ page }) => {
  await seed(page, {})
  await page.goto('/#/analise')
  await page.getByRole('button', { name: 'Importar / Exportar' }).click()
  await page.locator('textarea').fill('1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7')
  await page.getByRole('button', { name: 'Importar', exact: true }).click()
  const run = async () => {
    await page.getByRole('button', { name: 'Revisar partida' }).click()
    await expect(page.getByText(/Revisando com/)).toBeVisible()
    await page.getByRole('button', { name: 'Motor' }).click()
    await expect(page.getByText(/Revisando com/)).toHaveCount(0, { timeout: 30_000 })
    return page.locator('.klass-grid').evaluate((e) => (e.parentElement as HTMLElement).innerText)
  }
  const a = await run()
  expect(a).toContain('Stockfish 18 lite, profundidade 12')
  await page.waitForTimeout(800)
  expect(await run()).toBe(a)
})

test('motor fora do ar: a revisão avisa, e lance alternativo não conta como erro', async ({ page }) => {
  await page.route(/engine\//, (r) => r.abort())
  await seed(page, { own: [{ id: 'a', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', best: 'a1a8', played: 'Rb1', bestSan: 'Ra8#', loss: 50, phase: 'final', date: 1 }] })
  await page.goto('/#/taticas/erros')
  await click(page, 'a1')
  await click(page, 'a5')
  await expect(page.getByText(/O motor não respondeu.*Nada foi contado/)).toBeVisible({ timeout: 15_000 })
  await click(page, 'a1')
  await click(page, 'a8')
  await expect(page.getByText('Resolvido de primeira')).toBeVisible()
  await page.goto('/#/analise')
  await page.getByRole('button', { name: 'Importar / Exportar' }).click()
  await page.locator('textarea').fill('1. e4 e5 2. Nf3 Nc6')
  await page.getByRole('button', { name: 'Importar', exact: true }).click()
  await page.getByRole('button', { name: 'Revisar partida' }).click()
  await expect(page.getByText(/O motor não abriu neste navegador/)).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Motor' }).click()
  await expect(page.getByText(/O motor não abriu. Mude de lance/)).toBeVisible()
  // final contra o motor: devolve o lance em vez de travar em "pensando"
  await page.goto('/#/finais/e01')
  await click(page, 'd1')
  await click(page, 'd3')
  await expect(page.getByText(/O motor não respondeu. Nada foi contado/)).toBeVisible({ timeout: 15_000 })
  expect((await saved(page)).endgames?.e01).toBeUndefined()
  // voltou a rede: o motor abre sem recarregar a página
  await page.unroute(/engine\//)
  await page.goto('/#/analise')
  await expect(page.getByText(/^profundidade \d+/)).toBeVisible({ timeout: 20_000 })
})

test('táticas por abertura: o endereço abre filtrado e soma com o tema', async ({ page }) => {
  await seed(page, {})
  await page.goto('/#/taticas/abertura/' + encodeURIComponent('Defesa Siciliana'))
  const select = page.getByLabel('Abertura da partida')
  await expect(select).toHaveValue('Defesa Siciliana')
  await expect(page.getByText(/^\d+ puzzles/)).toBeVisible()
  await expect(page.locator('.board')).toBeVisible()
  await select.selectOption('')
  await expect(page.getByText(/^\d+ puzzles/)).toHaveCount(0)
})
