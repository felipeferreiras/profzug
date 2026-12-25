# Inventário do backlog de academias

Classificação: **EXISTE_VALIDADO** (já havia, com teste), **IMPLEMENTADO** (parcial ou ausente, completado nesta rodada), **EXISTE_PARCIAL** (falta algo, dito ao lado) e **NÃO_APLICÁVEL** (depende de servidor, conta ou decisão que ainda não existe).

| Ticket | Situação | Onde e evidência |
|---|---|---|
| P0-01 Diagnóstico com evidência | EXISTE_VALIDADO | `src/lib/evidencia.ts`; `tests/auditoria.test.ts` (sem final observado não há nota) |
| P0-02 Demonstração e rating | EXISTE_VALIDADO | `store.ts` (estado próprio), `finais.ts` (`ratingRef`); e2e "demonstração" |
| P0-03 Domínio de mates | EXISTE_VALIDADO | `finais.ts` (`EXEC`, `masters`); teste "concluir não é dominar" |
| P0-04 Setas e Lucena | IMPLEMENTADO | `finals/Demo.tsx`, `finais-temas.ts` (`demo`). Seta verde é lance legal de agora, azul é ideia. Teste "demonstrações" e e2e "Lucena" |
| P0-05 Banco de conteúdo | EXISTE_PARCIAL | `tools/validar_conteudo.ts` barra gabarito inválido no build. Falta a revisão humana de 528 posições |
| P0-06 Motor dos ciclos | EXISTE_VALIDADO | `src/lib/ciclos.ts`; testes W1 a W9 |
| P0-07 Finais por tabela | EXISTE_VALIDADO | `src/lib/tablebase.ts`; testes S1 a S7 |
| P0-08 Backup e migração | IMPLEMENTADO | `sanitize.ts` (`compareBackup`), Configurações: compara antes de trocar e permite desfazer. Testes "backup" |
| P0-09 Identidade e autorização | NÃO_APLICÁVEL | Não há contas nem servidor |
| P0-10 Cotas e assinaturas | NÃO_APLICÁVEL | Só existem cotas locais, testadas no limite. Assinatura depende de servidor e provedor |
| P0-11 Regressão automatizada | EXISTE_PARCIAL | CI com Chromium e WebKit, relógio controlado. Falta aparelho físico e monitoramento em servidor |
| P1-01 Plano diário | IMPLEMENTADO | `plan.ts` e `finais.ts` (`split`, `finalsShare`). Teste da proporção ao longo dos dias |
| P1-02 Recomendação acionável | EXISTE_VALIDADO | `desvio.ts`, `OpeningFocus.tsx`; e2e "abertura" |
| P1-03 Passaporte | IMPLEMENTADO | `passaporte.ts`, `trainer/Passport.tsx`, `#/treinador/passaporte`. Não guarda a evolução do estado ao longo do tempo |
| P1-04 Painel dos ciclos | IMPLEMENTADO | `ciclos.ts` (`parts`, `gap`, `forecast`, `reasons`). Componentes separados, sem nota única |
| P1-05 Avaliação e transferência | IMPLEMENTADO | `gradeLine`, prova de um mês, `effect` (erros por 100 decisões, por ritmo) |
| P1-06 Currículo de finais | IMPLEMENTADO | Treze temas, demonstrações e caminhos entre posições. Fortalezas e torres 2×1 têm resultado de tabela. Torres 3×2 e 4×3 têm mais de 7 peças: o resultado é avaliação do motor, a tela diz isso e os dois temas ficam fora da prova da etapa. O mate de bispo e cavalo é opcional |
| P1-07 Outras áreas | EXISTE_PARCIAL | Retomada do Raio-X, laboratório, repertório e preparação já testados. Links reais dos canais faltam |
| P1-08 Navegação e início | IMPLEMENTADO | `Academies.tsx`, "Comece por aqui"; e2e em 320 e 390 px. Falta teste com leitor de tela real |
| P1-09 Planos | EXISTE_PARCIAL | Página separa o que existe do que é futuro. Valores e acesso ao filtro de ritmo ficam para o fim |
| P1-10 Sincronização | NÃO_APLICÁVEL | Depende de contas |
| P2 | Adiado | Só depois de estabilizar. Relatório semanal, torneio e partidas de mestres já têm uma primeira versão |

## Matriz de regressão

W1 a W9, S1 a S7, I1 a I5 e o backup de I7 têm teste em `tests/auditoria.test.ts`, `tests/backlog.test.ts` ou `tests/e2e/`. S4 confere dois cavalos, bispo da cor errada e promoção menor. S8 é "concluir não é dominar". C1, C2, C4, C5 e C7 não se aplicam sem servidor; C3 e C6 estão testados só no navegador. I6 tem testes de PGN, links e transposição, sem percorrer QR e promoção na tela.

## Escolhas do projeto

Metas dos ciclos, proporção entre táticas e finais por nível, mínimos de amostra e degraus do passaporte são decisões nossas, não números dos livros. Ficam em constantes: `GOALS`, `finalsShare`, `MOVE_NEED`, `TAXONOMIA`.

## Migração e volta

- Nenhum dado é apagado nem convertido. O estado continua em `fortaleza-v1`, versão 1.
- Campo novo: o tipo de prova `novo` e `whole`, dentro de `ciclos.cur.tests`. Quem não os tem segue igual.
- Os temas novos de finais têm `since`: quem já fechou uma etapa não perde a conclusão.
- **Para voltar:** publicar de novo a versão anterior. Ela lê o mesmo estado. A única perda é a prova de um mês, que a versão antiga leria como prova de entrada no histórico; o conjunto, os ciclos e as outras provas ficam intactos. Exportar um backup antes evita até isso.
