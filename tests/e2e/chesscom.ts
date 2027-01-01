import type { Page } from '@playwright/test'

/** Chess.com de mentira: dez derrotas de pretas em poucos lances. */
export const chesscom = (page: Page) => page.route('https://api.chess.com/**', (r) => {
  const u = r.request().url()
  if (!u.includes('/player/visitante')) return r.fulfill({ status: 404, json: {} })
  if (u.endsWith('/archives')) return r.fulfill({ json: { archives: ['https://api.chess.com/pub/player/visitante/games/2026/12'] } })
  if (!u.includes('/games/')) return r.fulfill({ json: {} })
  return r.fulfill({ json: { games: Array.from({ length: 10 }, (_, i) => ({ url: 'https://www.chess.com/game/live/' + i, uuid: 'g' + i, eco: 'https://www.chess.com/openings/Philidor-Defense-3.Bc4', rules: 'chess', rated: true, time_class: 'blitz', time_control: '300', end_time: 1766000000 + i * 1000, white: { username: 'rival' + i, rating: 1200, result: 'win' }, black: { username: 'visitante', rating: 1180, result: 'checkmated' }, pgn: '[Event "x"]\n[ECO "C41"]\n\n1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0' })) } })
})
