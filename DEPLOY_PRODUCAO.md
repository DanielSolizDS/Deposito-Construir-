# Guia de Implantação em Produção — Depósito Construir (DS Digital)

Este documento descreve os procedimentos oficiais para colocar o sistema **Depósito Construir** (Loja Virtual, PDV de Caixa e ERP Administrativo) em operação comercial real.

---

## 1. Requisitos de Infraestrutura

- **Runtime:** Node.js 20 LTS ou superior.
- **Banco de Dados:** SQLite em modo WAL (`construir.db`) para operação em servidor único, ou **PostgreSQL 15+** gerenciado para alta disponibilidade e escala.
- **Proxy Reverso & SSL:** Nginx ou Caddy na porta `80/443` com certificado TLS automático (Let's Encrypt) apontando para `127.0.0.1:3000`.
- **Armazenamento Persistente:** Volume persistente para `construir.db` (caso SQLite), diretório `server/uploads/quotes` e diretório `backups/`.

---

## 2. Variáveis de Ambiente (`.env`)

Configure todas as variáveis abaixo no servidor antes de iniciar a aplicação em `NODE_ENV=production` (nunca versione arquivos `.env` no Git):

```env
NODE_ENV=production
PORT=3000
APP_URL=https://seudominio.com.br

# Segurança de sessão (gere uma string aleatória com 64+ caracteres)
SESSION_SECRET=gere_um_segredo_forte_aqui

# Banco de dados (opcional para SQLite customizado ou PostgreSQL)
DB_PATH=/var/data/construir.db
DATABASE_URL=postgres://usuario:senha@host:5432/deposito_construir

# Gateway de Pagamento (configure um dos provedores + segredo do webhook)
PAYMENT_GATEWAY_MODE=production
PAYMENT_WEBHOOK_SECRET=segredo_hmac_do_webhook
MERCADOPAGO_ACCESS_TOKEN=
ASAAS_API_KEY=
PAGARME_API_KEY=

# Integração Fiscal (Focus NFe / SEFAZ)
FOCUS_NFE_TOKEN=
FOCUS_NFE_ENV=producao

# Notificações (Resend ou SMTP + WhatsApp Cloud API)
RESEND_API_KEY=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Depósito Construir <no-reply@seudominio.com.br>"
WHATSAPP_API_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
```

---

## 3. Migração do SQLite para PostgreSQL (Opcional/Recomendado para Escala)

O kit completo encontra-se em `server/postgres/`:

1. Crie o banco vazio no PostgreSQL 15+.
2. Gere um dump SQL completo a partir do `construir.db` atual (ou execute diretamente com o pacote `pg`):
   ```bash
   # Opção A — Gerar dump SQL e importar com psql:
   npx tsx server/postgres/migrate-from-sqlite.ts --dump backups/migracao-postgres.sql
   psql "$DATABASE_URL" -f backups/migracao-postgres.sql

   # Opção B — Migração direta transacional:
   npm install pg
   DATABASE_URL="postgres://..." npx tsx server/postgres/migrate-from-sqlite.ts
   ```
3. Valide no log que todas as 34 tabelas foram migradas com contagem idêntica e sequências (`setval`) atualizadas.

---

## 4. Integração de Pagamentos e Webhook

1. No painel do provedor escolhido (**Mercado Pago**, **Asaas** ou **Pagar.me**), cadastre a URL de webhook:
   `https://seudominio.com.br/api/webhooks/payments/mercadopago` (ou `/asaas` / `/pagarme`).
2. Configure o mesmo segredo HMAC em `PAYMENT_WEBHOOK_SECRET` para garantir que apenas notificações assinadas alterem pedidos para `pago`.
3. Mude `PAYMENT_GATEWAY_MODE=production`. Enquanto estiver em `sandbox`, pedidos de teste informam explicitamente que o ambiente é de homologação.

---

## 5. Integração Fiscal (NF-e e NFC-e via Focus NFe)

1. Cadastre o CNPJ da loja e o **Certificado Digital A1** no painel da **Focus NFe**.
2. Emita primeiro com `FOCUS_NFE_ENV=homologacao` e `FOCUS_NFE_TOKEN` de homologação.
3. No ERP em **Produtos**, revise os códigos **NCM, CFOP e CSOSN** de cada material (especialmente itens com substituição tributária como cimentos, tintas e materiais elétricos).
4. Após validar o DANFE/Cupom Fiscal em homologação, troque para `FOCUS_NFE_ENV=producao`.
5. Cupons impressos no PDV sem emissão de NFC-e exibem obrigatoriamente o aviso **`DOCUMENTO SEM VALOR FISCAL`**.

---

## 6. Build, Execução e Proxy HTTPS

```bash
npm ci
npm run build
NODE_ENV=production PORT=3000 npm start
```

Exemplo mínimo de bloco Nginx com HTTPS:

```nginx
server {
  listen 443 ssl http2;
  server_name seudominio.com.br;

  client_max_body_size 10M;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

---

## 7. Checklist Antes do Go-Live

- [ ] Alterar todas as senhas padrão dos usuários administrativos iniciais em **Admin > Configurações > Usuários**.
- [ ] Configurar `SESSION_SECRET` exclusivo com no mínimo 64 caracteres aleatórios.
- [ ] Conferir regras de frete por CEP, peso máximo e taxa de carga a granel em **Admin > Entregas & Frete**.
- [ ] Agendar rotina diária de backup (cópia de `construir.db` ou `pg_dump` + exportação JSON em **Admin > Configurações**) e validar uma restauração de teste antes de abrir para o público.
- [ ] Validar webhook de pagamento, emissão fiscal em homologação e envio real de e-mail/WhatsApp.
