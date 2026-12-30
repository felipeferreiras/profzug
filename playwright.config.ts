import { defineConfig, devices } from '@playwright/test'

/** `npm run build` antes. NAVEGADOR aponta para um Chromium já instalado; sem ele, usa o do Playwright. */
const exe = process.env.NAVEGADOR
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 40_000,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4187', locale: 'pt-BR', timezoneId: 'America/Fortaleza', trace: 'on-first-retry' },
  webServer: [
    { command: 'node tests/e2e/servidor.mjs', url: 'http://127.0.0.1:4187', reuseExistingServer: !process.env.CI },
    // o mesmo site com contas, banco em memória e um Abacate Pay de mentira
    { command: 'npx tsx tests/e2e/contas-servidor.ts', url: 'http://127.0.0.1:4188/api/conta', reuseExistingServer: !process.env.CI },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: exe ? { executablePath: exe } : {} } },
    { name: 'celular', use: { ...devices['Pixel 7'], launchOptions: exe ? { executablePath: exe } : {} } },
    ...(process.env.CI ? [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }] : []),
  ],
})
