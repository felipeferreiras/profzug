# Contas, progresso na nuvem e pagamento

Tudo fica desligado até as chaves existirem. Sem elas (é o caso da Vercel), `/api/conta` responde `{"ativo":false}` e o site funciona só no navegador, como sempre.

- **Cloudflare**: entrega o site e roda o servidor (`server/worker.ts`).
- **Neon**: banco Postgres. As tabelas são criadas sozinhas na primeira visita.
- **Abacate Pay**: página de pagamento, assinaturas e portal do cliente.

Nenhuma chave entra no repositório nem em conversa: só no painel da Cloudflare, como *Secret*.

## Ligar em Modo Teste

1. **Neon**: crie um projeto, copie a *connection string* (com *pooler*).
2. **Cloudflare**: em *Workers & Pages*, crie um Worker a partir deste repositório. Comando de build: `npm run build`. Comando de deploy: `npx wrangler deploy`. O nome precisa ser `fortaleza-xadrez`.
3. No Worker, em *Settings → Variables and Secrets*, crie como **Secret**:

   | Nome | O que é |
   |---|---|
   | `DATABASE_URL` | o endereço copiado do Neon |
   | `BETTER_AUTH_SECRET` | texto aleatório com 32 caracteres ou mais. Trocar desconecta todo mundo |
   | `CONVITE` | código que você dá a quem pode criar conta (8 caracteres ou mais) |

   Aqui as contas já funcionam.
4. **Abacate Pay**, com o Modo Teste ligado: em *Integração → Chaves de API*, crie uma chave **v2** (pede verificação em duas etapas) com `SUBSCRIPTION:CREATE`, `SUBSCRIPTION:READ`, `SUBSCRIPTION:DELETE`, `CUSTOMER:CREATE`, `PRODUCT:CREATE` e `PRODUCT:READ`. Salve como `ABACATE_CHAVE`.
5. Em *Integração → Webhooks*, crie um **v2** para `https://ENDERECO/api/abacate/aviso`, com um segredo aleatório de 32 caracteres ou mais, e marque os eventos `subscription.*` e `checkout.refunded`/`checkout.disputed`. Salve o mesmo segredo como `ABACATE_AVISO`.

Os produtos de teste são criados sozinhos, com nome "TESTE" e valor fictício. Pague com os cartões de teste da documentação deles.

## Outras opções

| Nome | Efeito |
|---|---|
| `SITE_URL` | endereço público, se não for o da visita (use com domínio próprio) |
| `EMAIL` (binding *send_email*) e `EMAIL_DE` | envio de e-mail; exige domínio próprio. Liga a confirmação do e-mail e a troca de senha esquecida |
| `CADASTRO=aberto` | cadastro sem convite; só vale com e-mail funcionando |
| `ABACATE_PIX=sim` | oferece Pix Automático, depois de liberado por eles |
| `PAGAMENTO_REAL=sim` | aceita chave `abc_prod_`. Sem isso, chave de produção fica desligada |

## Antes de cobrar de verdade

- Política de privacidade e termos publicados.
- CNPJ e conta verificada no Abacate Pay.
- Produtos de produção com `externalId` `fortaleza-aluno-mensal`, `fortaleza-aluno-anual`, `fortaleza-pro-mensal` e `fortaleza-pro-anual`: o preço vem de lá.
- `ENFORCE` em `src/config/plans.ts` ligado ao plano da conta. Hoje todos usam o nível Pro e a assinatura não muda o acesso.
- Limites conferidos no servidor, não só no navegador.

## Regras que o código segue

- Assinatura de teste não vale quando o pagamento real é ligado.
- O aviso precisa do segredo e da assinatura do corpo. Mesmo assim, só faz o servidor perguntar à API.
- Cancelar em *Conta* para a cobrança e mantém o plano até o fim do período pago. Cancelar pelo painel do Abacate Pay, ou reembolsar, corta na hora.
- Excluir a conta cancela a assinatura antes. Se o cancelamento falhar, a conta não é excluída.
- Login do Lichess, proxy e simulação de plano nunca saem do aparelho.
- Os testes (`tests/contas.test.ts`, `tests/juntar.test.ts`, `tests/e2e/contas.spec.ts`) e o Abacate Pay de mentira (`tests/abacate-falso.ts`) não usam chave nenhuma.
