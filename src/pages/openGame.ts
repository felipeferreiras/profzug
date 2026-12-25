import { sansToTree, toPgn } from '../lib/pgn'
import { go } from '../lib/router'
import type { NGame } from '../lib/profile'

/** Abre uma partida do Raio-X na página de análise. */
export function openGame(g: NGame) {
  const t = sansToTree(g.moves)
  t.headers = { White: g.color === 'w' ? g.me : g.opp, Black: g.color === 'b' ? g.me : g.opp, Site: g.url, Opening: g.family, Result: g.result === 'draw' ? '1/2-1/2' : (g.result === 'win') === (g.color === 'w') ? '1-0' : '0-1', Orientation: g.color === 'w' ? 'white' : 'black' }
  sessionStorage.setItem('fx-analise', toPgn(t))
  go('/analise/sessao/' + g.color)
}
