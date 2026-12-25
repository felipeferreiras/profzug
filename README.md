# Fortaleza do Xadrez

Plataforma web de **análise e treino de xadrez** independente de canal ou professor: serve para qualquer perfil de divulgação (Instagram, YouTube, TikTok). É um MVP completo que roda 100% no navegador: o Stockfish 18 em WebAssembly fica no computador do aluno, então o MVP não precisa de servidor de análise.

> O nome, a descrição e os canais ficam em `src/config/`: troque ali, sem mexer no resto do código.

## Como rodar

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:5173
npm test           # regras, cotas, ciclos e finais
npm run conteudo   # confere todas as posições publicadas (o build para se houver resposta inválida)
npm run e2e        # fluxos no navegador, depois do build (NAVEGADOR=/caminho/do/chromium usa um já instalado)
npm run build      # gera dist/ (site estático, publica em qualquer hospedagem)
npm run preview    # serve o build em http://localhost:4173
```

O build usa caminhos relativos (`base: './'`): dá para publicar `dist/` em GitHub Pages, Netlify, Cloudflare Pages ou numa subpasta qualquer.

## O que tem no MVP

| Módulo | Destaques |
|---|---|
| **Apresentação** | Proposta, cursos e planos para quem está conhecendo (`#/conhecer`) |
| **Hoje** | Última posição, lado a jogar, próximo exercício, treino do dia, missões e revisões |
| **Progresso** | Acertos de primeira, com dica e soluções consultadas, por curso; XP, níveis, ofensiva e atividade |
| **Raio-X do perfil** | Lê Chess.com + Lichess (APIs públicas). Mostra resultados por cor, ritmo, abertura (nomes em português), como as partidas terminam, apuros no relógio, *tilt* (desempenho depois de derrota), horário, adversários mais fortes e mais fracos, radar de habilidades e um diagnóstico com plano. O **Raio-X profundo** passa o Stockfish nas partidas e transforma cada erro grave em puzzle pessoal. Inclui perfil de demonstração. |
| **Táticas** | Trilha temática com 27 puzzles conferidos pelo motor, Corrida (3 min, 3 vidas), Revisão com repetição espaçada, **Seus erros** (puzzles das suas partidas), puzzle diário do Lichess e estatística por tema. Rating de puzzle estilo Elo. |
| **Estratégia** | Lições "encontre o plano" inspiradas em clássicos de domínio público (Capablanca, Nimzowitsch, Réti, Philidor). Aceita os planos certos e usa o motor como juiz para lances alternativos. |
| **Finais** | Curso em 8 etapas e 47 temas, com demonstração lance a lance, exercícios conferidos por tabela, prova e revisão. E 11 finais essenciais jogados **contra o Stockfish**. |
| **Repertório** | Treino de linhas com repetição espaçada, por cor (tags `[Treino "w"]`/`"b"` no PGN). |
| **Estudos** | Biblioteca de estudos com capítulos, comentários, setas e casas coloridas; editor completo; importação de estudos do Lichess; **compartilhar por link, QR Code, iframe ou PGN**. O estudo inteiro vai dentro do link, sem banco de dados. Modo "praticar" (adivinhe o lance). |
| **Análise** | Tabuleiro com variantes, NAGs, setas (clique direito), Stockfish MultiPV, barra e gráfico de avaliação, **revisão de partida** com precisão no estilo Lichess e classificação dos lances (Brilhante, Ótimo, Melhor… Capivarada, Chance perdida), explorador de aberturas (mestres e Lichess), importação e exportação PGN, "Treinar meus erros". |
| **Canais de divulgação** | Cada perfil divulga um link próprio (`?canal=…`). O app registra de qual canal o aluno veio, destaca na tela inicial o estudo do vídeo daquele canal e gera link e QR por canal em Configurações e no compartilhamento de estudos. |
| **Planos** | Vitrine de assinatura: Peão (grátis), Aluno, Turma (para professores e escolas). |
| **Configurações** | Temas de tabuleiro, som, animação, login com Lichess (OAuth PKCE), proxy do Chess.com, backup e restauração. |

Todo o progresso fica no `localStorage`. Exporte o backup em Configurações.

O que foi pedido, o que existe e o que falta: [docs/BACKLOG.md](docs/BACKLOG.md).

## Marca e canais

- `src/config/brand.ts`: nome, nome curto, linha de apoio, descrição e identificador (`slug`, usado no login do Lichess e nos arquivos exportados). O título da aba e a descrição do `index.html` saem daqui no build.
- `src/config/channels.ts`: um item por perfil de divulgação, com `id` (vai no link), nome, plataforma e, se quiser, o estudo em destaque. Os dois canais que vêm no código são exemplos.
- Link de um canal: `https://seusite/?canal=exemplo-instagram` ou, para abrir direto num estudo, `https://seusite/?canal=exemplo-instagram#/estudos/italiana`.
- No MVP a origem fica só no navegador do aluno. Em produção ela vai para o servidor e o analytics (ver `docs/ARQUITETURA.md`).

## Agentes do projeto

Oito agentes especialistas (pesquisa no GitHub, concorrentes, comunidade, UX/UI, identidade visual, animações, segurança e mapa do site) ficam em `.claude/agents/`. Papéis e regras comuns em [`docs/agentes/README.md`](docs/agentes/README.md).

## Estrutura

```
src/lib/         motor (engine.ts), PGN, revisão, Raio-X (profile.ts), estado/SRS/XP (store.ts), Lichess OAuth, compartilhamento
src/components/  Board (SVG próprio), EvalBar, EvalGraph, MoveTree, PuzzlePlayer, StudyBoard, Explorer, Charts, Coach (dicas do treino), Logo, ChannelLinks
src/pages/       uma página por módulo
src/data/        puzzles.json, endgames.json, lessons.json, studies.ts, openings.ts, demo.ts
public/engine/   Stockfish 18 lite (WASM, single-thread, GPLv3)
tools/           verificadores de conteúdo com Stockfish nativo (python-chess)
server/          proxy-worker.js (Cloudflare Worker com cache para Chess.com e Lichess)
docs/            PESQUISA.md (mercado, concorrentes, diferenciais) e ARQUITETURA.md (produção e roadmap)
```

## Conferir o conteúdo

Todo puzzle, final e lição passa por um Stockfish nativo antes de entrar no app:

```bash
pip install chess && sudo apt install stockfish
python3 tools/verify_puzzles.py tools/puzzles_src.json src/data/puzzles.json
python3 tools/verify_content.py
```

Um puzzle só é aprovado com solução **única**: o melhor lance precisa ser pelo menos 120 cp melhor que o segundo, ou ser mate.

## Créditos e licenças

- **Stockfish 18** (GPLv3): o motor vai como arquivo separado em `public/engine/`, com o texto da licença em `COPYING-stockfish.txt`. Fonte: https://github.com/official-stockfish/Stockfish e https://github.com/nmrugg/stockfish.js
- **Peças cburnett** (GPLv2+), de Colin M.L. Burnett, via Lichess.
- **chess.js** (BSD-2), **lz-string** (MIT), **qrcode** (MIT), **React** (MIT).
- APIs: Chess.com Published-Data API e Lichess API. O puzzle diário vem do Lichess; a base de puzzles do Lichess é CC0.
- Textos das lições: autoria própria, com ideias de clássicos em domínio público.
- Textos: autoria própria.

Como o app distribui o Stockfish (GPLv3), publique o código-fonte do front-end junto com o site, ou mantenha o motor como download separado. Mais detalhes em `docs/ARQUITETURA.md`.
