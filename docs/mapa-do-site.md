# Mapa do site: Fortaleza do Xadrez

> Revisão de **2026-12-24**, feita pelo agente `arquiteto-mapa-site` a partir do código da branch `claude/mvp-fortaleza`, com navegação no build (`vite preview`) para confirmar o comportamento.
> Este documento é a referência dos outros agentes: antes de propor uma página ou um fluxo, confira aqui onde ele entra.

## Sumário

1. [Como o roteamento funciona](#1-como-o-roteamento-funciona)
2. [Rotas e subrotas](#2-rotas-e-subrotas)
3. [Árvore de navegação](#3-árvore-de-navegação)
4. [Jornadas](#4-jornadas)
5. [Dados por página](#5-dados-por-página)
6. [Funil e eventos](#6-funil-e-eventos)
7. [Lacunas](#7-lacunas)
8. [Roadmap de páginas](#8-roadmap-de-páginas)

---

## 1. Como o roteamento funciona

- **Roteador por hash** (`src/lib/router.ts`): `useRoute()` lê `location.hash`, tira o `#/` e quebra por `/`. Hash vazio vira `inicio`. Cada troca de hash rola a página para o topo.
- **Despacho** (`src/App.tsx`): um `switch` no primeiro segmento escolhe a página e repassa o resto (`args`) para ela. Cada página trata os próprios subcaminhos.
- **Rota desconhecida** cai na tela inicial (`default: <Home />`), sem aviso e sem item ativo no menu.
- **`#/embed/...`** é tratado antes do layout: renderiza só o visualizador, sem menu.
- **`estudo` e `estudos`** caem na mesma página (`Studies`). O menu marca "Estudos" como ativo nos dois casos.
- **Parâmetros na query string**, lidos uma vez ao abrir o app (`useEffect` do `App`):
  - `?canal=<id>`: `captureChannel()` (`src/lib/channel.ts`) valida o id (`[a-z0-9-]{1,40}`), grava a origem e **apaga o parâmetro** da barra de endereço com `history.replaceState`;
  - `?code=&state=`: `handleLichessCallback()` (`src/lib/lichessAuth.ts`) termina o login OAuth do Lichess e volta para o hash salvo antes do login (padrão `#/config`).
- `ensureMissions()` sorteia as três missões do dia na primeira abertura de cada dia.

---

## 2. Rotas e subrotas

**32 rotas** (contando subrotas e variações com parâmetro), mais 2 entradas por query string. Arquivos em `src/pages/`, salvo indicação.

### 2.1 Comece aqui

| Rota | Arquivo | Objetivo | Chega-se por | Vai para |
|---|---|---|---|---|
| `#/conhecer` | `Vitrine.tsx` | Apresentação: abertura em 3D que vira tabuleiro jogável (mate em três), três cursos, como funciona e planos. Cabeçalho próprio, sem menu do aluno | Primeira visita; Conta | `#/hoje`, `#/planos`, cursos |
| `#/hoje` | `Hoje.tsx` | Área do aluno: última posição, quem joga, "Continuar", próximo exercício, treino do dia, ofensiva, revisões, missões, focos da semana | Menu; logo | Treinos |
| `#/inicio` (também `#/` e vazio) | `App.tsx` | Mostra a apresentação para quem nunca treinou e Hoje para quem já treinou (`started` em `lib/aprendizado.ts`) | Endereço do site | Conforme o caso |
| `#/treinos` | `Treinos.tsx` | Os três cursos, com onde cada um parou, e os outros treinos | Menu | Cursos |
| `#/progresso` | `Progresso.tsx` | Acertos de primeira, com dica e soluções consultadas, por curso e período; nível, ofensiva, atividade | Menu | Passaporte, relatório, comparação, temas |
| `#/conta` | `Conta.tsx` | Planos, configurações e apresentação | Botão "Conta" no celular; quadro do nível no computador | `#/planos`, `#/config` |
| `#/perfil` | `Profile.tsx` | Raio-X: baixa as partidas mais recentes do Chess.com e do Lichess (15, 100 ou 300 conforme o plano, com escolha de ritmo no Pro), gera relatório, diagnóstico, plano de treino; Raio-X profundo (Stockfish em 10 ou 40 partidas, guardadas para o Treinador) transforma erros em puzzles | Menu; botões "Fazer meu Raio-X" e "Começar Raio-X" da Home; "Ir para o Raio-X" em `#/taticas/erros` | Itens do plano (`#/estudos`, `#/taticas`, `#/taticas/corrida`, `#/estrategia`, `#/finais`, `#/taticas/erros`, `#/perfil`); "treinar" → `#/taticas/erros`; "estudar" de cada abertura → `#/estudos`; "Analisar" de cada partida → `#/analise/sessao/:cor` |
| `#/perfil/abertura/:cor/:familia` | `OpeningFocus.tsx` | Uma abertura do aluno: partidas, primeiro desvio que se repete (ou primeiro erro da linha, achado pelo motor) e treino da posição | Plano e tabela de aberturas do Raio-X | Revisão, repertório, análise |
| `#/treinador` | `Trainer.tsx` | Memória do aluno: erros recorrentes e efeito do treino. Início: plano do dia. Diagnóstico: `/erros`, `/ameacas`, `/nivel`, `/criticos`, `/vantagens`, `/finais`, `/trocas`, `/estruturas`, `/habitos`. Preparação: `/repertorio`, `/adversario`, `/calculo`, `/diario`, `/espelho` (contra mim ou contra um nível). Progresso: `/passaporte` (estado, provas e próximo passo de cada competência; abre sem partidas), `/relatorio`, `/comparar`. E `/padrao/:id`, `/treinar/:id`, `/treinar/:id/novas`, `/jogar/:partida/:lance` | Menu "Treinador" | `#/perfil`, `#/analise/fen/:fen`, `#/analise/sessao/:cor`, rotas de treino de cada padrão |

### 2.2 Treinar

| Rota | Arquivo | Objetivo | Chega-se por | Vai para |
|---|---|---|---|---|
| `#/laboratorio` | `Lab.tsx` | Treinos de percepção e decisão: `/real` (posições misturadas), `/visao/:exercicio`, `/profilaxia`, `/sacrificios`, `/trocas`, `/intuicao`, `/mestres` (e `/mestres/partida/:lado/:pgn`), `/competencias`, `/desafio` (e `/desafio/:semana/:divisao/:resultado`) | Menu; Home; plano do dia | `#/analise/fen/:fen`, `#/treinador`, `#/taticas/revisao` |
| `#/taticas` = `#/taticas/trilha` | `Tactics.tsx` (`Trail`) | Trilha com mais de 2.400 puzzles e filtro por tema, escolhidos perto do rating do aluno | Menu; menu do celular; "Treinar táticas" e trilha da Home; plano do Raio-X | Abas da página; "Analisar posição" (`PuzzlePlayer`) → `#/analise/fen/:fen` |
| `#/taticas/tema/:tema` | `Tactics.tsx` (`Trail`) | Trilha já filtrada por um tema | Ideias táticas; erros por tema dos ciclos | Igual à trilha |
| `#/taticas/ciclos` | `cycles/Cycles.tsx` | Táticas por ciclos: prova de entrada, montagem do conjunto, painel do ciclo, descanso, resultados. `/treino`, `/entrada`, `/final`, `/lembrar`, `/novo` (um mês depois), `/ideias` | Aba; plano do dia | Trilha por tema; `#/analise/fen/:fen`; `#/planos` |
| `#/taticas/p/:id` | `Tactics.tsx` (`Trail`) | Abre a trilha num puzzle específico | Puzzle do dia da Home | Igual à trilha. Id inexistente abre outro puzzle sem aviso |
| `#/taticas/penduradas` | `Hanging.tsx` | Rodada de 8 posições: marcar as peças que podem ser capturadas com lucro, dos dois lados. Três níveis; até 2 posições vêm das partidas do aluno | Aba; "Treinar peças penduradas" na explicação do erro da Análise | "Outra rodada"; trilha; "Analisar posição" → `#/analise/fen/:fen` |
| `#/taticas/corrida` | `Tactics.tsx` (`Rush`) | Corrida: 3 min, 3 vidas, recorde pessoal | Aba; plano do Raio-X ("Relógio") | Aba seguinte; nada mais |
| `#/taticas/revisao` | `Tactics.tsx` (`Review`) | Revisão espaçada dos puzzles da trilha que vencem hoje | Só a aba | Próxima revisão; nada mais |
| `#/taticas/erros` | `Tactics.tsx` (`Own`) | "Seus erros": posições das partidas do aluno (Raio-X profundo e "Treinar meus erros" da Análise) | Aba; "treinar" do Raio-X profundo; plano do Raio-X | "ver partida original" (site externo); vazio → `#/perfil` |
| `#/taticas/diario` | `Tactics.tsx` (`Daily`) | Puzzle diário do Lichess (API pública) | Só a aba | "abrir no Lichess" (externo) |
| `#/taticas/temas` | `Tactics.tsx` (`ThemeStats`) | Acerto por tema, rating, tentativas, recorde da corrida | Só a aba | Nenhum link: o conselho "filtre a trilha por esse tema" não tem botão |
| `#/estrategia` | `Strategy.tsx` | Lista de lições "encontre o plano" | Menu (só no computador); trilha da Home; plano do Raio-X ("Meio-jogo") | `#/estrategia/:id` |
| `#/estrategia/:id` | `Strategy.tsx` (`LessonView`) | Lição em passos; o Stockfish julga lances fora da lista | Card da lista | "← Estratégia". Ao concluir não oferece a próxima lição |
| `#/finais` | `Endgames.tsx` + `finals/Course.tsx` | Curso em 8 etapas por nível, de baixo para cima: o topo diz o que fazer agora (tema, prova da etapa, revisão ou pausa). Abaixo, fluxo, ideias, finais por prazer e as 11 posições clássicas | Menu; trilha da Home; plano do dia; plano do Raio-X ("Finais") | `#/finais/tema/:id`, `#/finais/etapa/:id`, `#/finais/:id` |
| `#/finais/tema/:id` | `finals/Course.tsx` | Ideia do tema (regras e exemplo). `/treino`, `/detalhe` (pares de posições quase iguais), `/jogar` (contra a tabela), `/prova`, `/revisao` | Card da lista; plano do dia; Seus finais | `#/finais` |
| `#/finais/etapa/:id` | `finals/Step.tsx` | Resumo da etapa e prova de 10 posições misturadas, 8 para fechar | Topo de Finais; plano do dia | Tema que faltou; táticas |
| `#/finais/fluxo/:id`, `#/finais/prazer/:id` | `finals/Step.tsx` | Da posição conhecida à complexa; estudos clássicos sem prova | Fim de Finais | Próximo da lista |
| `#/finais/misturado` | `finals/Course.tsx` (`Mixed`) | 8 posições sem dizer o tema | Topo de Finais | Rever o tema errado |
| `#/finais/:id` | `Endgames.tsx` (`Trainer`) | Jogar o final contra o Stockfish, com objetivo, limite de lances, desfazer e ideias-chave | Card da lista | "← Finais"; "Analisar" → `#/analise/fen/:fen`. Ao vencer não oferece o próximo final |
| `#/aberturas` | `Repertoire.tsx` | Linhas de repertório (capítulos com `[Treino "w"/"b"]` dos estudos da biblioteca e **todos** os estudos próprios) com estado da revisão espaçada | Menu (só no computador); trilha da Home | `#/aberturas/:id` |
| `#/aberturas/:id` | `Repertoire.tsx` (`Drill`) | Treino lance a lance da linha principal | Card da lista | "← Repertório"; ao terminar, "Ver estudo comentado" → `#/estudos/:id` |

### 2.3 Estudar

| Rota | Arquivo | Objetivo | Chega-se por | Vai para |
|---|---|---|---|---|
| `#/estudos` | `Studies.tsx` (`Library`) | Biblioteca (7 estudos semente + os do aluno), busca, importação do Lichess | Menu; menu do celular; Home; plano e tabela de aberturas do Raio-X; "← Estudos"; id de estudo inexistente | `#/estudos/:id`, `#/estudos/novo`; importar → `#/estudos/:novoId` |
| `#/estudos/:id` e `#/estudos/:id/:capitulo` | `Studies.tsx` (`Viewer`) + `components/StudyBoard.tsx` | Ler o estudo: capítulos, comentários, setas, motor opcional, modo "Praticar esta linha"; painel "Compartilhar no vídeo" (link por canal, QR, iframe, PGN) | Biblioteca; destaque da Home; link de canal com hash; "Ver estudo comentado" do repertório; também `#/estudo/:id` | "Ver o vídeo" (externo, só se o estudo tiver `video`); "Editar" (próprio) → `#/estudos/editar/:id`; "Copiar e editar" (semente) → `#/estudos/editar/:novoId`. O parâmetro `:capitulo` funciona, mas nada no app gera esse link |
| `#/estudos/novo` | `Studies.tsx` (`Editor`) | Criar estudo: título, link do vídeo, tags, capítulos, lances, comentários, setas, colar PGN ou FEN | "＋ Criar estudo" da biblioteca | Salvar → `#/estudos/:id`; Cancelar → `#/estudos` |
| `#/estudos/editar/:id` | `Studies.tsx` (`Editor`) | Editar ou apagar um estudo próprio. Id inexistente abre um editor vazio | "Editar"; "Copiar e editar" | Salvar → `#/estudos/:id`; Apagar → `#/estudos` |
| `#/estudo/x/:lz` (também `#/estudos/x/:lz`) | `Studies.tsx` (`Viewer`) | Estudo compartilhado: o PGN inteiro vai comprimido (lz-string) no link, sem servidor | Link ou QR do painel de compartilhar; "Abrir na Fortaleza" do embed | "Copiar e editar" → editor. Código inválido mostra só "Link de estudo inválido.", sem menu de saída na página |
| `#/analise` | `Analysis.tsx` | Tabuleiro livre com variantes, NAGs, setas, Stockfish MultiPV, explorador (exige Lichess), importar e exportar PGN e FEN, revisão da partida com precisão e classificação dos lances, "Treinar meus erros" | Menu; menu do celular; trilha da Home | "Treinar meus erros" grava em "Seus erros", mas não leva até lá; "Link da análise" copia `#/analise/pgn/:lz`; "Abrir no Lichess" (externo) |
| `#/analise/fen/:fen[/:cor]` | `Analysis.tsx` | Abrir uma posição | "Analisar posição" do puzzle; "Analisar" do final | Igual à análise |
| `#/analise/pgn/:lz[/:cor]` | `Analysis.tsx` | Abrir uma partida compartilhada por link | "Link da análise" | Igual. Código inválido abre tabuleiro vazio, sem aviso |
| `#/analise/sessao/:cor` | `Analysis.tsx` | Abrir uma partida do Raio-X (PGN passado por `sessionStorage['fx-analise']`) | "Analisar" na tabela de partidas do Raio-X | Igual. O link não funciona fora da aba em que foi criado |

### 2.4 Conta

| Rota | Arquivo | Objetivo | Chega-se por | Vai para |
|---|---|---|---|---|
| `#/planos` | `Plans.tsx` | Grátis, Aluno e Pro com os limites de `src/config/plans.ts`, simulação dos limites neste aparelho e uso atual | Menu; aviso de limite | `#/perfil`, treinos |
| `#/config` | `Settings.tsx` + `components/ChannelLinks.tsx` | Nome, tema do tabuleiro, coordenadas, som, animação; login e logout do Lichess; proxy do Chess.com; links e QR por canal; backup; apagar tudo; créditos | **Só pelo menu lateral** e pelo "créditos" do rodapé dele (não existe no celular); retorno do OAuth do Lichess | Login do Lichess (externo) |

### 2.5 Fora do layout

| Rota | Arquivo | Objetivo | Chega-se por | Vai para |
|---|---|---|---|---|
| `#/embed/:lz` | `Embed.tsx` | Visualizador mínimo para `<iframe>` em sites e blogs (só o 1º capítulo) | Código "Copiar &lt;iframe&gt;" do painel de compartilhar | "Abrir na Fortaleza ↗" → `#/estudo/x/:lz` em nova aba, **sem `?canal=`** |

### 2.6 Entradas por query string

| Entrada | Tratada em | Efeito |
|---|---|---|
| `?canal=<id>` (com ou sem hash, por exemplo `?canal=exemplo-instagram#/estudos/italiana`) | `lib/channel.ts` → `captureChannel()` | Grava `origin.first` (só na primeira vez), `origin.last` e soma `origin.visits[id]`. Se o canal existir em `config/channels.ts` e tiver `featuredStudy`, a Home troca "Estudo em destaque" por "Estudo do vídeo". Id não cadastrado é gravado, mas não muda nada na tela |
| `?code=&state=` | `lib/lichessAuth.ts` → `handleLichessCallback()` | Troca o código pelo token, grava `settings.lichessToken`, preenche `profile.lichess` se vazio e volta ao hash de antes do login |

---

## 3. Árvore de navegação

### 3.1 Menu pela intenção do aluno

As mesmas cinco seções aparecem no menu lateral (computador) e na barra inferior (celular, até 820 px). A regra que diz a que seção cada endereço pertence está em `src/lib/nav.ts`. Os endereços antigos continuam valendo.

```mermaid
flowchart LR
  A["Hoje: hoje"]
  B["Treinos: treinos"] --> B1["Táticas"] & B2["Finais"] & B3["Repertório"] & B4["Estratégia"] & B5["Laboratório"] & B6["Preparação: treinador/repertorio"]
  C["Análise: analise"] --> C1["Tabuleiro"] & C2["Raio-X: perfil"] & C3["Diagnóstico: treinador/erros"]
  D["Estudos: estudos"]
  E["Progresso: progresso"] --> E1["Passaporte"] & E2["Semana"] & E3["Comparação"]
  F["Conta: conta"] --> F1["Planos"] & F2["Configurações"]
```

### 3.2 Links internos entre páginas

No desenho, HOME é a tela inicial de antes da separação: leia como `#/hoje`.

```mermaid
flowchart TD
  CANAL(["Link de canal ?canal=id"]) --> HOME
  CANAL --> EST_ID
  HOME["inicio - Home"] -->|"Fazer meu Raio-X"| PERFIL["perfil - Raio-X"]
  HOME -->|"Treinar táticas"| TAT["taticas - Trilha"]
  HOME -->|"Puzzle do dia"| TATP["taticas/p/:id"]
  HOME -->|"Estudo do vídeo ou em destaque"| EST_ID["estudos/:id - Viewer"]
  HOME -->|"Ver todos"| EST["estudos - Biblioteca"]
  HOME -->|"Trilhas"| ESTR["estrategia"]
  HOME -->|"Trilhas"| FIN["finais"]
  HOME -->|"Trilhas"| REP["aberturas"]
  HOME -->|"Trilhas"| AN["analise"]
  HOME -->|"Plano da semana"| PLANO{{"rotas do plano"}}

  PERFIL -->|"Plano de treino"| PLANO
  PLANO --> EST
  PLANO --> TAT
  PLANO --> TATC["taticas/corrida"]
  PLANO --> ESTR
  PLANO --> FIN
  PLANO --> TATE["taticas/erros"]
  PERFIL -->|"treinar"| TATE
  PERFIL -->|"estudar abertura"| EST
  PERFIL -->|"Analisar partida"| ANS["analise/sessao/:cor"]

  TAT --- TATC
  TAT --- TATR["taticas/revisao"]
  TAT --- TATE
  TAT --- TATD["taticas/diario"]
  TAT --- TATT["taticas/temas"]
  TATE -->|"vazio: Ir para o Raio-X"| PERFIL
  TAT -->|"Analisar posição"| ANF["analise/fen/:fen"]

  ESTR --> ESTR_ID["estrategia/:id"]
  ESTR_ID -->|"voltar"| ESTR
  FIN --> FIN_ID["finais/:id"]
  FIN_ID -->|"Analisar"| ANF
  REP --> REP_ID["aberturas/:id"]
  REP_ID -->|"Ver estudo comentado"| EST_ID

  EST --> EST_ID
  EST -->|"Criar estudo"| NOVO["estudos/novo"]
  EST -->|"Importar do Lichess"| EST_ID
  EST_ID -->|"Editar ou Copiar e editar"| EDIT["estudos/editar/:id"]
  NOVO -->|"Salvar"| EST_ID
  EDIT -->|"Salvar"| EST_ID
  EST_ID -->|"Compartilhar"| LINKX["estudo/x/:lz"]
  EST_ID -->|"Copiar iframe"| EMB["embed/:lz"]
  EMB -->|"Abrir na Fortaleza, sem canal"| LINKX
  LINKX -->|"Copiar e editar"| EDIT

  AN -->|"Link da análise"| ANP["analise/pgn/:lz"]
  AN -.->|"Treinar meus erros grava, mas não navega"| TATE

  PLANOS["planos"]:::orfa
  CONFIG["config"]:::orfa
  classDef orfa fill:#5a2a2a,stroke:#e5484d,color:#fff
```

Em vermelho: páginas que não recebem nenhum link de dentro das páginas, só do menu lateral.

---

## 4. Jornadas

### 4.1 Primeiro acesso por link de canal (`?canal=`)

```mermaid
sequenceDiagram
  actor A as Aluno
  participant V as Vídeo ou bio do perfil
  participant App as App.tsx
  participant C as lib/channel.ts
  participant S as store - localStorage
  participant H as Home
  V->>A: link /?canal=exemplo-youtube
  A->>App: abre o link
  App->>C: captureChannel
  C->>C: valida o id e apaga ?canal= da barra
  C->>S: origin.first, origin.last, visits++
  App->>H: rota vazia vira inicio
  H->>C: lastChannel
  alt canal cadastrado com featuredStudy
    H-->>A: card Estudo do vídeo
  else canal não cadastrado
    H-->>A: card Estudo em destaque genérico, sem aviso
  end
  Note over A,H: Atrito 1 - a Home não diz que ele veio do vídeo nem dá boas-vindas
  Note over A,H: Atrito 2 - o estudo semente não tem link do vídeo, então não há volta ao vídeo
  A->>H: clica Abrir estudo ou Fazer meu Raio-X
```

### 4.2 Aluno que quer o Raio-X

```mermaid
flowchart TD
  A1["Home: Fazer meu Raio-X"] --> A2["perfil: digita usuário Chess.com e ou Lichess"]
  A2 --> A3{"Baixou partidas?"}
  A3 -->|"não: CORS ou limite"| A4["Erro e dica de proxy em Configurações"]
  A4 -.->|"atrito: no celular não há caminho para config"| A2
  A3 -->|"sim"| A5["Relatório: ratings, radar, diagnóstico, plano"]
  A2 -->|"sem conta"| A6["Ver perfil de demonstração"] --> A5
  A5 --> A7["Raio-X profundo: 6 ou 15 partidas no Stockfish"]
  A7 --> A8["Erros viram puzzles em Seus erros"]
  A8 --> A9["taticas/erros"]
  A5 --> A10["Plano de treino"]
  A10 -->|"Conserte a abertura X"| A11["estudos: biblioteca genérica, não a abertura X"]
  A10 -->|"Regra das duas derrotas"| A2
  A5 --> A12["Analisar partida"] --> A13["analise/sessao: revisar partida"]
  A13 --> A14["Treinar meus erros: grava, sem navegar"]
  A5 --> A15["Home passa a mostrar o plano da semana"]
```

Pontos de atrito: o Raio-X profundo leva minutos e não pode ser deixado em segundo plano (trocar de página interrompe o progresso visível); o link de cada item do plano é genérico; não há convite para criar conta ou guardar o relatório além deste navegador.

### 4.3 Aluno que veio pelo estudo de um vídeo

```mermaid
sequenceDiagram
  actor A as Aluno
  participant Q as QR ou link no vídeo
  participant St as Studies - Viewer
  participant SB as StudyBoard
  participant S as store
  Q->>A: link com ?canal=X para estudos/italiana ou estudo/x/lz
  A->>St: abre direto no estudo
  St->>S: origin.last = X, studyProgress, +10 XP, missão study
  St-->>A: capítulos, comentários e setas
  A->>SB: Praticar esta linha
  SB-->>A: adivinhe o lance, placar de acertos
  Note over A,St: Atrito 1 - ao terminar, não há próximo passo: treinar no repertório, Raio-X ou outro estudo
  Note over A,St: Atrito 2 - o aluno vê o painel Compartilhar no vídeo do criador, com o canal pré-escolhido
  Note over A,St: Atrito 3 - no estudo por link lz, o progresso é gravado na chave x, a mesma para todos os estudos compartilhados
  A->>St: Copiar e editar ou menu
```

### 4.4 Treino diário: missões, ofensiva e revisão espaçada

```mermaid
flowchart TD
  D0["Abre o app no dia"] --> D1["ensureMissions: 3 missões sorteadas pelo dia"]
  D1 --> D2["Home: ofensiva, missões, revisões para hoje"]
  D2 -->|"KPI revisões não é clicável"| D3["procura onde revisar"]
  D3 --> D4["taticas/revisao: só puzzles da trilha"]
  D3 --> D5["aberturas: cards com Revisar hoje"]
  D3 -.->|"itens own: entram na conta da Home, mas não na aba Revisão"| D6["taticas/erros: percorre em ordem, sem fila de vencidos"]
  D2 --> D7{"Missão"}
  D7 -->|"puzzles"| D8["taticas"]
  D7 -->|"review"| D9["analise: Revisar partida ou Raio-X profundo"]
  D7 -->|"endgame"| D10["finais/:id"]
  D7 -->|"lesson"| D11["estrategia/:id"]
  D7 -->|"study"| D12["abrir qualquer estudo"]
  D8 & D9 & D10 & D11 & D12 --> D13["gainXp: XP, ofensiva, progresso da missão"]
  D13 --> D14["toast de XP; volta manual para a Home"]
```

Pontos de atrito: as missões da Home não são links; o número de revisões soma três filas diferentes (trilha, seus erros, repertório) que ficam em três lugares; o puzzle diário do Lichess não conta para rating nem para revisão; nada avisa o aluno a voltar amanhã fora do app (sem PWA ou notificação).

### 4.5 Criador que monta e compartilha um estudo

```mermaid
sequenceDiagram
  actor P as Criador
  participant L as estudos - Biblioteca
  participant E as estudos/novo - Editor
  participant V as estudos/:id - Viewer
  participant SP as SharePanel
  participant Cfg as config - ChannelLinks
  P->>L: Criar estudo
  L->>E: título, link do vídeo, tags
  E->>E: lances, comentários, setas, capítulos, colar PGN ou FEN
  E->>V: Salvar grava em state.studies
  V->>SP: escolhe o canal de divulgação
  SP-->>P: link com ?canal= e PGN comprimido, QR em PNG, iframe, PGN para Lichess
  P->>Cfg: opcional - link e QR do perfil, sem estudo
  Note over P,SP: Atrito 1 - o estudo só existe neste navegador, sem backup automático
  Note over P,SP: Atrito 2 - estudos longos geram links e QR enormes
  Note over P,SP: Atrito 3 - não há como saber quantos alunos abriram o link
  Note over P,Cfg: Atrito 4 - os canais vêm do código em config/channels.ts, sem tela para cadastrar
```

---

## 5. Dados por página

Estado único `State` em `src/lib/store.ts`, salvo em `localStorage['fortaleza-v1']` (lê também a chave antiga `zug-fortaleza-v1`). `gainXp` grava `xp`, `activity`, `streak` e o progresso de `missions`.

| Página | Lê do estado | Grava no estado | Fora do app | De `src/config` e `src/data` |
|---|---|---|---|---|
| `App` (layout) | `xp`, `streak` | `missions` (`ensureMissions`), `origin` (`captureChannel`), `settings.lichessToken` e `profile.lichess` (callback OAuth) | `lichess.org/api/token`, `/api/account` | `BRAND` (nome, linha de apoio) |
| Home | tudo: `name`, `xp`, `streak`, `activity`, `missions`, `puzzle`, `srs`, `repertoire`, `profile.report.plan`, `origin.last` | nada | nada | `CHANNELS` (via `lastChannel`), `puzzles.json`, `STUDIES` |
| Raio-X (`perfil`) | `profile` | `profile` (usuários, `report`, `scannedAt`), `own` (até 120), XP 40 e 60, missão `review` | `api.chess.com` (ou o proxy em `settings.proxy`), `lichess.org/api/games/user`, perfil do Lichess; Stockfish local; `sessionStorage['fx-analise']` | `demo.ts`, `openings.ts` (nomes em português) |
| Táticas: trilha, `p/:id`, revisão | `puzzle`, `srs` | `puzzle` (rating Elo, tentativas, temas, vistos), `srs[id]`, XP, missão `puzzles` | nada | `puzzles.json`, `THEMES` |
| Táticas: corrida | `puzzle.best.rush` | `puzzle.best.rush`, XP | nada | `puzzles.json` |
| Táticas: ciclos | `ciclos`, `puzzle.seen`, `settings.plan` | `ciclos` (conjunto, ciclos, provas), XP | Stockfish local (só em "Por que não?") | `banco.json`, `armadilhas.json`, `motivos.ts` |
| Táticas: seus erros | `own` | `srs['own:'+id]`, XP | link da partida original | nada |
| Táticas: diário | nada | XP 15 (não grava rating nem srs) | `lichess.org/api/puzzle/daily` | nada |
| Táticas: temas | `puzzle` | nada | nada | `THEMES` |
| Estratégia | `lessons` | `lessons[id]`, XP, missão `lesson` | Stockfish local | `lessons.json` |
| Curso de finais | `finals`, `finalsCourse`, `usage` | `finals[tema]`, `finalsCourse` (nível, provas de etapa), `usage`, XP, missão `endgame` | Tabela do Lichess (só ao jogar); Stockfish se ela falhar | `finais.json`, `finais-pares.json`, `finais-temas.ts`, `finais-tabela.json` |
| Finais | `endgames` | `endgames[id]`, XP, missão `endgame` | Stockfish local | `endgames.json` |
| Repertório | `studies`, `repertoire` | `repertoire[id]`, XP, missão `study` | nada | `STUDIES` (capítulos com `[Treino]`) |
| Estudos: biblioteca | `studies` | `studies` (importação) | `lichess.org/api/study/...pgn` (com token, se houver) | `STUDIES` |
| Estudos: viewer e link `x` | `studies` | `studyProgress[id]` (ou `['x']`), XP 10, missão `study`; "Copiar e editar" grava em `studies` | link do vídeo (externo); `navigator.clipboard` | `STUDIES`, `CHANNELS` (seletor de canal) |
| Estudos: editor | `studies` | `studies` (criar, salvar, apagar) | nada | nada |
| Análise | `settings` (explorador) | `own` ("Treinar meus erros"), XP 30, missão `review` | Stockfish local; `explorer.lichess.ovh` (exige token); `sessionStorage['fx-analise']`; "Abrir no Lichess" | nada |
| Planos | nada | nada | nada | textos fixos no arquivo |
| Configurações | `name`, `settings`, `profile.lichess`, `origin` | `name`, `settings.*`, `settings.proxy`, backup importado, `resetAll` | login e logout do Lichess | `BRAND.slug` (nome do backup), `CHANNELS`, `PLATFORM_PT` |
| Embed | nada | nada | nada | `BRAND.name` |

---

## 6. Funil e eventos

```mermaid
flowchart LR
  F1["Canal: vídeo ou bio"] --> F2{"Entrada"}
  F2 -->|"link do estudo"| F3a["Estudo aberto"]
  F2 -->|"link do perfil"| F3b["Home"]
  F3a --> F4["Raio-X feito"]
  F3b --> F4
  F4 --> F5["Primeiro treino"]
  F5 --> F6["Retorno em D1 e D7"]
  F6 --> F7["Cadastro"]
  F7 --> F8["Plano pago"]
```

Hoje não há medição: a origem só fica no navegador do aluno (`state.origin`). Quando houver backend e analytics (PostHog, conforme `docs/ARQUITETURA.md`), medir estes eventos, sempre com `canal_first`, `canal_last` e `study_id` quando houver:

| Etapa | Evento | Onde disparar no código | Propriedades |
|---|---|---|---|
| Canal | `canal_capturado` | `captureChannel()` | `canal`, `cadastrado` (sim ou não), `primeira_vez`, `rota_inicial` |
| Entrada | `home_vista`, `estudo_aberto` | `Home`, `Viewer` | `origem` (`seed`, `proprio`, `link_x`, `embed`), `capitulo` |
| Estudo | `estudo_praticado`, `estudo_concluido`, `video_clicado` | `StudyBoard.startPractice`, fim da linha, botão "Ver o vídeo" | acertos, total |
| Raio-X | `raiox_iniciado`, `raiox_concluido`, `raiox_falhou`, `raiox_demo`, `raiox_profundo_concluido` | `Profile.run`, `deepScan` | sites, nº de partidas, motivo da falha, nº de erros que viraram puzzles |
| Plano | `plano_item_clicado` | links do plano em `Profile` e `Home` | título, rota |
| Treino | `puzzle_resolvido`, `corrida_fim`, `final_concluido`, `licao_concluida`, `linha_repertorio_concluida`, `partida_revisada` | `record`, `Rush`, `Endgames.win`, `Strategy.nextStep`, `Drill.finish`, `Analysis.runReview` | tema, rating, acerto, uso de dica |
| Hábito | `missao_concluida`, `ofensiva_atualizada` | `gainXp` | dias de ofensiva, tipo de missão |
| Retorno | `sessao_iniciada` | `App` | dias desde a última visita |
| Criador | `estudo_criado`, `estudo_compartilhado` (link, QR, iframe, PGN), `estudo_importado_lichess` | `Editor.save`, `SharePanel`, `Library.importLichess` | canal escolhido, nº de capítulos, tamanho do link |
| Conta | `cadastro_iniciado`, `cadastro_concluido` | fase 2 | método (e-mail, Lichess, Google) |
| Receita | `planos_vista`, `assinatura_iniciada`, `assinatura_ativa`, `assinatura_cancelada` | `Plans`, webhooks de pagamento | plano, meio (Pix, cartão), cupom |

---

## 7. Lacunas

Confirmadas no código e, quando marcado com (nav), no navegador.

### 7.1 Páginas órfãs e ações escondidas

1. **Planos e Configurações não existem no celular** (nav). O menu lateral some abaixo de 820 px e nenhuma página liga para `#/planos` ou `#/config`. No celular não há como assinar, conectar o Lichess, configurar o proxy, fazer backup nem pegar o link do canal.
2. **Estratégia, Finais e Repertório não estão no menu do celular**; só se chega pelas trilhas, no fim da Home.
3. **Barra de nível e ofensiva do menu lateral** some no celular (a Home repete os números, as outras páginas não).
4. **Revisões da Home**: o número não é clicável e mistura três filas (`srs` da trilha, `srs['own:*']` e `repertoire`). A aba Revisão mostra só a trilha, então o número da Home pode nunca zerar.
5. **Missões da Home** não são links para o treino correspondente.
6. **`#/estudos/:id/:capitulo`** funciona, mas nada gera esse link (o criador não consegue mandar um capítulo).
7. **"Treinar meus erros"** (Análise) grava as posições sem levar o aluno a `#/taticas/erros`.
8. **"Meus temas"** sugere "filtre a trilha por esse tema" sem botão que já abra a trilha filtrada (a trilha nem aceita tema pela rota).

### 7.2 Becos sem saída

1. **Planos**: "Assinar (em breve)" e "Falar com a equipe" estão ativos, mas não fazem nada (nav).
2. **Fim de lição, final e linha de repertório**: não há "próxima lição", "próximo final" nem volta para a Home ou para a missão.
3. **Fim da prática de um estudo**: "Fim da linha" sem próximo passo.
4. **Repertório com estudo próprio sem `[Treino]`**: todo estudo próprio entra na lista como linha de brancas; um estudo vazio abre um treino "Lance 0 de 0" sem nada para jogar (nav).
5. **Link de estudo inválido** (`#/estudo/x/...`): só a mensagem, sem botão para a biblioteca (nav).
6. **Plano do Raio-X**: "Regra das duas derrotas" aponta para a própria página; "Conserte a abertura X" e o "estudar" da tabela de aberturas levam à biblioteca genérica, não a um estudo daquela abertura.

### 7.3 Rotas duplicadas e comportamento silencioso

1. `#/estudo/...` e `#/estudos/...` são equivalentes; `#/estudos/x/:lz` também abre estudo compartilhado. Vale fixar uma forma canônica antes de haver links curtos e Open Graph.
2. **Rota desconhecida** vira Home; **id inexistente** de estudo, final, lição ou puzzle cai na lista ou noutro item, sem aviso; `#/estudos/editar/:id` inexistente abre editor vazio; `#/analise/pgn/` inválido abre tabuleiro vazio (nav).
3. `#/analise/sessao/:cor` depende do `sessionStorage` da aba: o link não pode ser compartilhado.

### 7.4 Canais e atribuição

1. **Canal não cadastrado** é gravado, mas a Home não muda e o aluno não percebe nada (nav).
2. **Estudos semente não têm `video`**: o card "Estudo do vídeo" e o viewer não têm botão de volta ao vídeo (nav).
3. **O aluno vê o painel do criador** ("Compartilhar no vídeo") com o primeiro canal já escolhido; se ele repassar o link, o acesso conta para esse canal (nav).
4. **Embed perde o canal**: "Abrir na Fortaleza" vai sem `?canal=`, e um estudo semente abre como cópia `x`, não como `#/estudos/:id` (nav).
5. **Progresso de estudos por link** fica todo em `studyProgress['x']` (nav).
6. O README cita `?canal=insta-aberturas`, mas `config/channels.ts` só tem `exemplo-instagram` e `exemplo-youtube`.
7. O texto de Planos fala em "seguidores do Instagram", o que fere a regra de plataforma neutra.

---

## 8. Roadmap de páginas

Alinhado com as fases de `docs/ARQUITETURA.md`. "Nova" cria rota; "altera" muda página existente.

### Já, sem backend (correções de circulação)

| O quê | Tipo | Onde | Muda na jornada |
|---|---|---|---|
| Menu "Mais" no celular com Estratégia, Finais, Repertório, Planos e Configurações | altera | `App.tsx` (`mobile-nav`) | Resolve as órfãs no celular (7.1.1 e 7.1.2) |
| Missões e "revisões para hoje" clicáveis; fila única de revisão | altera / nova `#/revisar` | `Home.tsx`, `Tactics.tsx`, `Repertoire.tsx` | Treino diário em um toque (4.4) |
| Boas-vindas do canal e "Voltar ao vídeo" | altera | `Home.tsx`, `config/channels.ts` (campo de vídeo), `data/studies.ts` (`video`) | Primeiro acesso (4.1) |
| Painel de compartilhar só para quem criou; embed com canal | altera | `Studies.tsx` (`SharePanel`), `Embed.tsx` | Atribuição correta (7.4) |
| "Próximo" ao fim de lição, final, linha e prática | altera | `Strategy.tsx`, `Endgames.tsx`, `Repertoire.tsx`, `StudyBoard.tsx` | Fecha os becos (7.2) |
| Página 404 com links úteis | nova `#/404` | `App.tsx` | Rotas desconhecidas e ids inválidos |
| Plano do Raio-X com links profundos (estudo da abertura, trilha por tema `#/taticas/tema/:t`) | altera / nova subrota | `lib/profile.ts`, `Tactics.tsx` | Raio-X leva ao treino certo (4.2) |
| Repertório só com estudos marcados com `[Treino]` | altera | `Repertoire.tsx` | Remove linhas vazias |

### Fase 2: contas e dinheiro

| Página | Rota sugerida | Chega-se por |
|---|---|---|
| Entrar e cadastro (e-mail mágico, Lichess, Google) | `#/entrar` | Fim do Raio-X ("guarde seu relatório"), Planos, menu Conta |
| Minha conta: dados, sincronização, exportar e **excluir conta** (LGPD) | `#/conta` | Menu Conta; substitui parte de `#/config` |
| Checkout com Pix e cartão; sucesso e cancelamento | `#/planos/assinar/:plano`, `#/planos/ok` | Botões de `#/planos`; limites do plano grátis |
| Página pública do estudo com prévia Open Graph e link curto | `/e/:slug` (fora do hash, servida pelo servidor) | Links de canal e QR; substitui `#/estudo/x/:lz` longo |
| Canais e vídeos no painel (cadastro de canal, vídeo e estudo vinculado) | `#/painel/canais` | Menu do criador; tira `config/channels.ts` do código |

### Fase 3: professor e turma

| Página | Rota sugerida | Chega-se por |
|---|---|---|
| Painel do professor: turmas, código de entrada, tarefas | `#/turma`, `#/turma/:id` | Plano Turma; menu Conta |
| Entrar na turma por código | `#/turma/entrar/:codigo` | Link do professor |
| Raio-X do aluno visto pelo professor | `#/turma/:id/aluno/:uid` | Painel da turma |
| Ranking semanal e "desafio do vídeo" | `#/ranking`, `#/desafio/:video` | Home, link do vídeo |

### Fase 4: inteligência

| Página ou recurso | Onde entra |
|---|---|
| Explicação em linguagem natural dos erros | Painel do `Coach` em `#/analise` e `#/taticas/erros` |
| Adversário "humano" para aberturas | Nova aba em `#/aberturas/:id` ou rota `#/aberturas/jogar/:id` |
| Treino de cálculo às cegas e visualização | Nova aba em `#/taticas/cegas` |
| App instalável (PWA) com notificação da ofensiva | `index.html`, manifest e service worker; impacta a jornada 4.4 |

### Como encaixar uma ideia nova

Para cada proposta, indique: (1) a seção do mapa onde ela mora; (2) a rota ou o componente que cria ou altera; (3) de onde o usuário chega até ela, no computador **e** no celular; (4) que dados lê e grava no `State`; (5) que evento do funil ela move. Se a ideia não tiver um caminho de chegada no celular, ela nasce órfã.

## Correções aplicadas em 2026-12-24

Itens da seção de lacunas que já foram resolvidos no código:

- **Celular:** a barra de baixo ganhou o botão "Mais", que abre todas as seções, inclusive Planos e Configurações.
- **Treino diário:**
  - a aba Revisão agora junta os puzzles da trilha e as posições das suas partidas numa fila só, e aponta as linhas de repertório pendentes;
  - o número da tela inicial e as missões viraram links.
- **Canais:**
  - o painel de compartilhar vem fechado e começa com o canal pelo qual a pessoa chegou, ou sem canal;
  - o `<iframe>` leva o canal e o id do estudo (`#/embed/<estudo>/<canal>/<id>`), e "Abrir na…" mantém os dois;
  - canal não cadastrado gera aviso no console.
- **Vídeo:**
  - o canal pode ter `featuredVideo`;
  - a tela inicial mostra "Você chegou pelo…" e o botão "Ver o vídeo" quando há link.
- **Becos sem saída:**
  - Planos não tem mais botão ativo que não faz nada (o contato aparece se `BRAND.contact` for preenchido);
  - fim de lição, de final, de linha de repertório e de prática de estudo mostram "Próximo passo";
  - link de estudo inválido oferece saída;
  - o Repertório só lista estudos próprios marcados com `[Treino]` e com lances.
- **Textos:**
  - o README usa o canal de exemplo real;
  - Planos não fala mais em Instagram;
  - a tela inicial não promete importar partida por link.

Ainda em aberto: os itens 6, 8, 9 e 10 do relatório (plano do Raio-X com destinos genéricos, "Treinar meus erros" sem levar ao treino, progresso de estudos por link e rotas silenciosas).

Também no Treinador: `#/treinador/perguntar`, `#/treinador/conferir` e o torneio dentro de `#/treinador/espelho`.

## Mudança de 2026-12-25: vitrine, área do aluno e menu por intenção

- A tela inicial única virou duas: `#/conhecer` (apresentação) e `#/hoje` (aluno). `Home.tsx` saiu.
- O menu passou a ter Hoje, Treinos, Análise, Estudos e Progresso. O botão "Mais" do celular saiu: planos e configurações ficam em Conta.
- As seções 4 a 7 descrevem o site como era antes desta data.
- A busca geral (botão no menu, ícone no celular ou Ctrl/⌘ K) leva a qualquer tela, tema de final, estudo ou curso.
