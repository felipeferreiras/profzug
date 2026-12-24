# Pesquisa — Fortaleza do Xadrez

Mercado, concorrentes, decisões técnicas e diferenciais. Levantamento feito em dezembro de 2026.

## 1. O problema de quem aprende por vídeo

Quem assiste a vídeos de xadrez no Instagram ou no YouTube hoje:

1. aprende uma ideia no vídeo (abertura, plano, tática);
2. vai ao Lichess montar ou abrir um estudo para revisar;
3. joga no Chess.com ou no Lichess, sem ligação nenhuma com o que estudou;
4. não sabe **o que** estudar em seguida, nem se está melhorando.

Esse ciclo fica espalhado por 3 ou 4 sites. A Fortaleza junta tudo num lugar só:
**diagnóstico do perfil → plano → treino → revisão espaçada → novo diagnóstico**. Tudo em português, e independente de um canal: vários perfis de divulgação levam alunos para a mesma plataforma.

## 2. Concorrentes

| Produto | O que faz bem | Lacuna que aproveitamos |
|---|---|---|
| **Chess.com** (Game Review, Lessons, Puzzles) | Revisão de partida com classificação de lances, enorme base de usuários | Revisão completa e lições ficam atrás do *paywall*. O diagnóstico é por partida, não do perfil inteiro. Não usa as partidas do Lichess. |
| **Lichess** (análise, estudos, puzzles) | Grátis, aberto, estudos colaborativos, API excelente | Não tem plano de estudo nem diagnóstico do perfil, não tem gamificação, e a interface é genérica. Não fala com o Chess.com. |
| **Aimchess** e outros "AI coaches" | Estatísticas do perfil e recomendações | Em inglês, pago, sem conteúdo autoral nem professor por trás |
| **Chessable** | Cursos baseados em livros com repetição espaçada (MoveTrainer) | Caro por curso, em inglês, sem ligação com as partidas do aluno |
| **Noctie** e **Chessy** (apps com IA) | Adversário "humano" com IA e treino conversacional | Só em aplicativo, sem trilha pedagógica e sem conteúdo em português |
| **ChessTempo** e **Listudy** | Táticas e treino de repertório | Interface antiga, sem diagnóstico, sem comunidade |

Fontes: veja a seção 6.

**Conclusão.** Ninguém combina estas quatro coisas:

- diagnóstico **multiplataforma** (Chess.com + Lichess);
- treino **gerado dos próprios erros**;
- conteúdo **ligado aos vídeos**, com um link por perfil de divulgação;
- tudo **em português**.

Esse é o nosso "fosso".

## 3. Diferenciais da Fortaleza

1. **Raio-X duplo.** Lê Chess.com e Lichess juntos e responde perguntas que nenhum dos dois responde sozinho:
   - "Você perde 62% depois de uma derrota: pare de jogar com *tilt*."
   - "Suas derrotas curtas vêm da Defesa Philidor."
   - "Você converte só metade das posições ganhas."
2. **Seus erros viram puzzles.** O Raio-X profundo roda o Stockfish nas suas partidas, e cada capivarada vira um exercício com link para a partida original. Isso entra na revisão espaçada.
3. **Do vídeo para o tabuleiro em 1 clique.** Cada vídeo ganha um estudo com link e QR Code. O estudo inteiro vai *dentro do link*, então não há servidor nem cadastro. Esse link serve para descrição, story ou comentário fixado. Também dá para incorporar o estudo por iframe em blog ou Notion.
4. **Conteúdo conferido por motor.** Puzzles com solução única, finais e lições estratégicas passam por um verificador automático com Stockfish nativo antes de publicar. Isso evita o "puzzle quebrado" comum em apps amadores.
5. **Estratégia baseada em clássicos.** Capablanca, Nimzowitsch, Réti e Philidor (domínio público) viram lições interativas do tipo "encontre o plano", e o motor julga os planos alternativos.
6. **Finais contra o motor.** Não basta decorar a posição de Lucena: é preciso ganhar dela contra o Stockfish.
7. **Gamificação com personalidade.** Níveis com nomes de peças, ofensiva diária, missões, classificação "Capivarada" e dicas diretas. A plataforma não depende de um personagem, então qualquer perfil pode divulgá-la.
8. **Privacidade e custo quase zero.** O motor roda no aparelho do aluno, então não há custo de servidor por análise. Os dados ficam no navegador até existir conta.

## 4. Decisões técnicas e por quê

| Decisão | Motivo |
|---|---|
| **Stockfish 18 lite single-thread (WASM) num Web Worker** | Roda sem os cabeçalhos COOP/COEP (SharedArrayBuffer), então funciona em qualquer hospedagem estática e em iframe. Chega a profundidade 20+ em segundos. A versão multi-thread fica para quando tivermos domínio próprio com esses cabeçalhos. |
| **Fórmulas de precisão do Lichess** (win% logístico, precisão por lance, média harmônica) | São públicas, bem calibradas e conhecidas pelos alunos. A classificação de lances segue o estilo Chess.com, que o público entende. |
| **Tabuleiro próprio em SVG** (e não o chessground) | O chessground é GPL e acoplado ao Lichess. O nosso aceita arrastar, clique-clique, promoção, setas no formato `[%cal]`/`[%csl]` e animação, num código pequeno e com a marca. |
| **Parser PGN próprio** | Preserva variantes, comentários, NAGs, setas e `[%clk]`, e faz ida e volta sem perdas com estudos do Lichess. |
| **OAuth PKCE do Lichess direto do navegador** | Desde 2025 o explorador de aberturas do Lichess exige autenticação. O PKCE funciona sem *client secret* e sem backend. |
| **API pública do Chess.com + proxy opcional** | A API não exige chave, mas aplica limite de taxa e às vezes falha no CORS. O `server/proxy-worker.js` resolve com cache (mês fechado = 30 dias). |
| **Estado em localStorage + `useSyncExternalStore`** | Dá para testar o produto sem backend. A migração para conta e nuvem está descrita em ARQUITETURA.md. |
| **Estudo comprimido no link (lz-string)** | Compartilhar não depende de banco de dados nem de login. |
| **Conteúdo só de domínio público + autoral** | Evita problemas de direitos autorais com livros modernos. A base de puzzles do Lichess (CC0) é a fonte para escalar a dezenas de milhares de puzzles. |

## 5. Modelo de negócio sugerido

- **Peão (grátis):**
  - Raio-X básico, 3 análises profundas por mês;
  - trilha de táticas, puzzle do dia;
  - estudos públicos dos vídeos.
- **Aluno (R$ 29,90/mês ou R$ 249/ano):**
  - Raio-X profundo ilimitado e "Seus erros" ilimitado;
  - todos os finais e lições, repertório, corrida sem limite;
  - selo no perfil.
- **Turma (R$ 149/mês):**
  - para professores e escolas: painel da turma, lições atribuídas, ranking, relatório de evolução.
- **Funil:**
  - vídeo → link do estudo → treino grátis → Raio-X → plano pago.
  - Cada vídeo vira uma porta de entrada mensurável: cada perfil tem o próprio link (`?canal=`), então dá para medir quantos alunos cada canal e cada vídeo trazem.

## 6. Fontes

- Chess.com, *Published-Data API*: https://www.chess.com/news/view/published-data-api
- Chess.com, fórum sobre erros de CORS nos arquivos mensais: https://www.chess.com/clubs/forum/view/cors-errors-on-monthly-game-archives
- Lichess API (documentação oficial): https://lichess.org/api
- Lichess, "The opening explorer now requires authentication": https://lichess.org/@/thibault/blog/the-opening-explorer-now-requires-authentication/FSWh9Zg3
- Comparativo de "AI chess coaches": https://www.lilachbullock.com/best-ai-chess-coaches/
- Noctie (App Store): https://apps.apple.com/app/id6444289077
- Chessy (App Store): https://apps.apple.com/us/app/-/id6761496636
- Stockfish: https://github.com/official-stockfish/Stockfish · build WASM: https://github.com/nmrugg/stockfish.js
- Base de puzzles do Lichess (CC0): https://database.lichess.org/#puzzles
