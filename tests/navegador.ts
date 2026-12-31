/** Navegador mínimo para os testes: armazenamento e temporizadores. Importe antes de tudo. */
const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() } }
const g = globalThis as Record<string, unknown>
g.localStorage = box()
g.sessionStorage = box()
g.window = { location: { hash: '' }, setTimeout, clearTimeout, addEventListener: () => {} }
g.document = { hidden: false, addEventListener: () => {} }
