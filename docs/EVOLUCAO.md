# Plano de evolução: situação

| Código | Entrega | Situação |
|---|---|---|
| F01 | Metodologia, confiança e denominadores | Feito |
| F02 | Testes de padrões, ameaças e momentos críticos | Feito nos casos-limite. A conferência humana tem tela própria (`#/treinador/conferir`): 30 casos, resultado por tipo. Falta alguém fazer a conferência |
| F03 | Vários rótulos por erro | Feito. Todos os temas do detector acertam mais de 70% nos puzzles do Lichess; desvio é preciso, mas encontra só 1 em cada 5 |
| F04 | Cache, fila, retomada, deduplicação | Já existia |
| F05 | Plano diário e memória | Feito |
| F06 | Puzzles do Lichess | Feito (2.432). Inclui as táticas por ciclos (`#/taticas/ciclos`): prova de entrada, conjunto fixo com armadilhas e defesa, até 7 ciclos com prazo pela metade, descanso, prova com posições novas e teste de memória |
| F07 | FSRS e migração | Feito |
| F08 | Laboratório de visão | Feito: 7 exercícios de visão e "O que ele quer?" (profilaxia) |
| F09 | Partida real | Feito |
| F10 | Conversão e salvamento | Feito |
| F11 | Finais pessoais e tabela | Feito. Curso de finais (`#/finais`) com 8 etapas e 47 temas, exercícios gerados e conferidos por tabela, pares de contraste, jogo até o fim, prova por tema e por etapa, pausa ao fechar o nível e revisão espaçada. Seus finais mede os escorregões antes e depois do estudo. Ficam de fora os finais com mais de 7 peças |
| F12 | Repertório por cobertura e transposições | Feito: cobertura por site e rating, lacunas com sugestão e linha pronta para treinar, desvios do que foi planejado |
| F13 | Trocas e estruturas | Feito, com 6 formações |
| F14 | Cálculo expandido e intuição | Feito: candidatos, escolha, resposta do adversário, linha e avaliação, com certeza, tempo e três níveis |
| F15 | Relógio e criticidade | Feito |
| F16 | Base comparativa e relatório semanal | Feito: base própria para Lichess (só torneios) e para Chess.com, com faixas de incerteza |
| F17 | Retenção e generalização | Feito |
| F18, F20 | Maia-2 e dificuldade humana | Feito: aba Humano na Análise e "Erros ao seu alcance" no Treinador. Roda no navegador, sob pedido |
| F19 | Adversário espelho revisado | Feito: fora do repertório, joga lances comuns no nível. Também dá para jogar contra um nível ou contra a imitação de um adversário |
| F21 | Preparação contra adversários | Primeira versão |
| F22 | Treinador conversacional | Parcial, sem modelo de linguagem: `#/treinador/perguntar` responde com contas sobre as partidas e conduz uma conversa por perguntas. A conversa livre exige servidor, chave de API e decisão de custo |
| F23 | Mapa de calor, estilo e diário | Feito: mapa de casas, hábitos e diário de pensamento |
| F24 | Sacrifícios | Feito |
| F25 | Jogue como os mestres | Feito com 8 partidas (`#/laboratorio/mestres`) e com a partida que o aluno trouxer, com link para compartilhar. Faltam partidas de Tal: não havia fonte conferida |
| F26, F27 | Academia, professores, comunidade | Parcial, sem contas: competências com prova de entrada, desafio da semana com convite por link e torneio contra o modelo de jogadores. Turmas, professores e placar geral exigem contas e servidor |

**Área do aluno (2026-12-25):** apresentação separada de Hoje, menu por intenção, gravuras dos cursos, sequência animada e resumo do que o aluno aprendeu. Ficam de fora do resumo os resultados anteriores a esta data: o site não guardava se houve dica.

**Novo visual (2026-12-25):** abertura em 3D em que a câmera sobe e entrega um tabuleiro jogável, capas dos cursos com a mesma cena, finais em trilho de etapas, estudos e aberturas em galeria de posições, Hoje e Progresso sem grade de caixas. Interações novas: busca geral (Ctrl/⌘ K), aviso com desfazer, segurar para apagar tudo, ordem dos capítulos por arrasto ou botão, marcador que desliza nas abas e no menu.

**Terceira revalidação (2026-12-25):** o descanso dos ciclos diz a data certa e vira à meia-noite com a página aberta; o foco da semana só promete o que está no treino; desistências saem dos tempos, da previsão e do tamanho do conjunto; lances corretos e posições inteiras aparecem separados; o motor reconhece mate, afogamento e empate; XP de revisão e de Raio-X não se repete (`gainOnce`); busca por método e por abertura; data da versão em Configurações.

**Auditoria de 118 itens (2026-12-30):** a revisão de uma partida zera a memória do motor antes de começar e usa um motor só dela, então a mesma partida dá sempre os mesmos números (antes, 205 de 215 posições mudavam entre duas passagens). Conclusões com poucas partidas aparecem como indício, com o que falta. Entraram: leitura de imagem do tabuleiro no aparelho, montagem de posição, táticas por abertura e tema, treino de estruturas, confiança antes da resposta, falso alarme, partida modelo pela dificuldade, rendimento do tempo e modo foco. Motor fora do ar avisa e não conta erro.

- *Leitura de imagem:* medida em 15 conjuntos de peças que não entraram nos modelos, em 4 tabuleiros cada (3.840 casas): 99% das casas certas, e o tabuleiro achado em todas as imagens. A tela sempre pede conferência. Não lê foto em ângulo.
- *Fica de fora:* treinar sem conexão depois de fechar a página, radar de segurança num treino único, retirada gradual das dicas; e o que pede servidor (contas, sincronização, pagamento, professor com IA, painel do professor).

**Antes do lançamento:** quando o sistema for dado como pronto, lembrar o responsável da política de privacidade (rascunho pendente).
