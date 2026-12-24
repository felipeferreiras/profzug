/** Roda o Maia-2 fora da tela principal. O modelo só é baixado quando o aluno pede. */
import * as ort from 'onnxruntime-web/wasm'

ort.env.wasm.numThreads = 1
let session: ort.InferenceSession | null = null
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)
const CACHE = 'fortaleza-maia'

async function download(url: string): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE).catch(() => null)
  const hit = await cache?.match(url)
  if (hit) return hit.arrayBuffer()
  const r = await fetch(url)
  if (!r.ok || !r.body) throw new Error('download ' + r.status)
  const total = Number(r.headers.get('content-length')) || 0
  const parts: Uint8Array<ArrayBuffer>[] = []
  let got = 0
  for (const rd = r.body.getReader(); ; ) {
    const { done, value } = await rd.read()
    if (done) break
    parts.push(value)
    got += value.length
    post({ progress: total ? Math.min(1, got / total) : 0 })
  }
  const blob = new Blob(parts)
  // versões antigas do modelo saem do cache
  if (cache) {
    for (const k of await cache.keys()) if (k.url !== url) await cache.delete(k)
    await cache.put(url, new Response(blob)).catch(() => undefined)
  }
  return blob.arrayBuffer()
}

self.onmessage = async (e: MessageEvent) => {
  const { id, url, b, x, y } = e.data as { id: number; url?: string; b: Float32Array; x: BigInt64Array; y: BigInt64Array }
  try {
    if (url) {
      session = await ort.InferenceSession.create(await download(url), { executionProviders: ['wasm'] })
      return post({ id })
    }
    const n = x.length
    const r = await session!.run({ b: new ort.Tensor('float32', b, [n, 18, 8, 8]), x: new ort.Tensor('int64', x, [n]), y: new ort.Tensor('int64', y, [n]) })
    const p = r.p.data as Float32Array
    post({ id, p }, [p.buffer])
  } catch (x) {
    post({ id, error: String((x as Error).message ?? x) })
  }
}
