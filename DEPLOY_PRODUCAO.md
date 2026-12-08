# Implantação operacional — Depósito Construir

## Arquitetura
A loja React, checkout, PDV, ERP e painel de inteligência de negócios utilizam o mesmo servidor Express e banco SQLite. GitHub Pages hospeda apenas a apresentação estática. A loja transacional precisa de Node.js com armazenamento persistente e HTTPS.

## Requisitos antes de publicar
- Runtime Node compatível com as dependências do lockfile; instalar com gerenciador compatível e executar build e testes. Não publique com banco de demonstração.
- Hospedar o banco comercial em volume privado e persistente (DB_PATH). Fazer backup externo e testar restauração.
- Revisar produtos, fotos, preços, estoque, CNPJ, endereço, regras de frete, cupons e dados dos clientes. Alterar TODAS as credenciais de demonstração e desativar usuários de teste. Produção não executa seeds automáticos.
- Configurar a conta comercial Mercado Pago, credenciais de produção e assinatura de webhook. Nunca colocar segredos no Git ou no JavaScript da loja.
- Antes de colocar PRODUCTION_DATA_VERIFIED=true, revisar os itens anteriores, testar permissões e autenticação e homologar fluxo completo.

## Variáveis no servidor
```env
NODE_ENV=production
PORT=3000
APP_URL=https://SEU-DOMINIO
DB_PATH=/var/data/construir.db
PRODUCTION_DATA_VERIFIED=false
PAYMENT_GATEWAY_MODE=production
MERCADOPAGO_ACCESS_TOKEN=
PAYMENT_WEBHOOK_SECRET=
```

Webhook: `https://SEU-DOMINIO/api/webhooks/payments/mercadopago`.
Ative notificações de pagamentos no painel do provedor. A confirmação consulta a API, valida assinatura, referência, moeda, método e valor. Em produção, código de pagamento fictício é bloqueado. Cartão é informado no checkout hospedado. PIX e boleto dependem da resposta real da API. Não há promessa de parcelamento sem juros. Asaas/Pagar.me/Stripe não estão homologados.

## Execução
```bash
npm install
npm run build
npm run test
NODE_ENV=production npm start
```
Use HTTPS e proxy reverso. Aponte `preview/config.js` para o domínio real somente após homologação, ou publique diretamente o aplicativo completo no domínio. Rotas: /catalogo, /checkout, /admin e /admin/pdv.

## Validação obrigatória
- Pedido com quantidade inteira e fracionada; cálculo de frete e total no servidor.
- Compra com pagamento recusado, pendente, aprovado, webhook repetido e valor divergente.
- Conferir cartões e boleto no ambiente do provedor, com credenciais de teste e sem dinheiro real.
- Conciliação de cobranças expiradas, estornos, cancelamentos e pagamentos em duplicidade: fluxo manual obrigatório até implementação e homologação automatizada. Reservas de cobranças reais não são liberadas automaticamente sem conciliação.
- Estoque simultâneo loja/PDV, fechamento de caixa, relatórios e permissões.
- Revisar emissão fiscal e demais integrações separadamente.
- O dashboard separa vendas pagas de pedidos pendentes e mostra o período selecionado. Margem de catálogo é estimativa, não margem efetivamente realizada.
- Banco e arquivos WAL antes versionados devem ser tratados como exposição potencial: remover do histórico de forma coordenada, rotacionar credenciais e avaliar dados pessoais. Não usar os arquivos publicados como banco de produção.

## Documentação oficial
https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/create-payment-preference
https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications
