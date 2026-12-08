# Walkthrough Técnico e Validação — Depósito Construir (DS Digital)

Este documento consolida as validações funcionais, melhorias arquiteturais e verificações de segurança executadas na auditoria e finalização do sistema **Depósito Construir** (Loja Virtual, PDV de Caixa e ERP Administrativo).

---

# Security Summary

Durante a reestruturação completa do sistema, os seguintes controles de segurança foram implementados e validados no back-end e front-end:

1. **Autenticação, Sessões e Recuperação de Senha**
   - Sessões armazenadas por hash SHA-256 no banco (`sessions`), com cookie `httpOnly`, `secure`, `sameSite: 'none'`, `partitioned: true`, expiração absoluta de 24h e expiração por inatividade de 2h.
   - Recuperação de senha real via tokens criptográficos de uso único e validade de 30 minutos (`POST /api/auth/forgot-password` e `POST /api/auth/reset-password`), revogando sessões anteriores após a redefinição.
   - Rate limiting dedicado para login, cadastro, recuperação de senha, envio de orçamentos e formulário de contato.

2. **Controle de Acesso Baseado em Perfis (RBAC) e Proteção Contra Acesso Indevido**
   - Matriz de 9 perfis (`proprietario`, `admin`, `gerente`, `financeiro`, `vendedor`, `caixa`, `estoquista`, `entregador`, `cliente`) aplicada diretamente nos endpoints da API e nas telas administrativas/PDV.
   - Endpoints de pedidos (`GET /api/orders/:orderNumber` e `POST /api/orders/:id/confirm-payment`) bloqueiam acessos sem vínculo de titularidade, equipe autorizada ou token criptográfico exclusivo do pedido (`lookup_token`).
   - Perfis operacionais de venda (`vendedor`) podem salvar orçamentos e vendas em espera no PDV, mas a finalização financeira e baixa de caixa exigem operador autorizado (`caixa`, `gerente`, `admin`, `proprietario`).

3. **Proteção CSRF, Upload Seguro e Sanitização**
   - Mutações autenticadas por cookie sem cabeçalho `Authorization` validam correspondência estrita de `Origin`/`Referer` ou presença obrigatória do cabeçalho `X-Requested-With`.
   - Upload de anexos em orçamentos (`POST /api/public/quotes`) valida tamanho máximo (5 MB) e assinatura real de bytes (magic bytes) para `PDF`, `PNG`, `JPG` e `WEBP`, salvando fora de diretórios públicos com download autenticado via `GET /api/admin/quotes/:id/attachment`.
   - URLs de imagens de produtos e banners são validadas para aceitar apenas caminhos relativos seguros ou protocolos `http:`/`https:`.
   - Cabeçalhos defensivos (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) e `robots.txt` configurados no servidor.

4. **Integridade Transacional, Idempotência e Webhooks**
   - Criação de pedidos no e-commerce (`POST /api/orders`) e fechamento de vendas no PDV (`POST /api/pdv/sales`) utilizam cabeçalho `Idempotency-Key` persistido em banco (`idempotency_keys`), impedindo duplicação de cobranças ou baixas múltiplas de estoque por cliques repetidos ou falhas de rede.
   - Webhooks de pagamento (`POST /api/webhooks/payments/:provider`) verificam assinatura HMAC-SHA256 sobre o corpo bruto da requisição (`PAYMENT_WEBHOOK_SECRET`), recusando notificações não assinadas com status `401`.
   - Em modo `production`, pagamentos por cartão no checkout não são aprovados automaticamente sem confirmação assinada do gateway.
   - Operações de restauração de backup (`POST /api/admin/backup/restore`) geram automaticamente um snapshot prévio de segurança do SQLite em `backups/`.

---

## PoC Verification

Todas as verificações automatizadas foram executadas sobre uma cópia temporária isolada do banco `construir.db` em `/tmp`, preservando integralmente os dados reais da base principal:

1. **Suite E2E (`npx tsx --test tests/system.test.ts`) — 5/5 testes aprovados:**
   - **Bootstrap e SEO:** Validação de `/api/public/bootstrap` sem vazamento de regras internas (`discount_limits`), `/robots.txt` protegendo `/admin`, `/pdv` e `/api/`, e catálogo retornando itens fracionados em `m³`.
   - **Autenticação, RBAC, CSRF e Senha:** Bloqueio `401` sem sessão, `403` para `cliente` no Admin/PDV, segregação entre `estoquista` e gestão de usuários, bloqueio `403` em mutação por cookie sem cabeçalho CSRF e fluxo completo de `forgot-password` + `reset-password` com invalidação de reuso.
   - **E-commerce e Idempotência:** Cálculo de frete considerando peso e taxa de carga a granel (`m³`), geração de pedido com `Idempotency-Key` sem duplicação de reserva, bloqueio `403` sem `lookup_token`, rejeição `401` em webhook com assinatura inválida e cancelamento restaurando integralmente o estoque reservado.
   - **PDV Profissional:** Abertura de caixa, suprimento e rejeição de sangria maior que o saldo, bloqueio de pagamento eletrônico excedente, exigência de senha gerencial acima do limite de desconto, venda combinada (`pix_maquininha` + `dinheiro`) com cálculo de troco e emissão `CUPOM_NAO_FISCAL`, idempotência, cancelamento com retorno de estoque e fechamento sem divergência.
   - **Formulários, Fiscal, Frota e Backup:** Rejeição de arquivo malicioso sem magic bytes válidos, upload e download autenticado de PNG em orçamento, registro e baixa de contato comercial, alerta de reposição (`Avise-me`), CRUD de regras de frete, verificação honesta de status sandbox/pendente sem credenciais externas e exportação/restauração JSON de backup.

2. **Kit PostgreSQL (`server/postgres/`):**
   - Gerado e validado dump SQL completo (`279` registros exportados com sucesso a partir de `construir.db`) via `npx tsx server/postgres/migrate-from-sqlite.ts --dump`, espelhando todas as 34 tabelas e índices no schema `server/postgres/schema.sql`.

3. **Compilação, Tipagem e Servidor:**
   - Verificação conjunta com `vite build` (compile) e `tsc --noEmit` (lint) sem erros, seguida de reinicialização do servidor na porta `3000` e validação HTTP `200`.
