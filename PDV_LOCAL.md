# Loja e PDV salvos no navegador

## Começar a usar

1. Abra a versão **Loja e PDV neste navegador**, em `/local/`.
2. Clique em **Acesso da loja** e crie uma senha numérica de 6 a 12 dígitos.
3. Em **Produtos e estoque**, cadastre nomes, códigos, preços e quantidades reais. Também é possível importar o catálogo do sistema conectado.
4. Em **Caixa (PDV)**, abra o caixa informando o dinheiro inicial para troco.
5. Pesquise por nome, SKU ou código de barras. Confira os itens, informe o recebimento e conclua a venda.

O catálogo começa vazio. Não há preços, estoque, clientes ou pagamentos inventados para preencher a tela.

## O que está integrado localmente

| Área | Funcionamento |
| --- | --- |
| Loja | Pesquisa por produto/código/categoria, disponibilidade, carrinho e reserva para retirada. |
| Pedidos | Identificação do cliente, itens e valores congelados na reserva, recebimento no caixa e cancelamento. |
| Produtos | Cadastro, edição, código de barras, SKU único, categoria, unidade, custo opcional, estoque e ativação. |
| Fracionamento | Quantidades com até duas casas decimais, incluindo m³, m², metro, kg e litro. |
| PDV | Mesmos produtos e estoque da loja, leitor como teclado, pagamentos divididos, desconto e troco. |
| Caixa | Abertura, entrada de dinheiro, retirada, saldo esperado, fechamento, valor contado e diferença. |
| Comprovantes | Consulta, impressão e PDF, identificados como não fiscais. Pedido não pago não aparece como venda recebida. |
| Cancelamento | Libera reservas; para venda recebida, registra devolução e repõe o estoque. Valores de banco/maquininha precisam ser devolvidos externamente antes da confirmação. |
| Resumo | Vendas recebidas, pedidos pendentes, custo histórico informado por item e lucro bruto. Sem custo informado, o lucro aparece como incompleto. |
| Recuperação | Carrinho, pedido selecionado no PDV, itens e pagamentos adicionados da venda em montagem, desconto, produtos, pedidos, vendas e caixa permanecem após recarregar. |
| Backup | Exportação integral em JSON; restauração validada com cópia local do estado anterior. |
| Abas | Alterações aparecem nas outras abas da mesma origem; gravações usam bloqueio exclusivo do navegador. |

## Uso sem internet

Depois do primeiro carregamento completo da versão `/local/`, a aplicação pode reabrir sem internet pelo cache do próprio navegador. Os dados comerciais ficam no localStorage. A loja, as reservas, o PDV, as movimentações e os relatórios locais continuam funcionando.

Use HTTPS ou localhost e navegador atualizado. Modo privado, limpeza de dados, bloqueio do armazenamento ou limite de espaço podem impedir persistência. A interface informa falha de gravação e não confirma uma operação que não foi salva. Exporte backups regularmente; não limpe os dados antes de guardar uma cópia.

A senha local bloqueia o acesso casual às telas administrativas. Ela não transforma o localStorage em banco criptografado nem substitui autenticação do servidor. Não são guardados CVV, número de cartão ou senha da conta do sistema. A senha local é derivada com PBKDF2 e salt aleatório.

## Loja online para clientes de outros dispositivos

O localStorage de um navegador não é compartilhado com outros computadores. O pedido local serve à operação deste navegador. A loja React/Express conectada continua disponível para pedidos de outros dispositivos, contas de clientes, frete e checkout com gateway.

Pagamento online real depende do servidor, domínio HTTPS e credenciais/homologação Mercado Pago descritos em `DEPLOY_PRODUCAO.md`. O módulo local não emite PIX, boleto ou cobrança de cartão fictícios. PIX e cartão no PDV representam valores previamente confirmados no banco ou na maquininha.

## Conectar ao sistema

1. Publique a versão atual do backend Node.js com banco persistente.
2. Para a versão estática em outro domínio, defina no servidor `LOCAL_APP_ORIGINS` com as origens exatas permitidas, separadas por vírgula. Exemplo: `https://danielsolizds.github.io`. Não use `*`.
3. Em **Configurações**, informe o endereço HTTPS do servidor e conecte um usuário autorizado. A senha não fica salva no localStorage.
4. Importe os produtos. O vínculo com IDs do servidor é mantido; produtos locais já existentes conservam seu saldo local.
5. Abra o caixa conectado no sistema. Em **Pedidos**, use **Enviar vendas ao sistema**.

A API confere permissão, caixa, preços, quantidades, descontos e estoque. Se o total ou a sessão de caixa mudar, a venda não é lançada silenciosamente em outra condição.

O primeiro envio guarda usuário, origem, caixa, conteúdo e identificador da operação. Reenvios usam esses mesmos dados, inclusive quando o servidor gravou a venda mas sua resposta se perdeu. A mesma operação não deve ser repetida com outro usuário/servidor/caixa. Falhas ficam visíveis para conferência, sem apagar o registro local. Uma venda enviada ou possivelmente enviada não pode ser cancelada apenas localmente: confirme o estorno e a situação no sistema conectado.

A sincronização não é replicação contínua de todo o ERP. Pedidos de outros dispositivos, emissão fiscal, pagamentos e estoque central continuam sob responsabilidade do servidor. Operações locais ainda não enviadas e diferenças de estoque precisam ser conferidas antes da publicação para os demais canais.

## Arquivos e validação

- Fonte de regras: `src/local/commerce.ts`.
- Interface: `src/pages/local/LocalCommercePage.tsx`.
- Entrada estática: `local.html` e `src/local-main.tsx`.
- Geração: `npm run build:local`, com saída em `local/` e cache offline versionado.
- `npm test` verifica regras locais e APIs; `npm run test:ui` gera o pacote estático e executa também o fluxo local em navegador real, incluindo reabertura sem rede, PDF, backup e integração com o servidor.
