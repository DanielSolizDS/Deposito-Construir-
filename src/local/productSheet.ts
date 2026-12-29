/** Planilha modelo de produtos: gerar em branco, ler preenchida e conferir antes de importar. */
import type { LocalData, LocalProduct } from "./commerce.ts";
import type { Sheet } from "../utils/xlsx.ts";
import type { ReadSheet } from "../utils/readXlsx.ts";

const columns = [
  { key: "sku", title: "Código *", width: 16, help: "Obrigatório. Um código para cada produto. Ex.: CIM-10" },
  { key: "name", title: "Nome do produto *", width: 46, help: "Obrigatório para produto novo." },
  { key: "category", title: "Categoria", width: 26, help: "Ex.: Cimento e argamassa. Em branco: Outros." },
  { key: "unit", title: "Unidade", width: 12, help: "un, saco, m³, m², m, kg, lata, kit... Em branco: un." },
  { key: "price", title: "Preço de venda *", width: 18, help: "Obrigatório para produto novo. Ex.: 45,50" },
  { key: "cost", title: "Custo de compra", width: 18, help: "Quanto você paga. Serve para calcular o lucro. Ex.: 30,00" },
  { key: "stock", title: "Estoque", width: 12, help: "Quantidade que existe no depósito. Em branco em produto novo: 0." },
  { key: "barcode", title: "Código de barras", width: 20, help: "Opcional." },
] as const;
type Key = (typeof columns)[number]["key"];
const fractionalUnits = new Set(["m³", "m²", "m", "kg", "l"]);

export function templateSheets(categories: string[]): Sheet[] {
  return [
    { name: "Produtos", widths: columns.map((c) => c.width), rows: [columns.map((c) => c.title)] },
    {
      name: "Como preencher",
      widths: [22, 90],
      rows: [
        ["Coluna", "O que escrever"],
        ...columns.map((c) => [c.title, c.help]),
        [null, null],
        ["Passo 1", "Preencha a aba Produtos, um produto por linha, a partir da linha 2. Não mude os títulos."],
        ["Passo 2", "Salve em formato Excel (.xlsx)."],
        ["Passo 3", "No sistema, em Produtos e estoque, toque em Importar planilha."],
        ["Produto já cadastrado", "Repita o código dele e preencha só o que mudou. Célula em branco não altera nada."],
        ["Exemplo", "CIM-10 | Cimento CP II 50 kg | Cimento e argamassa | saco | 45,50 | 30,00 | 100"],
        ...(categories.length ? [["Categorias que já existem", categories.join(", ")]] : []),
      ],
    },
  ];
}

const normal = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\*/g, "")
    .trim()
    .toLowerCase();

/** Aceita número da célula ou texto como "45,50", "1.234,56" e "R$ 45". */
export function parseNumber(value: string | number): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  let s = value.replace(/r\$|\s/gi, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

export type ImportPlan = { products: LocalProduct[]; added: number; updated: number; errors: string[] };

export function parseProducts(
  sheets: ReadSheet[],
  data: LocalData,
  newId: () => string = () => crypto.randomUUID(),
): ImportPlan {
  const plan: ImportPlan = { products: [], added: 0, updated: 0, errors: [] };
  const sheet = sheets.find((s) => normal(s.name) === "produtos") ?? sheets[0];
  const header = (sheet?.rows[0] ?? []).map(normal);
  const at = Object.fromEntries(columns.map((c) => [c.key, header.indexOf(normal(c.title))])) as Record<Key, number>;
  if (at.sku < 0 || at.name < 0 || at.price < 0) {
    plan.errors.push("Esta não é a planilha modelo. Toque em Baixar planilha modelo e preencha nela.");
    return plan;
  }
  const bySku = new Map(data.products.map((p) => [p.sku.toUpperCase(), p]));
  const seen = new Set<string>();
  sheet.rows.slice(1).forEach((row, index) => {
    const cell = (key: Key) => {
      const value = at[key] < 0 ? "" : (row[at[key]] ?? "");
      return typeof value === "string" ? value.trim() : value;
    };
    if (columns.every((c) => cell(c.key) === "")) return;
    const fail = (message: string) => plan.errors.push(`Linha ${index + 2}: ${message}`);
    const sku = String(cell("sku")).toUpperCase().slice(0, 50);
    if (!sku) return fail("falta o código.");
    if (seen.has(sku)) return fail(`o código ${sku} está repetido.`);
    seen.add(sku);
    const old = bySku.get(sku);
    const text = (key: Key, fallback: string, max: number) => String(cell(key) || fallback).slice(0, max);
    const number = (key: Key, label: string) => {
      if (cell(key) === "") return undefined;
      const n = parseNumber(cell(key));
      if (n === null || n > 9999999) {
        fail(`${label} inválido.`);
        return null;
      }
      return n;
    };
    const price = number("price", "preço de venda");
    const cost = number("cost", "custo");
    const stock = number("stock", "estoque");
    if (price === null || cost === null || stock === null) return;
    const name = text("name", old?.name ?? "", 200);
    if (!name) return fail("falta o nome do produto.");
    if (!old && price === undefined) return fail("falta o preço de venda.");
    const unit = text("unit", old?.unit ?? "un", 15);
    const fraction = old && old.unit === unit ? old.fraction : fractionalUnits.has(unit.toLowerCase());
    const quantity = stock === undefined ? (old?.stock ?? 0) : Math.round(stock * 100) / 100;
    if (quantity > 999999) return fail("estoque grande demais.");
    if (!fraction && !Number.isInteger(quantity)) return fail(`o estoque em ${unit} precisa ser um número inteiro.`);
    const product: LocalProduct = {
      ...old,
      id: old?.id ?? newId(),
      sku,
      name,
      category: text("category", old?.category ?? "Outros", 80),
      unit,
      fraction,
      priceCents: price === undefined ? old!.priceCents : Math.round(price * 100),
      costCents: cost === undefined ? (old?.costCents ?? 0) : Math.round(cost * 100),
      costKnown: cost !== undefined ? true : old ? old.costKnown : false,
      stock: quantity,
      barcode: text("barcode", old?.barcode ?? "", 80),
      active: old?.active ?? true,
    };
    if (!old) plan.added++;
    else if ((Object.keys(product) as (keyof LocalProduct)[]).some((k) => product[k] !== old[k])) plan.updated++;
    else return;
    plan.products.push(product);
  });
  if (!plan.errors.length && !seen.size) plan.errors.push("A planilha está vazia. Preencha a aba Produtos.");
  return plan;
}
