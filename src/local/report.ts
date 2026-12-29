/** Planilha completa do sistema: uma aba para cada parte, sempre com todo o histórico. */
import { available, cashBalance, type LocalData } from "./commerce.ts";
import { analyze, netLines, paymentLabels } from "./analytics.ts";
import type { Cell, Sheet } from "../utils/xlsx.ts";
import { formatDateTimeBR } from "../utils/format.ts";

const money = (cents: number | null | undefined): Cell =>
  cents === null || cents === undefined ? null : { money: cents };
const when = (iso?: string) => (iso ? formatDateTimeBR(iso) : null);
const channel = (c: string) => (c === "pdv" ? "Caixa" : "Site");
const statusNames = { pendente: "Pendente", concluida: "Concluída", cancelado: "Cancelado" };
const movementNames = { venda: "Venda", devolucao: "Devolução", suprimento: "Suprimento", sangria: "Sangria" };
export const LOW_STOCK = 5;

export function buildReport(data: LocalData, sample: boolean, now = new Date()): Sheet[] {
  const all = analyze(data, "tudo", now);
  const note: Cell[][] = sample ? [["ATENÇÃO", "DADOS DE EXEMPLO"]] : [];
  const byDate = [...data.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const payments = (methods: { method: string }[]) =>
    [...new Set(methods.map((p) => paymentLabels[p.method]))].join(", ");
  const stockValue = (cents: number, qty: number) => Math.round(cents * qty);
  const stockCost = data.products.reduce((n, p) => n + (p.costKnown ? stockValue(p.costCents, p.stock) : 0), 0);
  const stockSale = data.products.reduce((n, p) => n + stockValue(p.priceCents, p.stock), 0);

  return [
    {
      name: "Resumo",
      widths: [36, 22],
      rows: [
        ["Indicador", "Valor"],
        ...note,
        ["Gerado em", formatDateTimeBR(now.toISOString())],
        ["Total vendido", money(all.current.revenueCents)],
        ["Vendas concluídas", all.current.count],
        ["Média por venda", money(all.current.ticketCents)],
        ["Lucro (itens com custo)", money(all.current.profitCents)],
        ["Produtos cadastrados", data.products.length],
        ["Produtos com estoque baixo", data.products.filter((p) => p.active && available(data, p) <= LOW_STOCK).length],
        ["Estoque a preço de venda", money(stockSale)],
        ["Estoque a preço de custo (com custo)", money(stockCost)],
        ...all.payments.map((p): Cell[] => ["Recebido em " + p.label, money(p.cents)]),
        ...all.categories.map((c): Cell[] => ["Vendas: " + c.label, money(c.cents)]),
      ],
    },
    {
      name: "Estoque",
      widths: [14, 46, 26, 8, 12, 12, 12, 18, 18],
      rows: [
        ["Código", "Produto", "Categoria", "Un.", "Estoque", "Disponível", "Alerta", "Valor de venda", "Valor de custo"],
        ...data.products.map((p): Cell[] => {
          const free = available(data, p);
          return [
            p.sku,
            p.name,
            p.category,
            p.unit,
            p.stock,
            free,
            free <= 0 ? "Zerado" : free <= LOW_STOCK ? "Baixo" : "OK",
            money(stockValue(p.priceCents, p.stock)),
            p.costKnown ? money(stockValue(p.costCents, p.stock)) : "Sem custo",
          ];
        }),
      ],
    },
    {
      name: "Produtos",
      widths: [14, 18, 46, 26, 8, 15, 15, 15, 10],
      rows: [
        ["Código", "Código de barras", "Produto", "Categoria", "Un.", "Preço", "Custo", "Lucro por unidade", "Situação"],
        ...data.products.map((p): Cell[] => [
          p.sku,
          p.barcode,
          p.name,
          p.category,
          p.unit,
          money(p.priceCents),
          p.costKnown ? money(p.costCents) : "Sem custo",
          p.costKnown ? money(p.priceCents - p.costCents) : "Sem custo",
          p.active ? "Ativo" : "Inativo",
        ]),
      ],
    },
    {
      name: "Vendas",
      widths: [16, 18, 10, 24, 18, 15, 15, 15, 15],
      rows: [
        ["Venda", "Data", "Canal", "Cliente", "Pagamento", "Subtotal", "Desconto", "Total", "Lucro"],
        ...all.sales.map((o): Cell[] => {
          const lines = netLines(o);
          return [
            o.number,
            when(o.paidAt || o.createdAt),
            channel(o.channel),
            o.customer?.name ?? null,
            payments(o.payments),
            money(o.subtotalCents),
            money(o.discountCents),
            money(o.totalCents),
            lines.every((l) => l.profitCents !== null)
              ? money(lines.reduce((n, l) => n + l.profitCents!, 0))
              : "Sem custo",
          ];
        }),
      ],
    },
    {
      name: "Itens vendidos",
      widths: [16, 18, 10, 14, 46, 12, 8, 15, 15],
      rows: [
        ["Venda", "Data", "Canal", "Código", "Produto", "Quantidade", "Un.", "Preço", "Total"],
        ...all.sales.flatMap((o) =>
          netLines(o).map(({ line, netCents }): Cell[] => [
            o.number,
            when(o.paidAt || o.createdAt),
            channel(o.channel),
            line.sku,
            line.name,
            line.qty,
            line.unit,
            money(line.priceCents),
            money(netCents),
          ]),
        ),
      ],
    },
    {
      name: "Mais vendidos",
      widths: [14, 46, 26, 12, 8, 16, 16],
      rows: [
        ["Código", "Produto", "Categoria", "Quantidade", "Un.", "Valor vendido", "Lucro"],
        ...all.products.map((p): Cell[] => [
          p.sku,
          p.name,
          p.category,
          p.qty,
          p.unit,
          money(p.revenueCents),
          p.complete ? money(p.profitCents) : "Sem custo",
        ]),
      ],
    },
    {
      name: "Pedidos",
      widths: [16, 18, 10, 13, 24, 18, 60, 15],
      rows: [
        ["Pedido", "Data", "Canal", "Situação", "Cliente", "Telefone", "Itens", "Total"],
        ...byDate.map((o): Cell[] => [
          o.number,
          when(o.createdAt),
          channel(o.channel),
          statusNames[o.status],
          o.customer?.name ?? null,
          o.customer?.phone ?? null,
          o.lines.map((l) => `${l.qty.toLocaleString("pt-BR")} ${l.unit} ${l.name}`).join("; "),
          money(o.totalCents),
        ]),
      ],
    },
    {
      name: "Caixa",
      widths: [18, 18, 16, 18, 16, 16],
      rows: [
        ["Abertura", "Fechamento", "Valor inicial", "Esperado em dinheiro", "Contado", "Diferença"],
        ...data.cash.map((c): Cell[] => [
          when(c.openedAt),
          when(c.closedAt) ?? "Aberto",
          money(c.openingCents),
          money(c.expectedCents ?? cashBalance(c)),
          money(c.countedCents),
          money(c.differenceCents),
        ]),
      ],
    },
    {
      name: "Movimentos do caixa",
      widths: [18, 16, 16, 50],
      rows: [
        ["Data", "Tipo", "Valor", "Observação"],
        ...data.cash.flatMap((c) =>
          c.movements.map((m): Cell[] => [when(m.at), movementNames[m.type], money(m.amountCents), m.note]),
        ),
      ],
    },
    {
      name: "Clientes",
      widths: [36, 22],
      rows: [
        ["Nome", "Telefone"],
        // No modo de exemplo não se misturam clientes reais com números fictícios.
        ...(sample ? [] : data.customers.map((c): Cell[] => [c.name, c.phone])),
      ],
    },
  ];
}
