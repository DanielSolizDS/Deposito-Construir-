# Depósito Construir

Loja online, calculadoras de materiais, ERP, PDV e dashboard em React/TypeScript, Express e SQLite. O frontend e as APIs compartilham o catálogo, estoque e financeiro.

## Desenvolvimento

Requer Node.js 24 ou superior e npm. O projeto utiliza `package-lock.json`; use npm para reproduzir a instalação validada.

```bash
npm ci
cp env.example .env
npm run dev
```

Abra `http://localhost:3000`. Desenvolvimento cria uma base de demonstração, com dados e contas de teste. Não use esse banco para produção.

## Verificação

```bash
npm run typecheck
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:ui
npm audit
```

Os testes do gateway utilizam respostas controladas e bancos temporários. Não movimentam dinheiro e não substituem homologação na conta do estabelecimento. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` permite indicar um Chromium já instalado.

## Produção

Leia [DEPLOY_PRODUCAO.md](DEPLOY_PRODUCAO.md). Configure um banco privado novo em `DB_PATH`. Preencha `OWNER_NAME`, `OWNER_EMAIL` e `OWNER_PASSWORD` apenas no servidor e execute `npm run create-owner`. O comando cria o primeiro proprietário sem inserir produtos, estoque, contatos ou vendas de demonstração. Remova a variável `OWNER_PASSWORD` após o uso.

Cadastre e revise os dados comerciais pelo painel antes de definir `PRODUCTION_DATA_VERIFIED=true`. Produção exige Node.js, HTTPS, volume persistente e cópias de segurança. O Dockerfile está preparado para esse fluxo; o build da imagem precisa ser validado no ambiente de implantação.

## Rotas principais

| Rota | Uso |
| --- | --- |
| `/` | Inicial compacta com quatro acessos |
| `/catalogo` | Catálogo paginado e filtros |
| `/calculadoras` | 15 calculadoras com carrinho e orçamento |
| `/orcamento` | Solicitação de orçamento e anexos |
| `/checkout` | Revisão do pedido e pagamento |
| `/conta` | Conta e pedidos do cliente autenticado |
| `/admin` | Gestão e dashboard |
| `/admin/pdv` | Frente de caixa com permissões |
| `/api/health` | Verificação de disponibilidade |

`preview/` é uma apresentação estática separada. GitHub Pages não executa banco, checkout, ERP ou PDV. As alterações operacionais estão na aplicação React/Express e precisam ser publicadas em um servidor compatível.

Consulte [AUDITORIA_OPERACIONAL.md](AUDITORIA_OPERACIONAL.md) para alterações, testes executados e pendências.

## Loja e caixa com localStorage

A versão `/local/` reúne loja, produtos, estoque, pedidos, PDV, caixa, relatórios e backup no mesmo navegador. O acesso administrativo tem senha local e o pacote estático pode reabrir sem internet após o primeiro carregamento.

Execute `npm run build:local` para gerar os arquivos estáticos de `local/`. O menu Painel/PDV da apresentação também oferece esse acesso. Leia [PDV_LOCAL.md](PDV_LOCAL.md) para começar, fazer backup e conectar ao servidor.

Os pedidos e dados locais não são compartilhados automaticamente entre computadores. Para clientes de outros dispositivos e pagamentos reais, utilize a loja conectada ao backend e ao gateway.
