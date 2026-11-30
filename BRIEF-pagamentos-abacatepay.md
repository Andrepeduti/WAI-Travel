# BRIEF — Pagamento de roteiros com AbacatePay (fase de teste)

> Documento para iniciar uma nova sessão de desenvolvimento.
> Cole o conteúdo (ou peça à sessão para ler este arquivo) e comece pela **Fase 0**.
> Idioma de trabalho: português (BR).

---

## 0. Regras de trabalho com o usuário (importante)

- **Não fazer commit** a menos que o usuário peça.
- **O usuário roda builds e testes.** Não rode `npm run build`/testes por conta própria; descreva o que rodar.
- **Banco (Supabase):** qualquer mudança de schema deve (1) ser **mostrada em SQL no chat**, para o usuário rodar no SQL Editor do Supabase, e (2) ser salva também como **migration** no repositório.
- **Remoção de código:** só remover depois de confirmar zero usos (há um refactor em andamento que remove código morto; DROP SQL vai pelo chat).
- **Navegação/back:** telas e estados novos devem seguir a arquitetura de navegação existente (registry do `BackButton` + swipe de borda; regras do `useNavStack`). Antes de criar tela nova, leia como as telas atuais fazem.
- Antes de alterar qualquer arquivo, faça o levantamento (Fase 0) e **mostre o plano ao usuário**.

---

## 1. Contexto do produto

App de viagens (WAI Travel Hub) com marketplace de **roteiros** criados por criadores. Há dois cenários de compra:

1. **Assinatura de plano:** continua no **IAP da Apple** (planos fixos, recorrentes). **Fora do escopo deste brief.**
2. **Compra de roteiro:** será paga por um **gateway externo, dentro do app**, em interface nossa. **É o escopo deste brief.**

O preço do roteiro é definido pelo **criador** (valor livre, não é faixa fixa).

---

## 2. Decisões já tomadas

| Tema | Decisão |
|---|---|
| Distribuição | App na App Store, **no Brasil** (regras do acordo CADE × Apple, iOS 26.5+) |
| Assinatura | IAP da Apple (fora de escopo) |
| Compra de roteiro | Checkout **dentro do app** com **processador alternativo** + **IAP da Apple ao lado** (obrigatório pela Apple) |
| Preço | **Preço diferente por método** (a Apple permite): Pix/cartão cobram o valor exato do roteiro (com cupom); IAP cobrará o valor da faixa de preço cadastrada (sem cupom) |
| Gateway | **AbacatePay** (API v2) |
| Dinheiro (fase de teste) | **Todo o saldo cai na conta da WAI.** Sem subcontas e sem `splits` por enquanto |
| Repasse aos criadores | Por **ledger próprio no Supabase** + repasse por Pix em dia fixo (job agendado). Decidir depois se o split/subcontas faz sentido |
| Apple Pay via gateway | **Removido** da lista de opções (evita confusão com o IAP) |

### Tela de checkout (resultado desejado)

Lista de opções de pagamento:
1. **Pix** — valor com cupom
2. **Cartão de crédito** — valor com cupom
3. **Compra no App com a Apple (IAP)** — preço da faixa, **sem cupom**

O **resumo da compra e o total mudam conforme o método selecionado**. Cada opção deve mostrar o seu preço. Nesta fase, **só Pix e cartão são implementados**; deixar o espaço/estrutura para o IAP, sem implementá-lo.

---

## 3. Regras da Apple que o desenho precisa respeitar (Brasil)

Fontes oficiais:
- https://developer.apple.com/br/support/app-distribution-in-brazil
- https://developer.apple.com/br/support/payment-options-on-the-app-store-in-brazil/

Resumo do que afeta o projeto:

- O **IAP deve aparecer** em toda tela que vende bem digital e oferece método de pagamento, com **destaque igual ou superior** ao das alternativas, usando a **arte oficial** da Apple (preto/branco). Alternativas **não** podem ser destacadas como principal.
- Os fluxos **não podem desencorajar** o IAP. Textos neutros (ex.: "Cupom válido para Pix e cartão"); nunca "economize escolhendo Pix".
- Entitlement `StoreKit External Purchases or Offers` (`com.apple.developer.storekit.custom-purchase-link.allowed-regions = br`), só loja do Brasil, iPhone iOS 26.5+.
- Antes de abrir pagamento alternativo: `canMakePayments` → `isEligible` (`ExternalPurchaseCustomLink`) → **`showNotice`** (página informativa: "a transação é com o desenvolvedor, não com a Apple"). iOS 26.5–27.1: modal implementado por nós com os recursos da Apple; iOS 27.2+: API de sistema.
- **Menores de 18:** pagamento alternativo só atrás de **verificação parental**; sem compra por link externo. Idade via **Declared Age Range API** (devolve faixa etária com consentimento, não booleano). Sugestão: tratar "não confirmado/menor" como **somente IAP**.
- **Relatório mensal** de transações alternativas à Apple (API External Purchase Server), até 15 dias após o mês. Comissão Apple: 21% (10% no Small Business Program) sobre o valor pago.
- Somos responsáveis por **tributos, reembolso, histórico de compras e suporte** das vendas externas.
- O PSP deve ser **PCI Nível 1** e ter contestação/reembolso (nome do PSP vai nas notas de revisão do app).
- A página do app na App Store **não pode** mencionar compra por site/pagamento alternativo.

> **Neste brief (teste):** implementar a integração com o gateway, o ledger e o repasse. **IAP, entitlement, modal informativo e verificação de idade ficam para fases seguintes** (itens abaixo, Fase 5), mas a UI/estado devem ser projetados sem impedir isso.

---

## 4. AbacatePay — o que foi levantado na documentação

Docs: https://docs.abacatepay.com (índice para IA: https://docs.abacatepay.com/llms.txt)

- Base URL: `https://api.abacatepay.com/v2`; autenticação `Authorization: Bearer <api-key>`; valores em **centavos**; resposta `{ "data": {...}, "success": true, "error": null }`; limite 100 req/s por loja.
- **Modo Teste (sandbox):** funciona sem verificar a conta, com cartões de teste e `POST /transparents/simulate-payment` (só em teste). Chave de teste e de produção **não são intercambiáveis**; chave pública (`pk_...`) e secreta precisam ser do **mesmo ambiente**.
- **Checkout transparente** (pagamento dentro do app, sem redirecionar):
  - **Pix:** `POST /transparents/create` com `method: "PIX"` → retorna `brCode` (copia e cola) e `brCodeBase64` (imagem).
  - **Cartão:** o front usa o script `https://abacatepay.com/abacatepay.js` com a chave pública `pk_...` para gerar um token `ctok_` (válido 60 s, uso único); o backend cobra com `POST /transparents/create`, `method: "CARD"`, mesmo `amount` e `customer` (`name`, `email`, `taxId`, `cellphone`). Parcelamento em até 12x e 3DS suportados. A resposta traz `cardToken` (recobrança).
  - Consulta de status: `GET /transparents/check`. Reembolso total: `POST /transparents/refund` (Pix e cartão).
  - Permissões da chave: `TRANSPARENT:CREATE`, `TRANSPARENT:READ`, etc. **Permissões não podem ser editadas depois**; para mudar, criar outra chave.
- **Webhooks:** URL HTTPS pública; qualquer `2xx` conta como entregue. Eventos relevantes: `transparent.completed`, `transparent.refunded`, `transparent.disputed`, `transfer.completed`, `transfer.failed`. Autenticidade: o `secret` informado na criação chega como parâmetro `webhookSecret` da URL (prova de origem); o header `X-Webhook-Signature` (HMAC-SHA256) garante a integridade do corpo. Tratar **idempotência** (o mesmo evento pode chegar mais de uma vez).
- **Cupons:** a AbacatePay tem cupons próprios, mas **a regra de cupom do app é nossa**; mandar ao gateway o valor final em centavos.
- **Enviar Pix a terceiros** (repasse ao criador): `POST /pix/send` do saldo da loja para a chave Pix do criador; usar `externalId` para evitar envio em dobro. `GET /pix/get`, `GET /pix/list`.
- **Split/subcontas existem, mas ficam para depois:** só valem em Pix do checkout transparente, exigem **liberação manual pelo suporte**, e o reembolso sai do saldo da WAI mesmo após o split. Documentação: https://docs.abacatepay.com/pages/dinheiro/subcontas-e-split
- **Produção:** exige **CNPJ** da WAI (MEI/ME aceitos), site com termos, privacidade e contato, dados do sócio; análise de até 3 dias úteis.
- SDKs oficiais (API v2): **Node.js** e Ruby. CLI e MCP também existem.

---

## 5. Integração via MCP (ferramenta de desenvolvimento)

O **MCP é só para desenvolvimento/testes** (criar cobranças, consultar clientes, simular Pix numa conversa). **A integração do app não depende dele:** o backend (Supabase Edge Functions) chama a API REST/SDK.

Doc: https://docs.abacatepay.com/pages/ai/mcp — repositório: https://github.com/AbacatePay/abacatepay-mcp

Como instalar (resumo da documentação):

1. Pré-requisitos: **Bun 1.x** e uma **chave de API** (dashboard → Integrar → API Keys).
2. Clonar e instalar:
   ```powershell
   git clone https://github.com/AbacatePay/abacatepay-mcp.git
   cd abacatepay-mcp
   bun install
   ```
3. Configurar no cliente MCP (o exemplo da doc é Claude Desktop; para Claude Code, equivalente em `.mcp.json`/`claude mcp add`):
   ```json
   {
     "mcpServers": {
       "abacate-pay": {
         "command": "bun",
         "args": ["C:/caminho/absoluto/para/abacatepay-mcp/src/index.ts"],
         "env": { "ABACATE_PAY_API_KEY": "<CHAVE_DE_TESTE>" }
       }
     }
   }
   ```
   Use **caminho absoluto** para `src/index.ts` (relativos falham). A doc também lista a opção "HTTP remoto".
4. O servidor expõe v1 e v2 no mesmo processo; **ferramentas v2 têm prefixo `v2`** (ex.: `v2CreateCustomer`, `v2CreatePixPayment`, `v2CreateCheckout`, `v2CreatePixTransfer`, `v2CreatePayout`, `v2ListCoupons`).

**Cuidados obrigatórios:**
- Usar **apenas a chave do Modo Teste** no MCP. A produção dá a um agente acesso a **saques e Pix a terceiros**.
- **Nunca** colocar a chave em arquivo versionado nem colar no chat. Guardar como variável de ambiente/secret.
- **Revisar o código** do repositório antes de rodá-lo (é dependência de terceiros).
- Quem instala o MCP é o usuário; peça a ele que rode os comandos e confirme as ferramentas disponíveis.

---

## 6. Arquitetura proposta (fase de teste)

```
App (React)                       Supabase                          AbacatePay
-----------                       --------                          ----------
Checkout: escolhe Pix/Cartão  →   Edge Function: criar-cobranca  →  POST /transparents/create
  (cartão: abacatepay.js → ctok_)   - valida preço/cupom no servidor
  mostra QR/brCode ou resultado     - grava pedido (pending)
                                    - guarda id da cobrança
                              ←   Edge Function: webhook-abacatepay ← transparent.completed
                                    - valida webhookSecret + HMAC
                                    - idempotência
                                    - marca pedido pago, libera roteiro
                                    - cria lançamento no ledger do criador
Job agendado (pg_cron/Edge)   →   repasse no dia X → POST /pix/send (externalId por repasse)
```

Princípios:
- **O preço e o cupom são calculados e validados no servidor.** O cliente nunca define o valor.
- A chave secreta da AbacatePay vive **só** em secrets do Supabase. A chave pública `pk_` pode ir ao front.
- **Idempotência** em webhooks e repasses (`externalId`).
- Estados do pedido: `pending → paid → (refunded | disputed)`; o roteiro só é liberado em `paid`.

### Modelo de dados (a confirmar após a Fase 0, olhando o schema existente)

Tabelas candidatas (adaptar às que já existem; **não duplicar** estruturas de compra/pedido existentes):

- **Pedido/compra de roteiro** (provavelmente já existe): adicionar `payment_provider`, `payment_method` (`PIX`/`CARD`), `provider_charge_id`, `amount_cents`, `discount_cents`, `coupon_code`, `status`, `paid_at`.
- **`creator_payout_accounts`**: `creator_id`, `tax_id` (CPF/CNPJ), `pix_key`, `pix_key_type`, `status`. Idealmente a chave Pix igual ao CPF/CNPJ (facilita migrar para subcontas depois).
- **`creator_ledger`**: `id`, `creator_id`, `order_id`, `gross_cents`, `platform_fee_cents`, `gateway_fee_cents`, `net_cents`, `status` (`pending_hold`/`available`/`paid`/`reversed`), `available_at` (fim da carência), `payout_id`.
- **`creator_payouts`**: `id`, `creator_id`, `amount_cents`, `external_id` (único), `provider_transfer_id`, `status`, `created_at`, `paid_at`.
- **`webhook_events`**: `event_id`/hash do payload, `type`, `processed_at` (idempotência).
- RLS: criadores só leem os seus lançamentos; escrita só por service role/Edge Functions.

---

## 7. Plano de execução por fases

### Fase 0 — Levantamento (somente leitura)
Ler e resumir ao usuário, **sem alterar nada**:
- `CheckoutScreen`, `PixPaymentScreen`, `CardPaymentScreen`, `PurchaseSuccessScreen`, `PurchasesScreen` e como se encaixam na navegação (`useNavStack`, `BackButton`).
- Contexto de pagamento/cupom existente e onde o preço do roteiro é definido (publicação de roteiro, `marketplaceApi.ts`).
- Schema atual do Supabase para compras, cupons e criadores; funções/Edge Functions existentes.
- Se o app é web puro ou empacotado (Capacitor/outro) — isso afeta o IAP e o `abacatepay.js` no cartão.
- Entregar: mapa do que existe, o que será reaproveitado, lacunas e proposta final de tabelas.

### Fase 1 — Banco
SQL no chat + migration: ajustes em pedidos, `creator_payout_accounts`, `creator_ledger`, `creator_payouts`, `webhook_events`, RLS.

### Fase 2 — Backend (Edge Functions)
- `criar-cobranca` (Pix e cartão): valida usuário, roteiro, preço e cupom no servidor; chama a AbacatePay; grava o pedido.
- `webhook-abacatepay`: valida origem/assinatura, idempotência, atualiza pedido, libera roteiro, cria ledger.
- `reembolso`: chama `/transparents/refund`, reverte o ledger.
- Secrets: chave de teste da AbacatePay, `webhookSecret`.

### Fase 3 — Front (checkout)
- Reformular `CheckoutScreen` conforme a seção 2 (Pix, Cartão, espaço reservado para IAP; sem Apple Pay).
- Total e resumo **dependentes do método**; preço por opção; cupom com aviso neutro.
- Pix: exibir QR/copia e cola, acompanhar confirmação (polling leve + realtime/webhook).
- Cartão: `abacatepay.js` + token `ctok_` → Edge Function; parcelamento se aplicável.
- Telas de sucesso/erro e histórico de compras **próprio** (a Apple não mostra compras externas).

### Fase 4 — Repasse
- Cadastro/validação dos dados de recebimento do criador (CPF/CNPJ + chave Pix).
- Job agendado: seleciona ledger `available` (carência vencida, mínimo 7 dias por causa do arrependimento do CDC — **valor final a definir**) e envia Pix com `externalId`; trata `transfer.completed`/`transfer.failed`.
- Tela simples para o criador ver saldo a receber e histórico.

### Fase 5 — Conformidade Apple (futura, fora deste ciclo de teste)
- Produtos IAP por **faixa de preço** + regra de arredondamento (para cima).
- Botão e arte oficiais do IAP; paridade de destaque.
- Entitlement, `canMakePayments`/`isEligible`/`showNotice`, modal informativo.
- Verificação de idade (Declared Age Range) e bloqueio de Pix/cartão para menores/não confirmados.
- Relatório mensal à Apple; apuração de tributos; PCI do PSP por escrito.

---

## 8. Pontos em aberto (perguntar ao usuário antes de implementar o que for afetado)

1. **Comissão da WAI** (percentual) e quem arca com a **taxa do gateway** (WAI ou criador).
2. **Carência** do repasse (mínimo sugerido: 7 dias) e **dia fixo** do repasse.
3. Parcelamento no cartão: permitir? Quem paga os juros (a AbacatePay tem "repasse de taxa ao cliente").
4. O app é web puro ou nativo empacotado? (afeta cartão e IAP)
5. A WAI já tem **CNPJ** e conta AbacatePay? Para produção é obrigatório.
6. Como o criador cadastra e **valida** CPF e chave Pix (KYC mínimo e prevenção a fraude ficam com a WAI).
7. Política de **reembolso/estorno** e contestação (MED) e como recuperar do criador se já houver repasse.
8. Se o jurídico aceita a WAI **segurar o dinheiro dos criadores** durante a carência (custódia).
9. Taxas da AbacatePay (ler https://docs.abacatepay.com/pages/comecar/taxas) e tarifa mínima do Pix em valores baixos.
10. **PCI Nível 1** da AbacatePay por escrito e o processo de contestação/reembolso (a Apple exige no envio).

---

## 9. Definição de pronto (fase de teste)

- Compra de roteiro por **Pix** e por **cartão** no Modo Teste, de ponta a ponta, com o roteiro liberado após o webhook.
- Total e resumo corretos por método; cupom aplicado só em Pix/cartão.
- Lançamentos corretos no ledger do criador (bruto, comissão, líquido).
- Reembolso de teste revertendo pedido e ledger.
- Repasse de teste por Pix, idempotente, executado pelo job.
- Nenhuma chave secreta no front nem no repositório; RLS ativa.
- Nada de commit feito sem o usuário pedir.
