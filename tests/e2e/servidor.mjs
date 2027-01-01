// Serve a pasta dist com os mesmos cabeçalhos da hospedagem, para a política de segurança valer nos testes.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'

const root = new URL('../../', import.meta.url).pathname
const dist = join(root, 'dist')
const rules = JSON.parse(readFileSync(join(root, 'cabecalhos.json'), 'utf8')).headers
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm' }
/** Entrega um arquivo do site. O servidor de contas dos testes usa a mesma função. */
export const arquivo = (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname)
  const file = normalize(join(dist, path === '/' ? 'index.html' : path))
  for (const h of rules) if (new RegExp(`^${h.source}$`).test(path)) for (const x of h.headers) r.setHeader(x.key, x.value)
  if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) return r.writeHead(404).end()
  r.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream')
  createReadStream(file).pipe(r)
}
if (process.argv[1]?.endsWith('servidor.mjs')) createServer(arquivo).listen(4187, '127.0.0.1')
