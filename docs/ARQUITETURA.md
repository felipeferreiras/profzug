# Arquitetura — do MVP à produção

## 1. Hoje: MVP estático (este repositório)

```
Navegador do aluno
 ├─ React 19 + Vite (SPA, roteamento por hash)
 ├─ Web Worker: Stockfish 18 lite WASM (análise, revisão, finais, Raio-X profundo)
 ├─ localStorage: progresso, XP, SRS, estudos, puzzles próprios
 ├─ fetch → api.chess.com (público) ── opcional via proxy-worker (cache)
 ├─ fetch → lichess.org / explorer.lichess.ovh (OAuth PKCE)
 └─ fetch → tablebase.lichess.ovh (só quando o aluno pede para conferir um final; envia só a posição)
```

- **Custo: zero.** Qualquer hospedagem estática serve (Cloudflare Pages, Netlify, GitHub Pages).
- **Limite: sem conta, sem sincronização entre aparelhos, sem painel de turma.** Esses são os pontos da fase 2.

## 1.1 Treinador: a memória do aluno

Cada partida é analisada uma vez e vira um registro permanente. Todos os diagnósticos leem esses registros.

| Arquivo | Papel |
|---|---|
| `src/lib/record.ts` | Analisa a partida (Stockfish, profundidade 10) e guarda, por lance do aluno: perda, fase, tempo, ameaça enfrentada, troca, estrutura e o erro com a linha do motor |
| `src/lib/memory.ts` | Guarda os registros em IndexedDB (`fortaleza` / `partidas`), entra no backup e em "Apagar tudo" |
| `src/lib/coach.ts` | Padrões recorrentes, repertório, ameaças, estruturas, trocas, decisões críticas, comparação e memória de aprendizado. Funções puras, sem motor nem tela |
| `src/lib/calc.ts`, `src/lib/mirror.ts` | Teste de cálculo e adversário que joga como o aluno |
| `src/lib/themes.ts` | Detector de temas com vários rótulos. Conferido contra puzzles etiquetados do Lichess por `tools/validar_temas.ts`; só os temas com mais de 70% de precisão (`RELIABLE`) viram diagnóstico |
| `src/lib/evidence.ts`, `src/lib/stats.ts` | Rótulos de cada erro, denominadores, intervalo de Wilson, tendência, confiança e reamostragem |
| `src/lib/mastery.ts` | Estágios: corrigir, reter, generalizar, transferir. Liga cada padrão aos temas do banco |
| `src/lib/aprendizado.ts` | Desfecho de cada exercício (de primeira, com dica, depois de errar, solução consultada, sem resolver), somado por dia e área em `learn`, e a última posição aberta em `last`. Refazer no fim da sessão não entra na conta |
| `src/components/Session.tsx`, `SessionEnd.tsx` | Sessão com começo e fim, resumo e "Revisar os que precisei de ajuda" |
| `src/lib/movimento.ts`, `src/lib/useSequence.ts` | Ritmo único do tabuleiro (deslize, pausa antes da resposta) e linhas que tocam lance a lance. Com movimento reduzido, pela opção ou pelo aparelho, nada anda sozinho |
| `src/lib/nav.ts` | Seções do menu e a que seção cada endereço pertence |
| `src/lib/srs.ts` | Revisão com FSRS (`ts-fsrs`). Converte itens do agendador antigo; `kept` conta acertos sem ajuda em outro dia |
| `src/lib/plan.ts` | Plano do dia de 15, 20 ou 40 minutos |
| `src/lib/missao.ts` | Missão do dia: até três passos do plano, medidos por exercícios ou tempo ativo, e a bandeira |
| `src/lib/semana.ts`, `src/pages/Prova.tsx` | Tema da semana: quatro missões e uma prova de dez posições; passar dá o selo |
| `src/lib/patentes.ts`, `src/lib/cartao.ts` | Patentes por bandeiras e provas vencidas, cores de tabuleiro que elas liberam e o cartão em imagem |
| `src/lib/finais.ts`, `src/data/finais*.{ts,json}`, `tools/gen_finais.py` | Curso de finais; exercícios gerados e conferidos por tabela (até 7 peças; acima disso, `tools/gen_motor.py` usa o motor) |
| `src/lib/ciclos.ts`, `src/pages/cycles/`, `src/data/armadilhas.json`, `tools/gen_armadilhas.py` | Táticas por ciclos (protocolo Woodpecker): conjunto fixo, prazos 28, 14, 7, 4, 2, 1, 1, descanso, provas com 1/7 do banco reservado. Trocar `banco.json` tira do conjunto as posições que sumirem |
| `src/config/plans.ts`, `src/lib/usage.ts`, `src/components/LimitNote.tsx` | Limites por plano e contagem de uso. `ENFORCE = false` libera o nível Pro durante os testes. No navegador o limite é contornável; custo de servidor precisa ser contado no servidor |
| `src/lib/advantage.ts`, `src/lib/tablebase.ts` | Conversão e salvamento de posições; finais com até 7 peças |
| `src/lib/formations.ts`, `src/lib/habits.ts` | Formações de peões com nome; mapa de casas, relógio e fatos das trocas |
| `src/lib/coverage.ts`, `src/lib/lines.ts` | Cobertura do repertório: o que se joga em cada faixa contra o que o aluno sabe responder. Lance raro e posição com menos de 25 partidas ficam fora da conta |
| `src/data/livro.json` | Contagem de lances de abertura por site e faixa, sem nomes (`tools/gen_livro.ts`) |
| `src/lib/human.ts`, `maia.worker.ts` | Maia-2 no navegador: chance de cada lance por nível, dificuldade e sorteio de lances. Só baixa (cerca de 25 MB) se a pessoa ativar |
| `src/lib/vision.ts`, `src/lib/bank.ts` | Perguntas do laboratório de visão; banco de puzzles |
| `src/data/banco.json` | 2.432 puzzles do Lichess (CC0), equilibrados por tema e faixa de rating. Carregado só quando preciso |
| `src/data/posicoes.json` | Posições calmas, sacrifícios que falham, trocas e ameaças (reais e aparentes), geradas por `tools/posicoes.ts` com o mesmo Stockfish |
| `src/data/referencia.json` | Médias por site, ritmo e faixa de rating (partidas públicas), geradas por `tools/gen_referencia.ts` |

Regras que mantêm os números honestos:

- **As partidas são analisadas da mais recente para a mais antiga**, nunca escolhidas pelo resultado. Escolher derrotas distorceria o antes e depois.
- **Padrão recorrente** exige o mesmo erro em 3 partidas diferentes.
- **"Caiu" ou "aumentou"** exige 10 partidas jogadas depois do treino e uma diferença que o acaso explicaria em menos de 10% das vezes.
- **"Joga como"** só aparece nas métricas que melhoram faixa a faixa na base de referência.
- **Generalizar** exige 8 posições inéditas com 70% de acerto sem dica. **Consolidado** exige também queda clara nas partidas.
- **Confiança** depende das partidas (baixa até 14, média até 39, alta a partir de 40) e é sempre baixa com menos de 5 casos.
- Chess.com e Lichess têm cada um a sua base e nunca entram na mesma conta: as escalas de rating são diferentes.
- Se a análise mudar, aumente `RECORD_V` (os registros antigos são refeitos) e gere de novo a referência.
- Campo novo no registro precisa entrar em `src/lib/sanitize.ts`.

## 1.2 Regras de evidência e regressão

- **Diagnóstico** (`src/lib/evidencia.ts`): toda nota carrega amostra, unidade, fonte e confiança. Sem amostra mínima não há nota, e a habilidade fica fora dos pontos fortes e fracos. O radar mostra "sem dados".
- **Demonstração**: estado próprio (`fortaleza-demo-v1`). Progresso, cotas, ofensiva e histórico não se misturam com os do aluno. Backup, importação e exclusão ficam bloqueados nela.
- **Carga do dia**: `buildPlan` monta um total só. O foco da semana entra nele, um por dia. No descanso integral dos ciclos não há treino nem missões, e a ofensiva se mantém.
- **Ciclos**: cada posição guarda a versão (`sig`). Se ela muda ou sai do banco, `guard` a anula com registro (`out`) em todos os ciclos. `verdicts` separa protocolo concluído, transferência e memória.
- **Provas de táticas**: nada é corrigido antes de confirmar. `gradeLine` corrige a linha inteira e, se ela for curta ou seguir outra defesa, a prova continua pela resposta do banco.
- **Passaporte** (`src/lib/passaporte.ts`): o estado sai de provas separadas. Aula lida nunca vira domínio, e revisão que falha pede reforço só daquela competência.
- **Finais acima de 7 peças** (`tools/gen_motor.py`, tema com `motor`): só entra posição em que todo lance é claramente ganho, empatado ou perdido em duas profundidades. Nunca é apresentado como tabela e não conta para a etapa.
- **Finais**: concluir (prova) e dominar (prova mais alta e execução sem ajuda) são estados diferentes. Os números são escolha do projeto e ficam em `src/lib/finais.ts`. Falha da tabela nunca conta como erro.
- **Conteúdo** (`tools/validar_conteudo.ts`): roda no build e no CI. Resposta ilegal, par incoerente ou posição de prova vazando para o treino param a publicação. `npm run conteudo -- --tudo` grava o relatório por posição, com origem, licença, versão e pendência de revisão humana.
- **Soluções extras** (`tools/conferir_unicos.py`): o Stockfish procura outro primeiro lance equivalente em cada puzzle. O resultado fica em `banco-extra.json`.
- **Testes de navegador** (`tests/e2e`): relógio controlado, sem rede externa, com os cabeçalhos de segurança da hospedagem (`cabecalhos.json`).

## 2. Produção recomendada

| Camada | Escolha | Por quê |
|---|---|---|
| Front-end | Este app (React + Vite), em Cloudflare Pages | Já pronto. Com os cabeçalhos COOP/COEP liberamos o Stockfish **multi-thread** (2–4× mais rápido). |
| API | Node 22 + Fastify (ou Hono) em TypeScript | Mesmo idioma do front. Tipos compartilhados (`GameTree`, `Report`, `OwnPuzzle`). |
| Banco | **PostgreSQL** (Neon ou Supabase) | Tabelas: users, progress (JSONB), studies, own_puzzles, srs_items, reports, classes, class_members, subscriptions. Precisamos de consultas relacionais para turmas e rankings. |
| Autenticação | E-mail mágico + "Entrar com Lichess" (OAuth) + Google | O Lichess já tem PKCE pronto no front. O Chess.com não oferece OAuth público, então o vínculo é pelo nome de usuário, com verificação opcional por código no perfil. |
| Fila | Redis + BullMQ | Para o Raio-X profundo no servidor (alunos com celular fraco), a sincronização noturna de partidas e o envio de e-mail. |
| Workers de análise | Stockfish **nativo** em contêiner (Fly.io ou Hetzner), 1 núcleo por job | É de 10 a 20× mais rápido que o WASM. Guarde o resultado em cache por FEN+profundidade (tabela `evals`, chave = hash da FEN). |
| Puzzles | Importar a **base de puzzles do Lichess** (CC0, ~5 milhões) | Filtrar por popularidade e número de jogadas, mapear os temas para o português e indexar por tema e rating. A trilha atual vira o "currículo da plataforma" por cima dela. |
| Pagamentos | **Stripe**, feito em Modo Teste (ver [CONTAS.md](CONTAS.md)) | O cartão é digitado na página deles. O aviso só manda consultar a assinatura na API. |
| Canais e vídeos | Tabelas `channels` (perfil, plataforma, estudo em destaque) e `videos` (URL, canal, estudo vinculado). O `?canal=` capturado no front (`src/lib/channel.ts`) vai junto no cadastro e nos eventos | Medir quantos alunos cada perfil e cada vídeo trazem e convertem. Os canais saem de `src/config/channels.ts` e passam a ser editados num painel. |
| Observabilidade | Sentry (front e API) + PostHog (funil) | Funil: vídeo → estudo → cadastro → Raio-X → assinatura. |

### Migração do estado local

Feito: ver [CONTAS.md](CONTAS.md). O navegador continua sendo o primeiro lugar em que tudo é gravado; a conta é uma cópia que se atualiza por seções (`src/lib/nuvem.ts`), e dois aparelhos se juntam pela última versão que ambos conheciam (`src/lib/juntar.ts`).

## 3. Roadmap

**Fase 1: MVP (pronto)**
- Raio-X, táticas, estratégia, finais, repertório, estudos com link/QR/iframe, análise com revisão, gamificação.

**Fase 2: contas e dinheiro (4–6 semanas)**
- Login, sincronização, planos com Pix, limites do plano grátis.
- Proxy do Chess.com em produção; importação da base de puzzles do Lichess.
- Página pública de estudo com prévia (Open Graph) para o link ficar bonito no Instagram.

**Fase 3: professor e turma (4 semanas)**
- Painel do professor: criar turma por código, atribuir estudos e lições, ver o Raio-X de cada aluno.
- Ranking semanal e "desafio do vídeo" (puzzle do vídeo com placar).

**Fase 4: inteligência (contínuo)**
- Explicações em linguagem natural dos erros: um LLM recebe as linhas do Stockfish e as características da posição e responde em linguagem simples. O LLM só explica o que o motor provou, nunca inventa lances.
- Adversário "humano" para treinar aberturas: o motor com nível limitado mais a árvore de partidas do Lichess no rating do aluno.
- Treino de cálculo às cegas e visualização.
- App instalável (PWA) com notificação da ofensiva diária.

## 4. Licenças: cuidados

- **Stockfish (GPLv3).** O motor está como arquivo separado (`public/engine/`), junto com a licença. Se o código do front for distribuído junto com ele num único pacote, publique o código-fonte do front (este repositório). Alternativa: mantenha o motor como componente separado, com download e licença próprios. Rodar o Stockfish **no servidor** não obriga a abrir o código da API.
- **Peças cburnett (GPLv2+).** Mantenha o crédito. Para uma identidade 100% própria, encomende um conjunto de peças próprio.
- **Puzzles do Lichess (CC0).** Uso livre. Recomenda-se dar o crédito mesmo assim.
- **Livros.** Use só obras em domínio público (autor morto há mais de 70 anos, como Capablanca, Nimzowitsch, Réti e Philidor) e textos próprios. Livros modernos podem ser **recomendados**, mas não reproduzidos.

## 5. LGPD

- **Base legal:** execução de contrato (conta e assinatura) e consentimento (e-mails de marketing).
- **Dados de terceiros.** As partidas do Chess.com e do Lichess são públicas, mas o Raio-X é feito **a pedido do próprio usuário**. Não ofereça "Raio-X de qualquer pessoa" em massa.
- **Menores de idade** (muitos alunos de xadrez): exija consentimento dos responsáveis no plano Turma e colete o mínimo de dados.
- **Direitos do titular:** exportar dados (já existe: backup) e excluir a conta (implementar na fase 2).
- **Segurança:** tokens do Lichess só no navegador (hoje) ou criptografados no banco (depois). Nunca registre tokens em log.

## 6. Qualidade do conteúdo

Todo conteúdo novo passa pelos verificadores em `tools/`, que usam Stockfish nativo:

- `verify_puzzles.py`:
  - a posição precisa ser válida;
  - cada lance do aluno precisa ser **único** (≥ 120 cp à frente do segundo, ou mate);
  - o ganho final precisa ser real.
- `verify_content.py`:
  - a avaliação do final precisa ser compatível com o objetivo (mate, promover, empatar);
  - os lances aceitos nas lições precisam estar entre os melhores do motor.

Rode os dois no CI antes de cada publicação de conteúdo.

## Modelo de jogadores (Maia-2)

- Origem: pesos oficiais "rapid" do [Maia-2](https://github.com/CSSLab/maia2) (MIT, SHA-256 conferido), convertidos para ONNX e comprimidos em 8 bits: 21 MB em `public/maia/`. Execução com ONNX Runtime Web (MIT), em um worker, com uma thread.
- **Conferência em partidas públicas de 2026, que o modelo não viu** (5.031 posições depois do 5º lance, com 30 s ou mais no relógio quando informado): acerta o lance jogado em 52% e o tem entre os três primeiros em 80%. A versão original faz 53% e 80%. As chances batem com a frequência real (dá 35% e acontece 35%). O resultado é parecido no Chess.com e em blitz.
- **Dificuldade:** soma das chances dos lances que perdem menos de 5 pontos. Crua, é pessimista em posições difíceis. A curva em `calibrate` foi ajustada em 898 posições e conferida em outras 899: a perda logarítmica cai de 0,372 para 0,353 (lance bom) e de 0,202 para 0,190 (erro).
- Limites: treinado sem os 5 primeiros lances de cada lado, então a abertura usa `livro.json` ou fica de fora; 11 faixas, de "até 1100" a "2000 ou mais"; não vê o relógio; não reproduz o estilo pessoal.

## Partidas de mestres

`src/data/mestres.json` sai de `tools/mestres.ts` (Stockfish em profundidade 16, seis candidatos, mais a estimativa do Maia-2). Entram só lances e cabeçalho; comentários de terceiros ficam de fora. As partidas de 1972 em diante vieram da base de mestres do Lichess. Os momentos marcados são os lances que custam menos de 8 pontos e que são sacrifício, único bom ou difíceis de achar.

O desafio da semana sorteia do banco com semente igual para todos (semana ISO em UTC e divisão). Mudar `banco.json` no meio da semana troca o desafio em andamento.
