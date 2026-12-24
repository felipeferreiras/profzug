/**
 * O proxy serve só para a API pública do Chess.com. Tudo do Lichess vai direto, porque
 * esses pedidos podem levar o login do aluno e o dono do proxy leria.
 */
export function viaProxy(url: string, proxy?: string): string {
  if (!proxy || !url.startsWith('https://api.chess.com/')) return url
  return proxy.replace(/\/$/, '') + '/?url=' + encodeURIComponent(url)
}

/** Endereço aceito em Configurações: https (ou localhost, para desenvolvimento). */
export function validProxy(v: string): boolean {
  try {
    const u = new URL(v)
    return !u.username && !u.password && (u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'localhost'))
  } catch {
    return false
  }
}
