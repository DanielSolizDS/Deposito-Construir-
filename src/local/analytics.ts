import { lineTotalCents } from "../../shared/commerce.ts";
import type { LocalData, LocalOrder, LocalProduct } from "./commerce.ts";

export type Period = "hoje" | "7d" | "30d" | "tudo";
export const periodNames: Record<Period, string> = {
  hoje: "Hoje",
  "7d": "7 dias",
  "30d": "30 dias",
  tudo: "Tudo",
};
export const paymentLabels: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  debito: "Débito",
  credito: "Crédito",
};
const dayStart = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const saleDate = (o: LocalOrder) => new Date(o.paidAt || o.createdAt);

/** Itens da venda com o desconto rateado, para os totais por produto baterem com o faturamento. */
export function netLines(order: LocalOrder) {
  let left = order.discountCents;
  return order.lines.map((line, i) => {
    const share =
      i === order.lines.length - 1
        ? left
        : Math.min(left, Math.round((order.discountCents * line.totalCents) / order.subtotalCents));
    left -= share;
    const netCents = line.totalCents - share;
    const costCents = line.costKnown ? lineTotalCents(line.costCents, line.qty) : null;
    return { line, netCents, costCents, profitCents: costCents === null ? null : netCents - costCents };
  });
}

function totals(sales: LocalOrder[]) {
  const lines = sales.flatMap(netLines);
  const known = lines.filter((l) => l.profitCents !== null);
  const revenueCents = sales.reduce((n, o) => n + o.totalCents, 0);
  const knownRevenueCents = known.reduce((n, l) => n + l.netCents, 0);
  const profitCents = known.reduce((n, l) => n + l.profitCents!, 0);
  return {
    revenueCents,
    count: sales.length,
    ticketCents: sales.length ? Math.round(revenueCents / sales.length) : 0,
    profitCents: sales.length && !known.length ? null : profitCents,
    margin: knownRevenueCents ? profitCents / knownRevenueCents : null,
    /** Parte do faturamento que tem custo cadastrado. */
    coverage: revenueCents ? knownRevenueCents / revenueCents : 1,
  };
}

export function analyze(data: LocalData, period: Period, now = new Date()) {
  const all = data.orders.filter((o) => o.status === "concluida");
  const today = dayStart(now);
  const days = period === "hoje" ? 1 : period === "7d" ? 7 : period === "30d" ? 30 : 0;
  const first = all.reduce((min, o) => (saleDate(o) < min ? saleDate(o) : min), today);
  const from = days ? addDays(today, 1 - days) : dayStart(first);
  const sales = all.filter((o) => saleDate(o) >= from);
  const before = days
    ? all.filter((o) => saleDate(o) >= addDays(from, -days) && saleDate(o) < from)
    : [];

  const byProduct = new Map<
    string,
    { sku: string; name: string; unit: string; category: string; qty: number; revenueCents: number; profitCents: number; complete: boolean }
  >();
  for (const { line, netCents, profitCents } of sales.flatMap(netLines)) {
    const row = byProduct.get(line.productId) || {
      sku: line.sku,
      name: line.name,
      unit: line.unit,
      category: data.products.find((p) => p.id === line.productId)?.category || "Outros",
      qty: 0,
      revenueCents: 0,
      profitCents: 0,
      complete: true,
    };
    row.qty = Math.round((row.qty + line.qty) * 100) / 100;
    row.revenueCents += netCents;
    if (profitCents === null) row.complete = false;
    else row.profitCents += profitCents;
    byProduct.set(line.productId, row);
  }
  const products = [...byProduct.values()].sort((a, b) => b.revenueCents - a.revenueCents);

  const sum = (entries: [string, number][]) => {
    const map = new Map<string, number>();
    for (const [key, value] of entries) map.set(key, (map.get(key) || 0) + value);
    return [...map].map(([label, cents]) => ({ label, cents })).sort((a, b) => b.cents - a.cents);
  };
  const categories = sum(products.map((p) => [p.category, p.revenueCents]));
  const payments = sum(
    sales.flatMap((o) =>
      o.payments.map((p): [string, number] => [
        paymentLabels[p.method],
        p.amountCents - (p.method === "dinheiro" ? o.changeCents : 0),
      ]),
    ),
  );

  // Um ponto por dia; períodos longos viram um ponto por mês.
  const monthly = (today.getTime() - from.getTime()) / 86400000 > 62;
  const key = (d: Date) =>
    monthly
      ? d.toLocaleDateString("pt-BR", { month: "2-digit", year: "2-digit" })
      : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const series = new Map<string, number>();
  for (let d = from; d <= today; d = addDays(d, 1)) series.set(key(d), 0);
  for (const o of sales) series.set(key(saleDate(o)), (series.get(key(saleDate(o))) || 0) + o.totalCents);

  return {
    sales: [...sales].sort((a, b) => saleDate(b).getTime() - saleDate(a).getTime()),
    current: totals(sales),
    previous: days ? totals(before) : null,
    products,
    categories,
    payments,
    series: [...series].map(([label, cents]) => ({ label, cents })),
    monthly,
  };
}

/** Vendas fictícias só para apresentação: ficam na memória e nunca são gravadas. */
export function sampleData(data: LocalData, catalog: LocalProduct[], now = new Date()): LocalData {
  const source = data.products.length ? data.products : catalog;
  // Custo fictício de 68% do preço, apenas para o exemplo mostrar lucro.
  const products = source.map((p) => ({ ...p, costCents: Math.round(p.priceCents * 0.68), costKnown: true }));
  const sellable = products.filter((p) => p.active);
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const methods = ["pix", "pix", "credito", "debito", "dinheiro"] as const;
  const orders: LocalOrder[] = [];
  for (let day = 59; day >= 0 && sellable.length; day--) {
    for (let n = 2 + random(4); n > 0; n--) {
      const date = addDays(dayStart(now), -day);
      date.setHours(8 + random(10), random(60));
      if (date > now) date.setTime(now.getTime());
      const lines = Array.from({ length: 1 + random(3) }, () => {
        const p = sellable[random(sellable.length)];
        const qty = p.priceCents > 8000 ? 1 + random(2) : 1 + random(8);
        return {
          productId: p.id,
          qty,
          name: p.name,
          sku: p.sku,
          unit: p.unit,
          priceCents: p.priceCents,
          costCents: p.costCents,
          costKnown: true,
          totalCents: p.priceCents * qty,
        };
      });
      const total = lines.reduce((s, l) => s + l.totalCents, 0);
      const id = "exemplo-" + orders.length;
      orders.push({
        id,
        number: "EX-" + String(orders.length + 1).padStart(4, "0"),
        channel: random(3) ? "pdv" : "loja",
        status: "concluida",
        lines,
        subtotalCents: total,
        discountCents: 0,
        totalCents: total,
        customer: null,
        createdAt: date.toISOString(),
        paidAt: date.toISOString(),
        payments: [{ method: methods[random(methods.length)], amountCents: total }],
        changeCents: 0,
        sync: "local",
        syncKey: id,
      });
    }
  }
  return { ...data, products, orders, cash: [] };
}
