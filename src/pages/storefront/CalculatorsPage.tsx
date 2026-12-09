import { useEffect, useState } from "react";
import { Calculator, ShoppingCart, ClipboardList, Ruler } from "lucide-react";
import {
  CALCULATORS,
  calculateMaterials,
  type CalculatorKind,
  type FieldKey,
} from "../../../shared/calculators.ts";
import { minimumQuantity } from "../../../shared/commerce.ts";
import { apiFetch } from "../../utils/api.ts";
import { formatQtyBR } from "../../utils/format.ts";
import { useCart } from "../../context/CartContext.tsx";
import type { Product } from "../../types.ts";

const LABELS: Record<FieldKey, string> = {
  length: "Comprimento / altura (m)",
  width: "Largura (m)",
  depth: "Espessura (cm)",
  runs: "Trechos iguais",
  coats: "Número de demãos",
  yield: "Rendimento (m²/L/demão)",
  consumption: "Consumo por m²",
  coverage: "Cobertura por caixa (m²)",
};
export function CalculatorsPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [kind, setKind] = useState<CalculatorKind>("area");
  const [values, setValues] = useState<Partial<Record<FieldKey, string>>>({});
  const [waste, setWaste] = useState("10");
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [packageSize, setPackageSize] = useState("");
  const [notice, setNotice] = useState("");
  const [searchError, setSearchError] = useState("");
  const { addItem } = useCart();
  const config = CALCULATORS[kind];
  let result: ReturnType<typeof calculateMaterials> | null = null;
  let error = "";
  try {
    result = calculateMaterials(
      kind,
      Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
          key,
          Number(value?.replace(",", ".")),
        ]),
      ),
      Number(waste.replace(",", ".")),
    );
  } catch (e) {
    error = (e as Error).message;
  }
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setSearchError("");
      if (query.trim().length < 2) {
        setProducts([]);
        return;
      }
      try {
        const data = await apiFetch<{ items: Product[] }>(
          `/api/public/products?q=${encodeURIComponent(query.trim())}&limit=12`,
        );
        if (active) setProducts(data.items);
      } catch {
        if (active) {
          setProducts([]);
          setSearchError(
            "Não foi possível consultar os produtos. Tente novamente.",
          );
        }
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  const sameUnit =
    product &&
    (product.unit === config.unit ||
      (config.unit === "mt" && product.unit === "m"));
  const coverage = sameUnit ? 1 : Number(packageSize.replace(",", "."));
  const rawQty = result && coverage > 0 ? result.quantity / coverage : 0;
  const qty =
    product && rawQty > 0
      ? Math.max(
          minimumQuantity(product),
          product.allow_fraction
            ? Math.ceil(rawQty * 100 - 1e-9) / 100
            : Math.ceil(rawQty - 1e-9),
        )
      : 0;
  const stockOk =
    product && (product.allow_negative_stock || product.available_stock >= qty);
  const quoteText = result
    ? `${config.label}: ${formatQtyBR(result.quantity)} ${result.unit} (perdas: ${waste}%). Medidas: ${config.fields.map((key) => `${LABELS[key]}: ${values[key]}`).join("; ")}.${product && qty ? ` Produto: ${product.name}, SKU ${product.sku}: ${formatQtyBR(qty)} ${product.unit}.` : ""}`
    : "";
  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <header>
        <p className="text-xs font-semibold text-[var(--cor-texto-suave)] mb-2">
          PLANEJAMENTO / SUA OBRA
        </p>
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <Calculator
            aria-hidden="true"
            className="text-[var(--cor-primaria)]"
          />
          Calcular materiais
        </h1>
        <p className="text-sm text-[var(--cor-texto-suave)] mt-2">
          Use medidas reais e consulte o consumo indicado na ficha técnica do
          fabricante.
        </p>
      </header>
      <div className="grid lg:grid-cols-[250px_minmax(0,1fr)] gap-6">
        <nav
          aria-label="Tipos de cálculo"
          className="grid grid-cols-2 lg:flex lg:flex-col gap-1 self-start rounded-xl border border-[var(--cor-borda)] bg-white p-2"
        >
          {(
            Object.entries(CALCULATORS) as [CalculatorKind, typeof config][]
          ).map(([id, c]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === kind}
              onClick={() => {
                setKind(id);
                setValues({});
                setProduct(null);
                setPackageSize("");
                setNotice("");
              }}
              className={`text-left text-sm px-3 py-2.5 rounded-lg ${id === kind ? "bg-[var(--cor-grafite)] text-white" : "hover:bg-[var(--cor-fundo)]"}`}
            >
              {c.label}
            </button>
          ))}
        </nav>
        <section
          className="rounded-xl border border-[var(--cor-borda)] bg-white p-5 sm:p-7 space-y-6 min-w-0"
          aria-label={config.label}
        >
          <div className="flex flex-wrap gap-6 items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">{config.label}</h2>
              <p className="text-sm text-[var(--cor-texto-suave)] mt-1 max-w-lg">
                {config.formula}. Depois, aplicar a margem de perdas.
              </p>
            </div>
            <svg
              viewBox="0 0 200 120"
              width="180"
              height="108"
              role="img"
              aria-label={
                config.fields.includes("depth")
                  ? "Diagrama de comprimento, largura e espessura"
                  : "Diagrama das medidas da superfície"
              }
            >
              <path
                d="M20 35H140V95H20Z"
                fill="#fff1e6"
                stroke="#b34700"
                strokeWidth="2"
              />
              <path
                d="M20 35L55 15H175L140 35M140 95L175 75V15"
                fill="none"
                stroke="#b34700"
                strokeWidth="2"
              />
              <text x="55" y="111" fontSize="10">
                comprimento
              </text>
              <text x="39" y="29" fontSize="10">
                largura
              </text>
              <text x="145" y="65" fontSize="9">
                {config.fields.includes("depth") ? "espessura" : ""}
              </text>
            </svg>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {config.fields.map((key) => (
              <label key={key} className="text-sm font-semibold">
                {key === "consumption"
                  ? `Consumo (${config.unit}/m²${kind === "impermeabilizacao" ? "/demão" : ""})`
                  : LABELS[key]}
                <input
                  type="text"
                  inputMode="decimal"
                  value={values[key] || ""}
                  onChange={(e) => {
                    setValues((v) => ({ ...v, [key]: e.target.value }));
                    setNotice("");
                  }}
                  className="mt-2 block w-full h-11 px-3 rounded-lg border border-[var(--cor-borda)]"
                  placeholder={
                    ["consumption", "yield", "coverage"].includes(key)
                      ? "Consultar ficha técnica"
                      : "Informe a medida"
                  }
                />
              </label>
            ))}
            <label className="text-sm font-semibold">
              Margem de perdas (%)
              <input
                type="text"
                inputMode="decimal"
                value={waste}
                onChange={(e) => {
                  setWaste(e.target.value);
                  setNotice("");
                }}
                className="mt-2 block w-full h-11 px-3 rounded-lg border border-[var(--cor-borda)]"
              />
            </label>
          </div>
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-[var(--cor-grafite)] text-white p-5"
          >
            {result ? (
              <>
                <p className="text-sm text-gray-300">
                  Quantidade estimada com perdas e arredondamento para cima
                </p>
                <p className="text-3xl font-bold mt-2">
                  {formatQtyBR(result.quantity)}{" "}
                  <span className="text-lg">{result.unit}</span>
                </p>
                <p className="text-xs text-gray-300 mt-2">
                  Base sem perdas: {formatQtyBR(result.base)} {result.unit}
                </p>
              </>
            ) : (
              <p className="text-sm">{error}</p>
            )}
          </div>
          {kind === "telhas" && (
            <p className="text-xs">
              Informe a área inclinada do telhado. Desconte aberturas antes do
              cálculo de paredes e revestimentos.
            </p>
          )}
          <div className="space-y-3 border-t border-[var(--cor-borda)] pt-5">
            <h3 className="font-bold flex items-center gap-2">
              <Ruler size={18} />
              Usar um produto do catálogo
            </h3>
            <label className="block text-sm">
              Pesquisar por nome ou SKU
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="mt-2 w-full h-11 px-3 rounded-lg border border-[var(--cor-borda)]"
                placeholder="Digite ao menos 2 caracteres"
              />
            </label>
            {searchError && (
              <p role="alert" className="text-sm text-red-700">
                {searchError}
              </p>
            )}
            {products.length > 0 && (
              <label className="block text-sm">
                Produto
                <select
                  aria-label="Produto"
                  value={product?.id || ""}
                  onChange={(e) => {
                    setProduct(
                      products.find((p) => p.id === Number(e.target.value)) ||
                        null,
                    );
                    setPackageSize("");
                    setNotice("");
                  }}
                  className="block w-full h-11 px-2 mt-2 border border-[var(--cor-borda)] rounded-lg"
                >
                  <option value="">Selecione o produto correspondente</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.unit}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {product && !sameUnit && (
              <label className="block text-sm">
                Quantos {config.unit} há em cada {product.unit} de{" "}
                {product.name}?
                <input
                  type="text"
                  inputMode="decimal"
                  value={packageSize}
                  onChange={(e) => setPackageSize(e.target.value)}
                  placeholder="Informe a conversão da embalagem"
                  className="mt-2 w-full h-11 px-3 border border-[var(--cor-borda)] rounded-lg"
                />
              </label>
            )}
            {product && qty > 0 && (
              <p className="text-sm">
                Quantidade para compra:{" "}
                <strong>
                  {formatQtyBR(qty)} {product.unit}
                </strong>
                .{" "}
                {!stockOk &&
                  "Quantidade superior ao estoque disponível; solicite orçamento."}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!result || !product || !qty || !stockOk}
                onClick={() => {
                  if (product) {
                    addItem(product, qty);
                    setNotice("Produto adicionado ao carrinho.");
                  }
                }}
                className="h-11 px-4 rounded-lg bg-[var(--cor-primaria)] text-white font-semibold text-sm disabled:opacity-50 inline-flex items-center gap-2"
              >
                <ShoppingCart size={17} />
                Adicionar ao carrinho
              </button>
              <button
                type="button"
                disabled={!result}
                onClick={() => {
                  try {
                    sessionStorage.setItem("dc-quote-calculation", quoteText);
                    onNavigate("/orcamento");
                  } catch {
                    setNotice(
                      "Não foi possível transferir o cálculo. Copie o resultado para o orçamento.",
                    );
                  }
                }}
                className="h-11 px-4 border border-[var(--cor-borda)] rounded-lg text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2"
              >
                <ClipboardList size={17} />
                Solicitar orçamento
              </button>
            </div>
            <p role="status" className="text-sm">
              {notice}
            </p>
          </div>
          <p className="text-xs text-[var(--cor-texto-suave)]">
            Estimativa comercial. Consumo e perdas variam com o material,
            aplicação e superfície. O cálculo de concreto informa apenas volume;
            traço, resistência, estrutura e execução exigem orientação de
            profissional habilitado.
          </p>
        </section>
      </div>
    </div>
  );
}
