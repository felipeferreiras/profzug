# Contas, progresso na nuvem e pagamento

Tudo fica desligado até as chaves existirem. Sem elas (numa hospedagem só de arquivos), `/api/conta` responde `{"ativo":false}` e o site funciona só no navegador, como sempre.

- **Cloudflare**: entrega o site e roda o servidor (`server/worker.ts`).
- **Neon**: banco Postgres. As tabelas são criadas sozinhas na primeira visita.
- **Stripe**: página de pagamento, assinaturas e portal do cliente. Aceita pessoa física (CPF).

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
4. **Stripe**, na área de teste (*sandbox*): em *Developers → API keys*, copie a **chave secreta** (`sk_test_…`) e salve como `STRIPE_CHAVE`.
   O aviso de pagamento (*webhook*) é cadastrado sozinho, no endereço em que a primeira assinatura for feita, e o segredo fica no banco. Chave restrita (`rk_`) precisa de permissão de escrita em *Webhook Endpoints*.
5. Só se quiser cadastrar o aviso à mão: em *Developers → Webhooks*, crie um destino para `https://ENDERECO/api/stripe/aviso` com os eventos `checkout.session.completed`, `customer.subscription.updated` e `customer.subscription.deleted`. Salve o segredo que ela mostra (`whsec_…`) como `STRIPE_AVISO`.

Os preços são criados sozinhos, com os valores de `server/ofertas.ts` e o nome "TESTE". Pague com o cartão de teste `4242 4242 4242 4242`.

## Outras opções

| Nome | Efeito |
|---|---|
| `ADMIN_EMAIL` | e-mail da conta que abre a gestão (*Conta → Abrir a gestão*). Crie a conta antes: a primeira com esse e-mail fica registrada, e nenhuma outra toma o lugar |
| `SITE_URL` | endereço público, se não for o da visita (use com domínio próprio) |
| `EMAIL` (binding *send_email*) e `EMAIL_DE` | envio de e-mail; exige domínio próprio. Liga a confirmação do e-mail e a troca de senha esquecida |
| `CADASTRO=aberto` | cadastro sem convite; só vale com e-mail funcionando |
| `PAGAMENTO_REAL=sim` | aceita chave `sk_live_`. Sem isso, chave de produção fica desligada |

## Ligar o e-mail

1. Assine o plano pago do Workers (o gratuito só envia para endereços seus, já confirmados).
2. Em *Compute → Email Service*, cadastre o domínio (*Onboard Domain*) e espere ficar ativo.
3. Só então crie a variável `EMAIL_DE` (ex.: `conta@chessmission.com`). A partir daí, entrar exige e-mail confirmado: contas antigas recebem o link ao tentar entrar.

## Antes de cobrar de verdade

- Política de privacidade e termos publicados.
- Conta verificada na Stripe. O CPF ou CNPJ não pode ser trocado depois: mudar de um para o outro exige conta nova.
- Preços de produção: os que faltam são criados com os valores de `server/ofertas.ts` na primeira visita. Depois disso, quem manda é o painel da Stripe.
- `ENFORCE` em `src/config/plans.ts` ligado ao plano da conta. Hoje todos usam o nível Pro e a assinatura não muda o acesso.
- Limites conferidos no servidor, não só no navegador.

## Gestão

- **Dias grátis**: 3 dias em qualquer plano, uma vez por conta. O cartão é pedido na hora e a cobrança vem no fim. Primeira cobrança recusada não tem folga.
- **Cupons**: porcentagem, prazo para usar e limite de usos. Na Stripe duram um mês, o que cobre a primeira cobrança de qualquer ciclo, mesmo depois dos dias grátis.
- **Convites**: link de uso único com um ano de plano, sem cartão nem cobrança. O ano conta da ativação. O banco guarda só a impressão do código. Serve também para criar a conta.

## Regras que o código segue

- Assinatura de teste não vale quando o pagamento real é ligado.
- O aviso precisa da assinatura feita com o segredo. Mesmo assim, só faz o servidor perguntar à API.
- Cancelar em *Conta* para a cobrança e mantém o plano até o fim do período pago; até lá, dá para retomar. Com a renovação em atraso, cancelar encerra na hora.
- Renovação recusada mantém o plano por 7 dias, enquanto a Stripe tenta de novo.
- Reembolsar no painel da Stripe **não** encerra a assinatura: para cortar o acesso, cancele-a também, com efeito imediato.
- Excluir a conta cancela a assinatura antes. Se o cancelamento falhar, a conta não é excluída.
- Login do Lichess, proxy e simulação de plano nunca saem do aparelho.
- Os testes (`tests/contas.test.ts`, `tests/juntar.test.ts`, `tests/e2e/contas.spec.ts`) e a Stripe de mentira (`tests/stripe-falsa.ts`) não usam chave nenhuma.
