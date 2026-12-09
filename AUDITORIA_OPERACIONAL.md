# Auditoria e melhorias operacionais — Depósito Construir

## Resultado e alcance

O repositório foi preservado e aprimorado sobre a base React/TypeScript, Vite, Express e SQLite existente. Esta revisão corrige fluxos internos e prepara validação e implantação. **Não é uma declaração de sistema integralmente homologado ou liberado para produção.** Não houve publicação do backend nem cobrança real.

## Mapeamento do sistema

| Área | Situação observada e resultado |
| --- | --- |
| Inicial | Substituída a página extensa por quatro caminhos independentes; cabeçalho preservado e rodapé compacto. |
| Catálogo | Já possui paginação, categorias, marcas e filtros. Mantido; preços e estoque de demonstração exigem cadastro comercial real. |
| Fotos | As imagens genéricas conhecidas deixaram de representar embalagens exatas. Fallback informa indisponibilidade. Fotos licenciadas por SKU ainda necessárias. |
| Calculadoras | Página independente com 15 modalidades, fórmulas, diagrama, perdas, arredondamento, pesquisa de produto, conversão explícita de embalagem e transferência ao carrinho/orçamento. Concreto informa volume, sem inventar traço estrutural. |
| Carrinho e checkout | Mantidos e corrigidos cálculos monetários compartilhados, quantidades, idempotência, proteção de total e rastreabilidade antes de cobrança. |
| Mercado Pago | Integração inicial existente preservada. Corrigido fluxo local antes da chamada externa; webhook verifica API, valor, método e referência. Homologação externa permanece necessária. |
| PDV | Mantidos caixa, pagamentos mistos, troco, descontos autorizados, histórico e comprovantes. Corrigidos estoque agregado de linhas repetidas, validação de pagamentos e idempotência antes da emissão fiscal. |
| ERP | Módulos existentes preservados. Permissões de APIs de produtos, categorias, estoque, clientes, pedidos, entregas e relatórios alinhadas aos acessos previstos. |
| Financeiro | Baixa genérica de título não aprova recebimento online. Recebimento de fiado não consome títulos de pedidos online. Ajustado abatimento da dívida pelo valor efetivamente aplicado. |
| Dashboard | Tema escuro preservado; categorias somam loja e PDV no período; pagamentos e operadores usam o recorte; rankings consultam vendas confirmadas, sem usar apenas contador do catálogo. Data/hora vem da atualização do servidor. |
| Backup | Corrigida restauração que antes ignorava tabelas exportadas. JSON integral v3, snapshot privado anterior, transação e validação de referências, com invalidação de sessões. |
| Acesso a pedidos | Cadastro com e-mail semelhante não concede acesso a pedido de outro usuário. Pedidos sem vínculo exigem seu link/token seguro. |
| Banco | Migração incremental para hash de requisição, sem migração destrutiva. SQLite permanece o runtime; PostgreSQL não foi ativado. |
| Produção | Inicialização explícita do proprietário sem seeds, bloqueios existentes de produção preservados, health endpoint e Dockerfile. |
| Build e qualidade | Corrigido conflito Vite/esbuild, lockfile npm criado, runtime tsx em dependências de execução, telas carregadas sob demanda e workflow de verificação. |
| Segurança do repositório | Banco e arquivos WAL/SHM retirados do versionamento atual, preservados localmente e no histórico anterior. Contas de teste não aparecem no build de produção. |

## Problemas corrigidos

- `npm install` falhava por incompatibilidade entre a versão declarada de esbuild e o peer do Vite.
- A aplicação principal ainda empilhava vitrine, ofertas e outras seções na inicial.
- A cobrança podia ser solicitada antes de existir pedido/reserva persistidos.
- Requisições repetidas durante chamada externa não possuíam resposta persistida de processamento.
- Reutilização da chave não conferia conteúdo e contexto do usuário.
- Duas linhas do mesmo produto no PDV conferiam estoque isoladamente, permitindo exceder o disponível agregado.
- Pagamentos negativos, repetidos por método e troco superior ao dinheiro recebido precisavam de validação no servidor.
- Operações monetárias fracionadas podiam divergir por arredondamento binário.
- A restauração `INSERT OR REPLACE` podia alterar relações; várias tabelas exportadas não eram restauradas.
- Partes do dashboard consultavam todo o histórico independentemente do filtro.
- Fotos por categoria e texto de parcelamento fixo poderiam apresentar informação comercial incompatível.
- Erros em handlers assíncronos do Express 4 precisavam chegar ao tratamento centralizado.
- Teste antigo esperava resposta 401 em sandbox, onde o endpoint real responde 403; corrigida a expectativa e criados testes próprios de assinatura e conciliação controlada.

## Validação

Os resultados abaixo se referem ao ambiente local e bancos temporários. APIs de pagamento são interceptadas nos testes; não se utilizou a conta comercial.

| Verificação | Resultado |
| --- | --- |
| `npm ci` | Aprovado, sem forçar dependências ou ignorar peers. |
| `npm run typecheck` | Aprovado. |
| `npm run lint` | Aprovado; este script utiliza TypeScript, não um ESLint separado. |
| `npm test` | 26 testes aprovados, nenhum ignorado ou reprovado. |
| `npm run build` | Aprovado; bundle principal passou de aproximadamente 640 KB para 434 KB com carregamento de telas sob demanda. |
| `npm run test:ui` | 14 cenários Chromium: inicial/calculadoras/orçamento nas seis larguras, acessibilidade automática, compra de teste, login/dashboard e cinco fluxos da loja/PDV local. |
| `npm audit` | Nenhuma vulnerabilidade relatada nas dependências instaladas. Não equivale a pentest. |
| `git diff --check` | Sem erros de whitespace. |

Cenários de backend incluem reserva anterior ao gateway, duas compras competindo pelo estoque, repetição do mesmo pedido, conflito de chave, falha de rede, valor divergente, webhook adulterado/repetido, cálculos decimais, 15 calculadoras, permissões, caixa, pagamentos combinados, cancelamento, anexos, backup integral, rollback por referência inválida e inicialização de produção sem seeds.

A inicial e as calculadoras foram verificadas em **360, 390, 768, 1024, 1366 e 1920 px**. Em 1366×768 os quatro caminhos da inicial ficam visíveis. A verificação automática de acessibilidade da inicial não representa certificação de todas as telas. Testes visuais completos do PDV em touchscreen, navegadores adicionais e avaliação manual com tecnologia assistiva permanecem necessários.

O executável Chromium padrão e seu download estavam indisponíveis neste ambiente; a execução de interface foi concluída com um binário Chromium alternativo. Uma execução durante formatação recebeu atualizações HMR; a configuração dos testes passou a desativar HMR para evitar interferência de edição. Não há supressão de erros de página nos testes.

## Pendências externas e de produto

1. **Mercado Pago:** credenciais comerciais, assinatura, domínio HTTPS e homologação com a conta do estabelecimento. Testes locais usam respostas controladas. A integração não está declarada homologada.
2. **Conciliação:** recuperação automática de chamadas incertas, cancelamentos, estornos, expiração real e tratamento operacional de pagamento duplicado ainda exigem desenvolvimento adicional e homologação. Por enquanto são bloqueados ou sinalizados para revisão financeira; não são falsamente concluídos.
3. **Fiscal:** certificado, cadastro tributário, provedor e homologação de NF-e/NFC-e. Comprovantes não fiscais continuam identificados.
4. **Catálogo e fotos:** cadastro real de marcas, SKU, preços, estoque, dimensões, rendimentos e fotografias autorizadas. Não foram compradas licenças nem inventadas fotos de embalagens.
5. **BI avançado:** filtros combinados por funcionário/produto/categoria/canal, períodos personalizados, curva ABC completa, mapa de calor e camada dimensional continuam como evolução. Não há cálculo de lucro realizado sem custos históricos de cada venda.
6. **Regras por produto:** a venda fracionada existente foi padronizada; regras comerciais adicionais de mínimo e múltiplos específicos por SKU precisam de parametrização adicional.
7. **Mensageria:** configurar e homologar Resend/WhatsApp e domínio remetente. SMTP genérico ainda não possui transporte implementado. Não se enviaram mensagens reais nesta revisão.
8. **Hospedagem:** servidor Node.js com armazenamento persistente e HTTPS. Dockerfile preparado, mas imagem não construída aqui porque Docker não está disponível. O workflow foi criado; seu resultado remoto deve ser conferido no GitHub.
9. **Backup:** configurar cópia externa, agendamento, retenção e backup dos arquivos de upload. JSON v3 contém hashes de senha e dados pessoais e deve ser protegido.
10. **Histórico público:** arquivos de banco antigos continuam no histórico. Avaliar dados e credenciais afetados antes de operar; limpeza histórica exige ação coordenada.
11. **Segurança:** realizar revisão independente antes da exposição pública. Limites locais, autenticação e testes de permissão não constituem auditoria completa de segurança ou conformidade LGPD.

## Configuração de produção

Consulte `DEPLOY_PRODUCAO.md` e `env.example`. Variáveis principais: `NODE_ENV`, `DB_PATH`, `BACKUP_DIR`, `UPLOADS_DIR`, `APP_URL`, `PRODUCTION_DATA_VERIFIED`, credenciais de pagamento, fiscal e mensageria. Inicialize o primeiro proprietário por `npm run create-owner`, retire sua senha do ambiente e substitua integralmente os dados de demonstração por dados comerciais revisados.

A vitrine estática `preview/` passou a dar acesso ao módulo `local/`. O módulo estático pode ser servido pelo GitHub Pages e também é incluído em `dist/local/` no build do backend. A publicação do backend e a homologação de pagamentos externos continuam necessárias para vendas entre dispositivos e cobranças reais.

## Loja e PDV no localStorage

Implementado um módulo independente com produtos reais cadastrados pelo operador, estoque e reservas compartilhados, carrinho persistente, pedidos, recebimento no PDV, pagamentos mistos, desconto, troco, abertura/movimentação/fechamento do caixa, comprovante PDF não fiscal, resumo e backup integral. Acesso local usa senha derivada com PBKDF2; não é criptografia do banco nem autenticação remota.

Gravação integral atômica, bloqueio entre abas, falha de espaço sem falsa confirmação, reenvio idempotente e validação de backup foram testados. O navegador reabriu sem rede pelo cache versionado e concluiu uma venda. Um teste real com API perdeu deliberadamente a resposta após gravar e confirmou que o reenvio não duplicou estoque ou financeiro.

A importação de catálogo e o envio de vendas ao servidor exigem usuário autorizado, origem explicitamente permitida e caixa central aberto. O localStorage permanece exclusivo de cada navegador; a sincronização não replica todo o ERP nem libera vendas locais automaticamente para clientes de outros dispositivos. Não há PIX ou recebimento online fictício. Veja `PDV_LOCAL.md`.

## Arquivos alterados

- `.dockerignore`
- `.github/workflows/quality.yml`
- `.gitignore`
- `AUDITORIA_OPERACIONAL.md`
- `DEPLOY_PRODUCAO.md`
- `Dockerfile`
- `PDV_LOCAL.md`
- `README.md`
- `construir-pre-audit-2026-12-08T20-49-56-501Z.db`
- `construir.db-shm`
- `construir.db-wal`
- `env.example`
- `local.html`
- `local/assets/local-Dfezmqjo.css`
- `local/assets/local-gC3eITB3.js`
- `local/index.html`
- `local/sw.js`
- `package-lock.json`
- `package.json`
- `playwright.config.ts`
- `preview/app.js`
- `preview/index.html`
- `scripts/build-local.ts`
- `scripts/create-owner.ts`
- `scripts/serve-local-test.ts`
- `server.ts`
- `server/auth.ts`
- `server/db.ts`
- `server/postgres/schema.sql`
- `server/routes/admin.ts`
- `server/routes/orders.ts`
- `server/routes/pdv.ts`
- `server/routes/public.ts`
- `server/services/backupService.ts`
- `server/services/idempotency.ts`
- `server/services/notificationService.ts`
- `server/services/paymentGateway.ts`
- `shared/calculators.ts`
- `shared/commerce.ts`
- `src/App.tsx`
- `src/components/BrandMark.tsx`
- `src/components/ProductCard.tsx`
- `src/context/CartContext.tsx`
- `src/index.css`
- `src/local-main.tsx`
- `src/local/commerce.ts`
- `src/pages/admin/AdminDashboard.tsx`
- `src/pages/admin/AdminLayout.tsx`
- `src/pages/admin/AdminLoginPage.tsx`
- `src/pages/local/LocalCommercePage.tsx`
- `src/pages/pdv/PdvPage.tsx`
- `src/pages/storefront/CalculatorsPage.tsx`
- `src/pages/storefront/CheckoutPage.tsx`
- `src/pages/storefront/HomePage.tsx`
- `src/pages/storefront/InstitutionalPages.tsx`
- `src/pages/storefront/ProductDetailPage.tsx`
- `src/pages/storefront/StoreLayout.tsx`
- `src/utils/api.ts`
- `src/utils/format.ts`
- `tests/backup.test.ts`
- `tests/checkout-concurrency.test.ts`
- `tests/commerce.test.ts`
- `tests/local-commerce.test.ts`
- `tests/production.test.ts`
- `tests/system.test.ts`
- `tests/ui/local-commerce.spec.ts`
- `tests/ui/storefront.spec.ts`
- `vite.config.ts`
- `vite.local.config.ts`
