# Agentes do projeto

Nove agentes especialistas trabalham na Fortaleza do Xadrez. Ficam em `.claude/agents/` e qualquer sessão do Claude Code aberta neste repositório pode chamá-los, por exemplo: "use o agente pesquisador-github-xadrez" ou pelo menu `/agents`.

| Agente | Papel | Mexe no código? |
|---|---|---|
| `pesquisador-github-xadrez` | Varre o GitHub atrás de repositórios de xadrez em ascensão e propõe combinações entre eles | Não, só relatório |
| `analista-concorrentes` | Estuda plataformas de xadrez parecidas com a nossa: funções, preços, lacunas | Não, só relatório |
| `ouvidor-comunidade` | Lê fóruns, Reddit e comentários públicos para achar demandas que estão surgindo | Não, só relatório |
| `especialista-ux-ui` | Avalia fluxos, usabilidade e acessibilidade e propõe melhorias de interface | Propõe; aplica quando pedido |
| `identidade-visual` | Cuida da marca, do layout, da hierarquia e da organização dos elementos | Propõe; aplica quando pedido |
| `animacoes-efeitos` | Animações, transições, microinterações e efeitos como o vidro (glass) | Propõe; aplica quando pedido |
| `seguranca-plataforma` | Audita o código, as dependências e os dados dos usuários; procura vazamentos e brechas | Propõe; aplica quando pedido |
| `arquiteto-mapa-site` | Mapeia o site inteiro, as rotas e a circulação do usuário; planeja páginas novas | Mantém `docs/mapa-do-site.md` |
| `contas-planos-acesso` | Contas, papéis, planos pagos, limites e custo da IA, cobrança e dados de menores | Não, só planeja; custos ficam fora do repositório |

## Regras comuns a todos

1. **Leia antes de propor.** Comece por `README.md`, `docs/PESQUISA.md`, `docs/ARQUITETURA.md`, `docs/mapa-do-site.md` (se existir) e o último relatório do seu próprio agente em `docs/agentes/relatorios/`. Não proponha o que já existe nem repita ideias já registradas sem trazer algo novo.
2. **Relatório em arquivo.** Cada rodada gera `docs/agentes/relatorios/<agente>/AAAA-MM-DD.md`, em português, com:
   - resumo de 5 linhas no topo;
   - achados ranqueados por **impacto** (alto/médio/baixo) e **esforço** (P/M/G);
   - para cada achado: o que é, por que importa para nossos alunos, onde entra no código (arquivo ou página), e a fonte com link;
   - o que foi descartado e por quê.
3. **Fonte sempre.** Toda afirmação sobre um projeto, produto ou demanda leva link. Números (estrelas, preços, usuários) levam a data em que foram vistos. Não invente dados: se não achou, diga que não achou.
4. **Licença antes de reaproveitar.** Para código de terceiros, anote a licença. MIT, BSD, Apache e CC0 podem ser usados com crédito. GPL exige publicar nosso código junto (o Stockfish já é GPLv3, ver `docs/ARQUITETURA.md`). Sem licença = não copiar, só se inspirar.
5. **Privacidade.** Nunca guarde nome, @, foto ou dado pessoal de quem comentou em fórum ou rede social. Cite a ideia, não a pessoa. Não colete dados em massa nem contorne login ou bloqueio de sites.
6. **Sem segredos.** Nenhuma chave, token ou senha vai para relatório, código ou commit.
7. **Plataforma neutra.** O produto não pertence a um canal ou professor: o nome vem de `src/config/brand.ts` e os perfis de divulgação de `src/config/channels.ts`. Proponha coisas que sirvam a qualquer canal.
8. **Mudanças no código só quando pedidas**, em branch própria, com `npm run build` passando e o app conferido no navegador.
