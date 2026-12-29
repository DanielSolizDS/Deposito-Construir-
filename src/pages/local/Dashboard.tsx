import type { ReactNode } from "react";
import { useState } from "react";
import { Download, Package } from "lucide-react";
import { available, type LocalData } from "../../local/commerce.ts";
import {
  analyze,
  netLines,
  paymentLabels,
  periodNames,
  sampleData,
  type Period,
} from "../../local/analytics.ts";
import { demoProducts } from "../../local/demoCatalog.ts";
import { buildXlsx, type Cell } from "../../utils/xlsx.ts";
import { formatBRL, formatDateTimeBR, formatQtyBR } from "../../utils/format.ts";

function exportExcel(data: LocalData, view: ReturnType<typeof analyze>, period: Period, sample: boolean) {
  const money = (cents: number | null): Cell => (cents === null ? "Sem custo" : { money: cents });
  const bytes = buildXlsx([
    {
      name: "Resumo",
      widths: [34, 22],
      rows: [
        ["Indicador", "Valor"],
        ...(sample ? [["ATENÇÃO", "DADOS DE EXEMPLO"] as Cell[]] : []),
        ["Período", periodNames[period]],
        ["Gerado em", formatDateTimeBR(new Date().toISOString())],
        ["Faturamento", { money: view.current.revenueCents }],
        ["Vendas", view.current.count],
        ["Ticket médio", { money: view.current.ticketCents }],
        ["Lucro bruto (itens com custo)", money(view.current.profitCents)],
        ...view.payments.map((p): Cell[] => ["Recebido em " + p.label, { money: p.cents }]),
      ],
    },
    {
      name: "Vendidos por produto",
      widths: [14, 46, 26, 12, 8, 16, 16],
      rows: [
        ["Código", "Produto", "Categoria", "Quantidade", "Un.", "Valor vendido", "Lucro bruto"],
        ...view.products.map((p): Cell[] => [
          p.sku,
          p.name,
          p.category,
          p.qty,
          p.unit,
          { money: p.revenueCents },
          money(p.complete ? p.profitCents : null),
        ]),
      ],
    },
    {
      name: "Itens vendidos",
      widths: [16, 18, 10, 14, 46, 12, 8, 15, 15],
      rows: [
        ["Venda", "Data", "Canal", "Código", "Produto", "Quantidade", "Un.", "Preço", "Total"],
        ...view.sales.flatMap((o) =>
          netLines(o).map(({ line, netCents }): Cell[] => [
            o.number,
            formatDateTimeBR(o.paidAt || o.createdAt),
            o.channel === "pdv" ? "Caixa" : "Site",
            line.sku,
            line.name,
            line.qty,
            line.unit,
            { money: line.priceCents },
            { money: netCents },
          ]),
        ),
      ],
    },
    {
      name: "Produtos e estoque",
      widths: [14, 46, 26, 8, 15, 15, 12, 10],
      rows: [
        ["Código", "Produto", "Categoria", "Un.", "Preço", "Custo", "Estoque", "Situação"],
        ...data.products.map((p): Cell[] => [
          p.sku,
          p.name,
          p.category,
          p.unit,
          { money: p.priceCents },
          p.costKnown ? { money: p.costCents } : "Sem custo",
          p.stock,
          p.active ? "Ativo" : "Inativo",
        ]),
      ],
    },
  ]);
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `vendas-${sample ? "EXEMPLO-" : ""}${new Date().toLocaleDateString("sv-SE")}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Ranking({ title, rows }: { title: string; rows: { label: string; cents: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.cents));
  return (
    <section className="local-card dash-panel">
      <h2>{title}</h2>
      {rows.length ? (
        <ul className="dash-ranking">
          {rows.slice(0, 6).map((r) => (
            <li key={r.label}>
              <span>{r.label}</span>
              <b>{formatBRL(r.cents)}</b>
              <i style={{ width: `${(Math.max(0, r.cents) / max) * 100}%` }} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Sem vendas no período.</p>
      )}
    </section>
  );
}

export function Dashboard({
  data,
  onProducts,
  children,
}: {
  data: LocalData;
  onProducts: () => void;
  children?: ReactNode;
}) {
  const [period, setPeriod] = useState<Period>("30d");
  const [sample, setSample] = useState(false);
  const source = sample ? sampleData(data, demoProducts) : data;
  const view = analyze(source, period);
  const { current, previous } = view;
  const change = (now: number | null, before: number | null | undefined) => {
    if (now === null || !before) return null;
    const percent = Math.round(((now - before) / Math.abs(before)) * 100);
    return (
      <small className={percent < 0 ? "down" : "up"}>
        {percent < 0 ? "▼" : "▲"} {Math.abs(percent)}% sobre o período anterior
      </small>
    );
  };
  const max = Math.max(1, ...view.series.map((s) => s.cents));
  const pending = data.orders.filter((o) => o.status === "pendente").length;
  const low = data.products
    .filter((p) => p.active && available(data, p) <= 5)
    .sort((a, b) => a.stock - b.stock);
  return (
    <div className="dash">
      <div className="local-page-title">
        <div>
          <p>PAINEL ADMINISTRATIVO</p>
          <h1>Vendas e resultados</h1>
          <span>Vendas recebidas no caixa deste aparelho.</span>
        </div>
        <div className="local-inline">
          <button onClick={onProducts}>
            <Package size={17} />
            Editar produtos e preços
          </button>
          <button className="primary" onClick={() => exportExcel(source, view, period, sample)}>
            <Download size={17} />
            Baixar Excel
          </button>
        </div>
      </div>
      <div className="dash-toolbar">
        <div className="local-inline" role="group" aria-label="Período">
          {(Object.keys(periodNames) as Period[]).map((p) => (
            <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>
              {periodNames[p]}
            </button>
          ))}
        </div>
        <label className="dash-sample">
          <input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} />
          Mostrar exemplo
        </label>
      </div>
      {sample && (
        <p className="dash-warning" role="status">
          DADOS DE EXEMPLO: vendas e custos fictícios, só para demonstrar o painel. Nada é gravado.
        </p>
      )}
      <div className="local-kpis">
        <article className="local-card">
          <span>Total vendido</span>
          <strong>{formatBRL(current.revenueCents)}</strong>
          {change(current.revenueCents, previous?.revenueCents)}
        </article>
        <article className="local-card">
          <span>Lucro</span>
          <strong>{current.profitCents === null ? "Sem custo" : formatBRL(current.profitCents)}</strong>
          {current.coverage < 0.999 ? (
            <small>Cadastre o custo dos produtos: {Math.round(current.coverage * 100)}% das vendas têm custo.</small>
          ) : (
            current.margin !== null && <small>Margem de {Math.round(current.margin * 100)}%</small>
          )}
        </article>
        <article className="local-card">
          <span>Vendas</span>
          <strong>{current.count}</strong>
          {change(current.count, previous?.count)}
        </article>
        <article className="local-card">
          <span>Média por venda</span>
          <strong>{formatBRL(current.ticketCents)}</strong>
          <small>{pending} pedido(s) pendente(s)</small>
        </article>
      </div>
      <section className="local-card dash-panel">
        <h2>Vendas por {view.monthly ? "mês" : "dia"}</h2>
        <p className="muted">
          Toque em uma barra para ver o valor.
        </p>
        <div className="dash-chart">
          {view.series.map((s) => (
            <button
              key={s.label}
              className="dash-bar"
              title={`${s.label}: ${formatBRL(s.cents)}`}
              aria-label={`${s.label}: ${formatBRL(s.cents)}`}
            >
              <i style={{ height: `${(s.cents / max) * 100}%` }} />
              <span>{`${s.label}: ${formatBRL(s.cents)}`}</span>
            </button>
          ))}
        </div>
        <div className="dash-axis">
          <span>{view.series[0]?.label}</span>
          <span>{view.series.at(-1)?.label}</span>
        </div>
      </section>
      <h2>Mais vendidos</h2>
      <div className="local-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Produto</th>
              <th>Quantidade</th>
              <th>Valor vendido</th>
              <th>Lucro</th>
            </tr>
          </thead>
          <tbody>
            {view.products.slice(0, 5).map((p) => (
              <tr key={p.sku}>
                <td>
                  <strong>{p.name}</strong>
                  <small>{p.sku}</small>
                </td>
                <td>
                  {formatQtyBR(p.qty)} {p.unit}
                </td>
                <td>{formatBRL(p.revenueCents)}</td>
                <td>{p.complete ? formatBRL(p.profitCents) : "Sem custo"}</td>
              </tr>
            ))}
            {!view.products.length && (
              <tr>
                <td colSpan={4}>
                  Nenhuma venda no período. Venda pelo Caixa (PDV) ou ligue os dados de exemplo.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {view.products.length > 5 && <p className="muted">A planilha traz todos os produtos vendidos.</p>}
      <details className="dash-more">
        <summary>Ver mais detalhes</summary>
      <div className="dash-grid">
        <Ranking title="Vendas por categoria" rows={view.categories} />
        <Ranking title="Formas de pagamento" rows={view.payments} />
      </div>
      <h2>Últimas vendas</h2>
      <div className="local-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Venda</th>
              <th>Data</th>
              <th>Pagamento</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {view.sales.slice(0, 8).map((o) => (
              <tr key={o.id}>
                <td>{o.number}</td>
                <td>{formatDateTimeBR(o.paidAt || o.createdAt)}</td>
                <td>{o.payments.map((p) => paymentLabels[p.method]).join(", ")}</td>
                <td>{formatBRL(o.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!sample && low.length > 0 && (
        <>
          <h2>Estoque baixo</h2>
          <p>{low.slice(0, 8).map((p) => `${p.name} (${formatQtyBR(p.stock)} ${p.unit})`).join(" · ")}</p>
        </>
      )}
        {children}
      </details>
    </div>
  );
}
