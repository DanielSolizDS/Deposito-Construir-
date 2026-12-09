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

## Inicialização sem dados de demonstração

1. Execute `npm ci` com Node.js 24 ou superior.
2. Defina `DB_PATH` em um volume persistente privado e crie a pasta com acesso para o processo Node.
3. Defina `OWNER_NAME`, `OWNER_EMAIL` e `OWNER_PASSWORD` (mínimo de 12 caracteres; até 72 bytes) no ambiente do servidor.
4. Execute `npm run create-owner`. O comando não executa seeds e recusa criar outro proprietário se já existir administrador ativo.
5. Remova `OWNER_PASSWORD` do ambiente. Cadastre produtos, categorias, marcas, dados do estabelecimento e regras comerciais reais.
6. Revise o catálogo e as integrações; somente então habilite `PRODUCTION_DATA_VERIFIED=true` e `NODE_ENV=production`.

`DATABASE_URL` ainda não seleciona PostgreSQL no servidor em execução. O esquema e o migrador PostgreSQL são ferramentas preparatórias; o runtime atual usa SQLite. Com SQLite, execute uma instância do servidor com volume local persistente. Não compartilhe o arquivo entre réplicas ou servidores por filesystem de rede.

## Pedidos em conciliação

O pedido, a reserva e o registro de idempotência são gravados antes da chamada ao gateway. Um timeout pode significar que a cobrança foi criada no provedor: a reserva é conservada e o cliente recebe o número do pedido. O mesmo envio não emite outra cobrança.

Verifique esse número (`external_reference`) na conta do Mercado Pago. Confirme a transação pela API/webhook e investigue cobranças duplicadas. Enquanto a situação externa não estiver confirmada, não remova a reserva nem instrua o cliente a fazer outra compra. A automação de recuperação de transações incertas, expiração real e estorno continua pendente de implementação e homologação.

## Backup e arquivos

- Configure `BACKUP_DIR` e `UPLOADS_DIR` em volumes privados persistentes. No Dockerfile, os padrões são `/data/backups` e `/data/uploads`; o banco fica em `/data/construir.db`.
- O backup JSON v3 inclui dados operacionais, usuários com hashes de senha, caixa e auditoria. É confidencial. Mantenha cópia externa protegida e política de retenção.
- Restauração v3 substitui integralmente as tabelas incluídas, cria snapshot anterior, valida as referências e invalida sessões e tokens de redefinição. Execute em janela de manutenção. Não aceita backup JSON v2 incompleto.
- Anexos de orçamento e fotos armazenados em arquivos precisam ser copiados separadamente com o diretório de uploads. O JSON não incorpora seus bytes.
- A criação do snapshot anterior à restauração não constitui agendamento de backup. Configure a rotina externa e teste recuperação em uma instalação isolada.
- Os bancos anteriormente versionados foram retirados da revisão atual; permanecem em commits antigos. Avalie o conteúdo exposto e troque credenciais afetadas antes de produção. Não houve reescrita do histórico.

## Imagens do catálogo

Imagens genéricas conhecidas de categorias são filtradas na loja. Na ausência de foto correspondente, a interface informa que a foto está indisponível. Suba fotografias corretas e autorizadas por SKU, preferencialmente WebP, pelo cadastro de imagens do produto. A aquisição e comprovação de licença das fotos continuam pendentes.
