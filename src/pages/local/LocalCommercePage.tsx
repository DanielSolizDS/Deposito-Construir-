import { useEffect, useRef, useState } from "react";
import {
  ShoppingCart,
  Store,
  MonitorSmartphone,
  Package,
  Receipt,
  Settings,
  Lock,
  X,
  Plus,
  Printer,
  LayoutDashboard,
  Download,
  RefreshCw,
  Upload,
  LogOut,
  ArrowLeft,
} from "lucide-react";
import {
  browserCommerce,
  available,
  cashBalance,
  emptyLocalData,
  LOCAL_EVENT,
  LOCAL_KEY,
  type LocalData,
  type LocalItem,
  type LocalOrder,
  type LocalPayment,
  type LocalProduct,
} from "../../local/commerce.ts";
import { Dashboard } from "./Dashboard.tsx";
import { buildXlsx } from "../../utils/xlsx.ts";
import { readXlsx } from "../../utils/readXlsx.ts";
import { parseProducts, templateSheets } from "../../local/productSheet.ts";
import { demoDetails, demoProducts } from "../../local/demoCatalog.ts";
import { lineTotalCents } from "../../../shared/commerce.ts";
import {
  formatBRL,
  formatQtyBR,
  formatDateTimeBR,
} from "../../utils/format.ts";
import { apiFetch, configureApiBase, getApiBase } from "../../utils/api.ts";
import { useAuth } from "../../context/AuthContext.tsx";
import {
  downloadPrintPdf,
  triggerPrint,
  type PrintableDoc,
} from "../../utils/print.ts";

type View =
  "loja" | "pedidos" | "pdv" | "produtos" | "resumo" | "configuracoes";
const real = (value: FormDataEntryValue | null) => {
  const number = Number(String(value || "0").replace(",", "."));
  if (!Number.isFinite(number) || number < 0)
    throw new Error("Informe um valor positivo válido.");
  return Math.round(number * 100);
};
const quantity = (value: FormDataEntryValue | null) =>
  Number(String(value || "").replace(",", "."));
const paymentNames = {
  dinheiro: "Dinheiro",
  pix: "PIX confirmado",
  debito: "Débito confirmado",
  credito: "Crédito confirmado",
};
const download = (filename: string, content: string) => {
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const tabs: { id: View; name: string; icon: typeof Store }[] = [
  { id: "loja", name: "Loja", icon: Store },
  { id: "pedidos", name: "Pedidos", icon: Receipt },
  { id: "pdv", name: "Caixa (PDV)", icon: MonitorSmartphone },
  { id: "produtos", name: "Produtos e estoque", icon: Package },
  { id: "resumo", name: "Painel administrativo", icon: LayoutDashboard },
  { id: "configuracoes", name: "Configurações", icon: Settings },
];

// Foto reduzida no próprio aparelho: cabe no armazenamento do navegador.
async function readPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.75);
}

export function LocalCommercePage({
  onNavigate,
  standalone = false,
}: {
  onNavigate: (path: string) => void;
  standalone?: boolean;
}) {
  const { user, login } = useAuth();
  const [connectionModal, setConnectionModal] = useState(false);
  const [repository] = useState(() => browserCommerce());
  const [data, setData] = useState<LocalData>(() => {
    try {
      return repository.read();
    } catch {
      return emptyLocalData();
    }
  });
  const [readError, setReadError] = useState(() => {
    try {
      repository.read();
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  });
  const openPanel = standalone && window.location.hash === "#painel";
  const openPdv = openPanel || (standalone && window.location.hash === "#pdv");
  const firstView: View = openPanel ? "resumo" : "pdv";
  const [locked, setLocked] = useState(() => !repository.isUnlocked());
  const [view, setView] = useState<View>(openPdv && !locked ? firstView : "loja");
  const [accessModal, setAccessModal] = useState(openPdv && locked);
  const [desiredView, setDesiredView] = useState<View>(firstView);
  const [cartModal, setCartModal] = useState(false);
  const [productModal, setProductModal] = useState<LocalProduct | null | false>(
    false,
  );
  const [receipt, setReceipt] = useState<LocalOrder | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const payLines = data.pdvPayments;
  const receivingOrder = data.pdvOrderId;
  const [pin, setPin] = useState("");
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [cashAction, setCashAction] = useState<
    "open" | "close" | "movement" | null
  >(null);
  const selectedOrder = data.orders.find(
    (o) => o.id === receivingOrder && o.status === "pendente",
  );
  const cash = data.cash.find((c) => !c.closedAt);
  // Foto cadastrada pela loja; sem ela, a ilustração do catálogo de demonstração.
  const photo = (p: LocalProduct) => {
    if (p.image?.startsWith("data:image/")) return p.image;
    const demo = standalone ? demoDetails.get(p.id) : undefined;
    return demo ? `../src/assets/images/${demo.image}` : null;
  };
  const thumb = (id: string) => {
    const p = data.products.find((item) => item.id === id);
    const source = p && photo(p);
    return source ? <img className="local-thumb" src={source} alt="" /> : null;
  };
  const refresh = () => {
    try {
      setData(repository.read());
      setReadError("");
    } catch (e) {
      setReadError((e as Error).message);
    }
  };
  useEffect(() => {
    const changed = (event: StorageEvent | Event) => {
      if (!("key" in event) || event.key === LOCAL_KEY) refresh();
    };
    window.addEventListener("storage", changed);
    window.addEventListener(LOCAL_EVENT, changed);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener(LOCAL_EVENT, changed);
    };
  }, []);
  const run = async (work: () => unknown | Promise<unknown>, success = "") => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      refresh();
      setNotice(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const sheetInput = useRef<HTMLInputElement>(null);
  const downloadTemplate = () => {
    const categories = [...new Set(data.products.map((p) => p.category))].sort();
    const url = URL.createObjectURL(new Blob([buildXlsx(templateSheets(categories))]));
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-produtos.xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importSheet = async (file: File) => {
    let done = "";
    await run(async () => {
      if (file.size > 5 * 1024 * 1024) throw new Error("O arquivo passa de 5 MB.");
      const sheets = await readXlsx(new Uint8Array(await file.arrayBuffer()));
      const plan = parseProducts(sheets, repository.read());
      if (plan.errors.length)
        throw new Error("Nada foi importado. " + plan.errors.slice(0, 5).join(" "));
      if (!plan.products.length) {
        done = "Nenhuma mudança: os produtos da planilha já estão iguais.";
        return;
      }
      if (!window.confirm(`Importar a planilha? Produtos novos: ${plan.added}. Atualizados: ${plan.updated}.`))
        return;
      repository.importSheetProducts(plan.products);
      done = `Planilha importada. Produtos novos: ${plan.added}. Atualizados: ${plan.updated}.`;
    });
    if (done) setNotice(done);
  };

  useEffect(() => {
    const overlay = document.querySelector<HTMLElement>(".local-overlay");
    if (!overlay) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () =>
      Array.from(
        overlay.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]',
        ),
      ).filter((el) => el.offsetParent !== null);
    (
      overlay.querySelector<HTMLElement>(
        'input:not([type="checkbox"]),select',
      ) || controls()[0]
    )?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const elements = controls();
        if (!elements.length) return;
        if (event.shiftKey && document.activeElement === elements[0]) {
          event.preventDefault();
          elements.at(-1)?.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === elements.at(-1)
        ) {
          event.preventDefault();
          elements[0]?.focus();
        }
      }
      if (event.key === "Escape") {
        setAccessModal(false);
        setCartModal(false);
        setProductModal(false);
        setReceipt(null);
        setCashAction(null);
        setConnectionModal(false);
        setPin("");
      }
    };
    document.addEventListener("keydown", handler);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [
    accessModal,
    cartModal,
    productModal,
    receipt,
    cashAction,
    connectionModal,
  ]);
  const setPayLines = (payments: LocalPayment[]) =>
    run(() => repository.savePaymentDraft(payments, data.pdvDiscountCents));
  const setDraftDiscount = (raw: string) => {
    try {
      repository
        .savePaymentDraft(data.pdvPayments, real(raw))
        .catch((e) => setError(e.message));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const [catalogPage, setCatalogPage] = useState(1);
  useEffect(() => setCatalogPage(1), [query, category]);
  // Quem abre o caixa pelo site já encontra o mesmo catálogo de demonstração da loja.
  useEffect(() => {
    if (openPdv && !locked && !readError && !data.products.length)
      run(() => repository.loadDemoCatalog(demoProducts));
  }, [locked]);
  // Frente de caixa: relógio, prévia do troco e atalhos de teclado.
  const [now, setNow] = useState(() => new Date());
  const [typed, setTyped] = useState<string | null>(null);
  const [method, setMethod] = useState<LocalPayment["method"]>("dinheiro");
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(
    () => setTyped(null),
    [data.pdv, data.pdvPayments, data.pdvDiscountCents, data.pdvOrderId],
  );
  useEffect(() => {
    if (view !== "pdv") return;
    const shortcut = (event: KeyboardEvent) => {
      const target = {
        F2: "#pos-search",
        F4: "#pos-discount",
        F8: "#pos-received",
        F9: "#pos-finish",
      }[event.key];
      if (!target || document.querySelector(".local-overlay")) return;
      event.preventDefault();
      const el = document.querySelector<HTMLElement>(target);
      if (event.key === "F9") el?.click();
      else {
        el?.focus();
        (el as HTMLInputElement | null)?.select();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [view]);
  const filteredProducts = data.products.filter(
    (p) =>
      p.active &&
      (!category || p.category === category) &&
      [p.name, p.sku, p.category, p.barcode]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const catalogPages = Math.max(1, Math.ceil(filteredProducts.length / 12));
  const currentPage = Math.min(catalogPage, catalogPages);
  const go = (next: View) => {
    setError("");
    setNotice("");
    if (next !== "loja" && locked) {
      setDesiredView(next);
      setAccessModal(true);
      return;
    }
    setView(next);
    setQuery("");
    setCategory("");
  };
  const updateItems = (kind: "cart" | "pdv", id: string, qty: number) =>
    run(() =>
      repository.setItems(kind, [
        ...data[kind].filter((i) => i.productId !== id),
        ...(qty > 0 ? [{ productId: id, qty }] : []),
      ]),
    );
  const add = (kind: "cart" | "pdv", p: LocalProduct) =>
    updateItems(
      kind,
      p.id,
      Math.round(
        ((data[kind].find((i) => i.productId === p.id)?.qty || 0) +
          (p.fraction ? (p.unit === "m³" ? 0.5 : 0.1) : 1)) *
          100,
      ) / 100,
    );
  const itemsTotal = (items: LocalItem[]) =>
    items.reduce((n, i) => {
      const p = data.products.find((p) => p.id === i.productId);
      return n + (p ? lineTotalCents(p.priceCents, i.qty) : 0);
    }, 0);
  const activeItems = selectedOrder ? selectedOrder.lines : data.pdv;
  const activeTotal = selectedOrder?.totalCents ?? itemsTotal(data.pdv);
  const receiptDoc = (o: LocalOrder): PrintableDoc => ({
    filename: o.number + ".pdf",
    title: "Comprovante " + o.number,
    pageSize: "80mm",
    lines: [
      { kind: "title", text: data.company.name, align: "center" },
      ...(data.company.address
        ? [{ kind: "subtitle" as const, text: data.company.address }]
        : []),
      { kind: "subtitle", text: "COMPROVANTE NÃO FISCAL" },
      {
        kind: "text",
        text:
          o.status === "concluida"
            ? "VENDA RECEBIDA"
            : o.status === "cancelado"
              ? "CANCELADO"
              : "PEDIDO AINDA NÃO PAGO",
        bold: true,
      },
      {
        kind: "text",
        text: o.number + " · " + formatDateTimeBR(o.paidAt || o.createdAt),
      },
      { kind: "text", text: o.customer?.name || "Consumidor final" },
      ...o.lines.map((l) => ({
        kind: "kv" as const,
        left: `${formatQtyBR(l.qty)} ${l.unit} ${l.name}`,
        right: formatBRL(l.totalCents),
      })),
      { kind: "kv", left: "Desconto", right: formatBRL(o.discountCents) },
      { kind: "total", left: "Total", right: formatBRL(o.totalCents) },
      ...o.payments.map((p) => ({
        kind: "kv" as const,
        left: paymentNames[p.method],
        right: formatBRL(p.amountCents),
      })),
      { kind: "kv", left: "Troco", right: formatBRL(o.changeCents) },
      {
        kind: "text",
        text:
          o.sync === "confirmado"
            ? "Registrado no sistema conectado"
            : "Registrado neste navegador",
      },
      { kind: "subtitle", text: "Não substitui NF-e ou NFC-e." },
    ],
  });
  const importCatalog = () =>
    run(async () => {
      if (!user)
        throw new Error(
          "Entre no sistema conectado antes de importar o catálogo.",
        );
      let after = 0;
      const products: LocalProduct[] = [];
      for (let page = 0; page < 100; page++) {
        const res = await apiFetch<{
          items: any[];
          nextAfter: number | null;
          company: LocalData["company"];
        }>(`/api/pdv/catalog?after=${after}`);
        for (const p of res.items)
          products.push({
            id: "sistema-" + p.id,
            serverId: p.id,
            name: p.name,
            sku: p.sku,
            barcode: p.barcode || "",
            category: p.category_name || "",
            unit: p.unit,
            fraction: Boolean(p.allow_fraction),
            priceCents: p.effective_price_cents,
            costCents: p.cost_cents ?? 0,
            costKnown: Number.isSafeInteger(p.cost_cents),
            stock: p.available_stock,
            active: true,
          });
        if (!res.nextAfter) break;
        after = res.nextAfter;
      }
      await repository.importProducts(products);
    }, "Catálogo recebido. O estoque dos produtos que você já cadastrou foi preservado.");
  const syncSales = () =>
    run(async () => {
      if (!user)
        throw new Error(
          "Entre no sistema conectado e abra o caixa antes de enviar as vendas.",
        );
      const reg = await apiFetch<{ register: { id: number } | null }>(
        "/api/pdv/register/current",
      );
      if (!reg.register)
        throw new Error(
          "Abra o caixa no sistema conectado antes de enviar as vendas.",
        );
      let count = 0;
      for (const order of repository
        .read()
        .orders.filter(
          (o) => o.status === "concluida" && o.sync !== "confirmado",
        )) {
        try {
          const snapshot = repository.read();
          const resolvedLines = order.lines.map((l) => ({
            ...l,
            serverId:
              l.serverId ||
              snapshot.products.find(
                (p) => p.id === l.productId && p.sku === l.sku,
              )?.serverId,
          }));
          if (resolvedLines.some((l) => !l.serverId))
            throw new Error(
              "Vincule os produtos ao catálogo do sistema antes de enviar esta venda.",
            );
          const current = await apiFetch<{ register: { id: number } | null }>(
            "/api/pdv/register/current",
          );
          if (current.register?.id !== reg.register.id)
            throw new Error(
              "O caixa do sistema mudou. Confira antes de continuar.",
            );
          const byMethod = new Map<string, number>();
          for (const pay of order.payments) {
            const method = pay.method === "pix" ? "pix_maquininha" : pay.method;
            byMethod.set(method, (byMethod.get(method) || 0) + pay.amountCents);
          }
          const payload = {
            status: "concluida",
            items: resolvedLines.map((l) => ({
              product_id: l.serverId,
              qty: l.qty,
              discount_cents: 0,
            })),
            discount_cents: order.discountCents,
            payments: Array.from(byMethod, ([method, amount_cents]) => ({
              method,
              amount_cents,
            })),
            customer_doc_note: "",
            fiscal_doc_type: "CUPOM_NAO_FISCAL",
            delivery: { enabled: false },
            expected_total_cents: order.totalCents,
            expected_register_id: reg.register.id,
          };
          const context = await repository.beginSync(order.id, {
            operatorId: user.id,
            origin: getApiBase() || location.origin,
            registerId: reg.register.id,
            payload: JSON.stringify(payload),
          });
          if (!context) throw new Error("Venda já enviada.");
          const response = await apiFetch<{ sale: { id: number } }>(
            "/api/pdv/sales",
            {
              method: "POST",
              headers: { "Idempotency-Key": "local-" + order.syncKey },
              body: context.payload,
            },
          );
          await repository.markSync(order.id, { id: response.sale.id });
          count++;
        } catch (e) {
          const err = e as Error & { status?: number };
          await repository.markSync(order.id, {
            error: err.message,
            uncertain: Boolean(
              repository.read().orders.find((o) => o.id === order.id)
                ?.syncContext,
            ),
          });
          throw new Error(`${order.number}: ${err.message}`);
        }
      }
      setNotice(`${count} venda(s) confirmada(s) no sistema.`);
    });
  if (readError)
    return (
      <div className="local-workspace local-failure">
        <h1>Seus dados precisam de atenção</h1>
        <p>{readError}</p>
        <button
          onClick={() =>
            download(
              "dados-locais-recuperacao.json",
              localStorage.getItem(LOCAL_KEY) || "",
            )
          }
        >
          Exportar dados para recuperação
        </button>
        <button onClick={() => onNavigate("/")}>Voltar à loja</button>
      </div>
    );
  return (
    <div className="local-workspace">
      <header className="local-header">
        <button className="local-brand" onClick={() => go("loja")}>
          <Store size={27} />
          <span>
            {data.company.name}
            <small>Loja e caixa no mesmo lugar</small>
          </span>
        </button>
        <div className="local-header-actions">
          <span className="local-badge">Dados deste navegador</span>
          <button
            onClick={() => setCartModal(true)}
            aria-label="Abrir carrinho local"
          >
            <ShoppingCart size={18} />
            Carrinho ({data.cart.length})
          </button>
          {locked ? (
            <button
              onClick={() => {
                setDesiredView("pdv");
                setAccessModal(true);
              }}
            >
              <Lock size={16} />
              Acesso da loja
            </button>
          ) : (
            <button
              onClick={() => {
                repository.lock();
                setLocked(true);
                setView("loja");
              }}
            >
              <LogOut size={16} />
              Bloquear
            </button>
          )}
          <button onClick={() => onNavigate("/")}>
            <ArrowLeft size={16} />
            Site principal
          </button>
        </div>
      </header>
      <nav className="local-nav" aria-label="Menu da loja e do PDV">
        {tabs.map(({ id, name, icon: Icon }) => (
          <button
            key={id}
            aria-current={view === id ? "page" : undefined}
            onClick={() => go(id)}
          >
            <Icon size={17} />
            {name}
          </button>
        ))}
      </nav>
      <main className={view === "pdv" ? "local-main is-pos" : "local-main"}>
        {view !== "resumo" && (
          <div className="local-mode-note">
            Produtos, pedidos e caixa são compartilhados entre as abas deste
            navegador. Para compras de outros dispositivos e pagamento online,{" "}
            <button onClick={() => onNavigate("/catalogo")}>
              acesse a loja conectada
            </button>
            .
          </div>
        )}
        {notice && (
          <div role="status" className="local-notice">
            {notice}
          </div>
        )}
        {error && (
          <div role="alert" className="local-error">
            {error}
          </div>
        )}
        {view === "loja" && (
          <>
            <div className="local-page-title">
              <div>
                <p>COMPRAR MATERIAIS</p>
                <h1>O que você precisa para sua obra?</h1>
                <span>Escolha os produtos e reserve para retirada.</span>
              </div>
              <button className="primary" onClick={() => setCartModal(true)}>
                <ShoppingCart size={18} />
                Ver carrinho
              </button>
            </div>
            <div className="local-filters">
              <label>
                Pesquisar produto
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Nome, código ou categoria"
                />
              </label>
              <label>
                Categoria
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">Todas as categorias</option>
                  {[
                    ...new Set(
                      data.products.map((p) => p.category).filter(Boolean),
                    ),
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="local-product-grid">
              {filteredProducts
                .slice((currentPage - 1) * 12, currentPage * 12)
                .map((p) => {
                  const demo = standalone ? demoDetails.get(p.id) : undefined;
                  return (
                  <article className="local-card" key={p.id}>
                    <div className="local-product-icon">
                      {photo(p) ? (
                        <img src={photo(p)!} alt="" loading="lazy" />
                      ) : (
                        <Package size={34} />
                      )}
                    </div>
                    <small>{p.category || "Materiais de construção"}</small>
                    <h2>{p.name}</h2>
                    <span className="muted">
                      {p.sku} · {p.unit}
                    </span>
                    {demo && <p>{demo.description}</p>}
                    <strong className="local-price">
                      {formatBRL(p.priceCents)} <small>/ {p.unit}</small>
                    </strong>
                    <p>
                      {formatQtyBR(available(data, p))} {p.unit} disponível
                      {demo && " · Demonstração"}
                    </p>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        available(data, p) <
                          (p.fraction ? (p.unit === "m³" ? 0.5 : 0.1) : 1)
                      }
                      onClick={() => add("cart", p)}
                    >
                      Adicionar ao carrinho
                    </button>
                  </article>
                  );
                })}
            </div>
            {catalogPages > 1 && (
              <nav className="local-inline" aria-label="Páginas da loja">
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCatalogPage(currentPage - 1)}
                >
                  Anterior
                </button>
                <span>
                  Página {currentPage} de {catalogPages}
                </span>
                <button
                  disabled={currentPage >= catalogPages}
                  onClick={() => setCatalogPage(currentPage + 1)}
                >
                  Próxima
                </button>
              </nav>
            )}
            {!filteredProducts.length && data.products.length > 0 && (
              <p className="local-empty">
                Nenhum produto encontrado. Altere a busca ou a categoria.
              </p>
            )}
            {!data.products.length && (
              <div className="local-empty">
                <Package size={42} />
                <h2>Seu catálogo começa aqui</h2>
                <p>
                  Entre no acesso da loja e cadastre seus produtos ou importe o
                  catálogo do sistema.
                </p>
                <button className="primary" onClick={() => go("produtos")}>
                  Cadastrar produtos
                </button>
              </div>
            )}
          </>
        )}
        {view === "produtos" && (
          <>
            <div className="local-page-title">
              <div>
                <p>CADASTRO</p>
                <h1>Produtos e estoque</h1>
                <span>Os mesmos produtos aparecem na loja e no caixa.</span>
              </div>
              <div className="local-inline local-actions">
                {standalone && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(
                        () => repository.loadDemoCatalog(demoProducts),
                        "Catálogo de demonstração disponível neste navegador.",
                      )
                    }
                  >
                    Carregar catálogo de demonstração
                  </button>
                )}
                <button disabled={busy} onClick={downloadTemplate}>
                  <Download size={17} />
                  Baixar planilha modelo
                </button>
                <button disabled={busy} onClick={() => sheetInput.current?.click()}>
                  <Upload size={17} />
                  Importar planilha
                </button>
                <input
                  ref={sheetInput}
                  type="file"
                  accept=".xlsx"
                  hidden
                  aria-label="Arquivo da planilha"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) importSheet(file);
                  }}
                />
                <button disabled={busy} onClick={importCatalog}>
                  <RefreshCw size={17} />
                  Importar do sistema
                </button>
                <button
                  className="primary"
                  onClick={() => setProductModal(null)}
                >
                  <Plus size={17} />
                  Novo produto
                </button>
              </div>
            </div>
            <div className="local-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th>Preço</th>
                    <th>Estoque</th>
                    <th>Reservado</th>
                    <th>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {data.products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="local-stock-name">
                          {photo(p) ? (
                            <img src={photo(p)!} alt="" loading="lazy" />
                          ) : (
                            <Package size={28} />
                          )}
                          <span>
                            <strong>{p.name}</strong>
                            <small>
                              {p.sku} · {p.active ? "Ativo" : "Inativo"}
                            </small>
                          </span>
                        </div>
                      </td>
                      <td>
                        {formatBRL(p.priceCents)} / {p.unit}
                      </td>
                      <td>
                        {formatQtyBR(p.stock)} {p.unit}
                      </td>
                      <td>
                        {formatQtyBR(p.stock - available(data, p))} {p.unit}
                      </td>
                      <td>
                        <button onClick={() => setProductModal(p)}>
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {view === "pdv" && (() => {
          const paid = payLines.reduce((n, p) => n + p.amountCents, 0);
          const total = selectedOrder
            ? activeTotal
            : Math.max(0, activeTotal - data.pdvDiscountCents);
          const due = Math.max(0, total - paid);
          const receivedText = typed ?? (due / 100).toFixed(2);
          let change = 0;
          try {
            if (method === "dinheiro")
              change = Math.max(0, real(receivedText) - due);
          } catch {
            change = 0;
          }
          const categories = [
            ...new Set(
              data.products
                .filter((p) => p.active && p.category)
                .map((p) => p.category),
            ),
          ];
          const found = data.products.filter(
            (p) =>
              p.active &&
              (!category || p.category === category) &&
              [p.name, p.sku, p.barcode]
                .join(" ")
                .toLowerCase()
                .includes(query.toLowerCase()),
          );
          return (
          <div className="pos">
            <div className="pos-bar">
              <span className={cash ? "pos-badge open" : "pos-badge"}>
                {cash ? "CAIXA ABERTO" : "CAIXA FECHADO"}
              </span>
              <div className="pos-title">
                <h1>Caixa (PDV)</h1>
                <span>
                  {cash
                    ? `Caixa aberto · Dinheiro esperado: ${formatBRL(cashBalance(cash))}`
                    : "Caixa fechado. Abra para receber uma venda."}
                </span>
              </div>
              <time>{formatDateTimeBR(now.toISOString())}</time>
              <div className="local-inline">
                {cash ? (
                  <>
                    <button onClick={() => setCashAction("movement")}>
                      Retirar / adicionar dinheiro
                    </button>
                    <button onClick={() => setCashAction("close")}>
                      Fechar caixa
                    </button>
                  </>
                ) : (
                  <button
                    className="primary"
                    onClick={() => setCashAction("open")}
                  >
                    Abrir caixa
                  </button>
                )}
              </div>
            </div>
            <div className="pos-grid">
              <section className="pos-panel pos-catalog" aria-label="Produtos">
                <label>
                  Código de barras, nome ou SKU
                  <input
                    id="pos-search"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Digite ou use o leitor"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const match =
                          data.products.find(
                            (p) =>
                              p.active &&
                              (p.barcode === query ||
                                p.sku.toLowerCase() === query.toLowerCase()),
                          ) ?? (query && found.length === 1 ? found[0] : null);
                        if (match && !selectedOrder) {
                          add("pdv", match);
                          setQuery("");
                        }
                      }
                    }}
                  />
                </label>
                {categories.length > 1 && (
                  <div className="pos-categories">
                    {["", ...categories].map((c) => (
                      <button
                        key={c}
                        aria-pressed={category === c}
                        onClick={() => setCategory(c)}
                      >
                        {c || "Todos"}
                      </button>
                    ))}
                  </div>
                )}
                {!data.products.length && (
                  <div className="pos-empty">
                    <p>Nenhum produto cadastrado ainda.</p>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => repository.loadDemoCatalog(demoProducts),
                          "Catálogo de demonstração disponível neste navegador.",
                        )
                      }
                    >
                      Carregar produtos de demonstração
                    </button>
                  </div>
                )}
                <div className="local-product-list pos-tiles">
                  {found.slice(0, 60).map((p) => (
                    <button
                      key={p.id}
                      disabled={busy || Boolean(selectedOrder)}
                      onClick={() => add("pdv", p)}
                    >
                      {photo(p) && (
                        <img src={photo(p)!} alt="" loading="lazy" />
                      )}
                      <span>
                        {p.name}
                        <small>
                          {p.sku} · {formatQtyBR(available(data, p))} {p.unit}
                        </small>
                      </span>
                      <strong>{formatBRL(p.priceCents)}</strong>
                    </button>
                  ))}
                </div>
              </section>
              <section className="pos-panel pos-ticket" aria-label="Itens da venda">
                <div className="pos-ticket-head">
                  <h2>Itens da venda</h2>
                  <span>
                    {activeItems.length}{" "}
                    {activeItems.length === 1 ? "item" : "itens"}
                  </span>
                </div>
                {selectedOrder && (
                  <p className="local-notice">
                    Recebendo {selectedOrder.number} ·{" "}
                    {selectedOrder.customer?.name}
                    <button
                      onClick={() => run(() => repository.selectOrder(null))}
                    >
                      Sair do pedido
                    </button>
                  </p>
                )}
                {!activeItems.length && (
                  <p className="pos-empty">
                    Passe o leitor ou toque em um produto para começar.
                  </p>
                )}
                <div className="pos-lines">
                  {activeItems.map((i, index) => {
                    const p = data.products.find((p) => p.id === i.productId)!;
                    const unit =
                      "priceCents" in i ? Number(i.priceCents) : p.priceCents;
                    return (
                      <div key={i.productId}>
                        <b>{String(index + 1).padStart(2, "0")}</b>
                        <span>
                          {thumb(p.id)}
                          <strong>{p.name}</strong>
                          <small>
                            {formatBRL(unit)} / {p.unit}
                          </small>
                        </span>
                        <input
                          aria-label={`Quantidade no PDV de ${p.name}`}
                          type="number"
                          step={p.fraction ? "0.01" : "1"}
                          min={
                            p.fraction ? (p.unit === "m³" ? "0.5" : "0.1") : "1"
                          }
                          value={i.qty}
                          disabled={Boolean(selectedOrder)}
                          onChange={(e) => {
                            if (Number(e.target.value) > 0)
                              updateItems("pdv", p.id, Number(e.target.value));
                          }}
                        />
                        <em>{formatBRL(lineTotalCents(unit, i.qty))}</em>
                        {!selectedOrder && (
                          <button
                            aria-label={`Remover ${p.name} do PDV`}
                            onClick={() => updateItems("pdv", p.id, 0)}
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
              <section className="pos-panel pos-pay" aria-label="Pagamento da venda">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    run(async () => {
                      const discount =
                        selectedOrder?.discountCents ?? real(f.get("discount"));
                      const payments = [
                        ...payLines,
                        {
                          method: String(
                            f.get("method"),
                          ) as LocalPayment["method"],
                          amountCents: real(f.get("received")),
                        },
                      ].filter((p) => p.amountCents > 0);
                      const id = await repository.sell(
                        activeItems,
                        payments,
                        discount,
                        selectedOrder?.syncKey || data.pdvKey,
                        selectedOrder?.id,
                      );
                      setReceipt(
                        repository.read().orders.find((o) => o.id === id)!,
                      );
                      setPayLines([]);
                    }, "Venda salva. Estoque e caixa atualizados.");
                  }}
                >
                  <div className="local-total pos-total">
                    <span>Total dos produtos</span>
                    <strong>{formatBRL(total)}</strong>
                  </div>
                  <label>
                    Desconto (R$)
                    <input
                      id="pos-discount"
                      name="discount"
                      inputMode="decimal"
                      key={selectedOrder?.id || "draft"}
                      defaultValue={(
                        (selectedOrder?.discountCents ??
                          data.pdvDiscountCents) / 100
                      ).toFixed(2)}
                      onChange={(e) => setDraftDiscount(e.target.value)}
                      disabled={Boolean(selectedOrder)}
                    />
                  </label>
                  <fieldset className="pos-methods">
                    <legend>Forma de pagamento</legend>
                    {(
                      [
                        ["dinheiro", "Dinheiro"],
                        ["pix", "PIX já recebido"],
                        ["debito", "Débito já recebido"],
                        ["credito", "Crédito já recebido"],
                      ] as const
                    ).map(([value, label]) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="method"
                          value={value}
                          checked={method === value}
                          onChange={() => setMethod(value)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    Valor recebido (R$)
                    <input
                      id="pos-received"
                      name="received"
                      inputMode="decimal"
                      value={receivedText}
                      onChange={(e) => setTyped(e.target.value)}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <div className="pos-change">
                    <span>Troco</span>
                    <strong>{formatBRL(change)}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      try {
                        const form = e.currentTarget.form!;
                        const f = new FormData(form);
                        const amount = real(f.get("received"));
                        if (amount > 0)
                          setPayLines([
                            ...payLines,
                            {
                              method: String(
                                f.get("method"),
                              ) as LocalPayment["method"],
                              amountCents: amount,
                            },
                          ]);
                      } catch (err) {
                        setError((err as Error).message);
                      }
                    }}
                  >
                    Dividir pagamento / adicionar parcela
                  </button>
                  {payLines.map((p, i) => (
                    <p key={i}>
                      {paymentNames[p.method]}: {formatBRL(p.amountCents)}{" "}
                      <button
                        type="button"
                        aria-label={`Remover pagamento ${i + 1}`}
                        onClick={() =>
                          setPayLines(
                            payLines.filter((_, index) => index !== i),
                          )
                        }
                      >
                        Remover
                      </button>
                    </p>
                  ))}
                  <p className="muted">
                    PIX e cartão devem estar confirmados no banco ou na
                    maquininha. Este caixa não gera cobranças nem notas fiscais.
                  </p>
                  <button
                    id="pos-finish"
                    className="primary local-full pos-finish"
                    disabled={busy || !cash || !activeItems.length}
                  >
                    Concluir venda e calcular troco
                    <kbd aria-hidden="true">F9</kbd>
                  </button>
                </form>
              </section>
            </div>
            <p className="pos-keys" aria-hidden="true">
              <kbd>F2</kbd> Buscar produto <kbd>F4</kbd> Desconto <kbd>F8</kbd>{" "}
              Valor recebido <kbd>F9</kbd> Finalizar venda
            </p>
          </div>
          );
        })()}
        {view === "pedidos" && (
          <>
            <div className="local-page-title">
              <div>
                <p>ACOMPANHAMENTO</p>
                <h1>Pedidos e vendas</h1>
                <span>
                  Reservas da loja e vendas do caixa, sem misturar pendências
                  com recebimentos.
                </span>
              </div>
              <button disabled={busy} onClick={syncSales}>
                <RefreshCw size={17} />
                Enviar vendas ao sistema
              </button>
            </div>
            <div className="local-order-list">
              {data.orders.map((o) => (
                <article className="local-card" key={o.id}>
                  <div className="local-order-heading">
                    <strong>{o.number}</strong>
                    <span className={`local-status ${o.status}`}>
                      {o.status === "pendente"
                        ? "Aguardando retirada e pagamento"
                        : o.status === "concluida"
                          ? "Venda recebida"
                          : "Cancelado"}
                    </span>
                  </div>
                  <p>
                    {o.customer?.name || "Consumidor final"} ·{" "}
                    {formatDateTimeBR(o.createdAt)} ·{" "}
                    {o.channel === "loja" ? "Loja" : "PDV"}
                  </p>
                  <p className="local-order-lines">
                    {o.lines.map((l) => (
                      <span key={l.productId}>
                        {thumb(l.productId)}
                        {formatQtyBR(l.qty)} {l.unit} {l.name}
                      </span>
                    ))}
                  </p>
                  <strong>{formatBRL(o.totalCents)}</strong>
                  <p className="muted">
                    {o.sync === "confirmado"
                      ? `Confirmado no sistema · Venda #${o.serverSaleId}`
                      : o.sync === "revisar"
                        ? "Envio precisa de conferência"
                        : o.status === "concluida"
                          ? "Salvo neste navegador · envio ao sistema pendente"
                          : "Registrado neste navegador"}
                  </p>
                  {o.syncError && <p className="local-error">{o.syncError}</p>}
                  <div className="local-inline">
                    {o.status === "pendente" && (
                      <button
                        className="primary"
                        onClick={() =>
                          run(async () => {
                            await repository.selectOrder(o.id);
                            setView("pdv");
                          })
                        }
                      >
                        Receber no caixa
                      </button>
                    )}
                    <button onClick={() => setReceipt(o)}>
                      Ver comprovante
                    </button>
                    {o.status !== "cancelado" && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          const reason = window.prompt(
                            o.status === "concluida"
                              ? "Confirme a devolução dos valores ao cliente e informe o motivo:"
                              : "Motivo do cancelamento:",
                          );
                          if (reason)
                            run(
                              () => repository.cancel(o.id, reason),
                              "Operação cancelada. Estoque e caixa conferidos.",
                            );
                        }}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {!data.orders.length && (
                <div className="local-empty">
                  <Receipt size={38} />
                  <h2>Nenhum pedido ainda</h2>
                  <p>As reservas da loja e vendas do caixa aparecerão aqui.</p>
                </div>
              )}
            </div>
          </>
        )}
        {view === "resumo" && (
          <>
            <Dashboard data={data} onProducts={() => go("produtos")}>
              <h2>Fechamentos de caixa</h2>
            <div className="local-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Abertura</th>
                    <th>Esperado em dinheiro</th>
                    <th>Contado</th>
                    <th>Diferença</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cash.map((c) => (
                    <tr key={c.id}>
                      <td>
                        {formatDateTimeBR(c.openedAt)}
                        <small>{c.closedAt ? "Fechado" : "Aberto"}</small>
                      </td>
                      <td>{formatBRL(cashBalance(c))}</td>
                      <td>
                        {c.countedCents === undefined
                          ? "—"
                          : formatBRL(c.countedCents)}
                      </td>
                      <td>
                        {c.differenceCents === undefined
                          ? "—"
                          : formatBRL(c.differenceCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </Dashboard>
          </>
        )}
        {view === "configuracoes" && (
          <>
            <div className="local-page-title">
              <div>
                <p>ORGANIZAÇÃO</p>
                <h1>Configurações da loja</h1>
                <span>
                  Os dados ficam neste navegador. Exporte cópias regularmente.
                </span>
              </div>
            </div>
            <div className="local-two-cols">
              <section className="local-card">
                <h2>Dados do estabelecimento</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    run(
                      () =>
                        repository.updateCompany({
                          name: String(f.get("name")),
                          address: String(f.get("address")),
                          phone: String(f.get("phone")),
                        }),
                      "Dados atualizados.",
                    );
                  }}
                >
                  <label>
                    Nome da loja
                    <input
                      name="name"
                      defaultValue={data.company.name}
                      required
                    />
                  </label>
                  <label>
                    Endereço para retirada
                    <input name="address" defaultValue={data.company.address} />
                  </label>
                  <label>
                    Telefone
                    <input name="phone" defaultValue={data.company.phone} />
                  </label>
                  <button className="primary" disabled={busy}>
                    Salvar dados
                  </button>
                </form>
              </section>
              <section className="local-card">
                <h2>Trocar senha</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    run(async () => {
                      const next = String(f.get("next"));
                      if (next !== String(f.get("confirm")))
                        throw new Error("A confirmação não é igual à nova senha.");
                      await repository.changePin(String(f.get("current")), next);
                      form.reset();
                    }, "Senha alterada.");
                  }}
                >
                  {[
                    ["current", "Senha atual"],
                    ["next", "Nova senha (6 a 12 números)"],
                    ["confirm", "Repita a nova senha"],
                  ].map(([name, label]) => (
                    <label key={name}>
                      {label}
                      <input
                        name={name}
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        required
                      />
                    </label>
                  ))}
                  <button className="primary" disabled={busy}>
                    Trocar senha
                  </button>
                </form>
              </section>
              <section className="local-card">
                <h2>Backup e recuperação</h2>
                <p>
                  Inclui produtos, pedidos, vendas, caixa e histórico. Guarde o
                  arquivo em um lugar protegido.
                </p>
                <button
                  onClick={() =>
                    run(
                      () =>
                        download(
                          "construir-backup-local.json",
                          repository.export(),
                        ),
                      "Backup exportado.",
                    )
                  }
                >
                  <Download size={17} />
                  Exportar backup completo
                </button>
                <label>
                  Arquivo para restaurar
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => setBackupFile(e.target.files?.[0] || null)}
                  />
                </label>
                <button
                  disabled={!backupFile || busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Restaurar substitui os dados deste navegador. Uma cópia anterior será preservada. Continuar?",
                      )
                    )
                      run(async () => {
                        await repository.restore(await backupFile!.text());
                        setBackupFile(null);
                      }, "Backup restaurado.");
                  }}
                >
                  Restaurar backup
                </button>
                <h2>Integração com o sistema</h2>
                {standalone && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      run(() => {
                        const url = String(f.get("server")).trim();
                        configureApiBase(url || null);
                        localStorage.setItem("construir-server-url", url);
                        setConnectionModal(Boolean(url));
                      }, "Endereço do servidor salvo.");
                    }}
                  >
                    <label>
                      Endereço HTTPS do servidor
                      <input
                        name="server"
                        type="url"
                        defaultValue={getApiBase() || ""}
                        placeholder="https://sua-loja.com.br"
                      />
                    </label>
                    <button disabled={busy}>Salvar conexão</button>
                  </form>
                )}
                <p>
                  {user
                    ? `Conectado como ${user.name}.`
                    : "Entre com seu usuário do sistema para importar produtos e enviar vendas."}
                </p>
                <div className="local-inline">
                  <button onClick={() => setConnectionModal(true)}>
                    Conectar usuário do sistema
                  </button>
                  <button onClick={() => onNavigate("/admin/pdv")}>
                    Abrir caixa conectado
                  </button>
                </div>
                <p className="muted">
                  Os dados deste navegador não são compartilhados
                  automaticamente com outros dispositivos. Abrir a loja
                  conectada permite receber pedidos online de outros clientes.
                </p>
              </section>
            </div>
          </>
        )}
      </main>
      {connectionModal && (
        <div className="local-overlay">
          <section
            className="local-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connection-title"
          >
            <button
              className="local-close"
              aria-label="Fechar conexão"
              onClick={() => setConnectionModal(false)}
            >
              <X />
            </button>
            <h2 id="connection-title">Conectar ao sistema</h2>
            <p>
              Use o usuário autorizado da loja. A senha não será salva no
              navegador.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = new FormData(form);
                run(async () => {
                  await login(
                    String(f.get("email")),
                    String(f.get("password")),
                  );
                  form.reset();
                  setConnectionModal(false);
                }, "Usuário conectado. Agora você pode importar produtos e enviar vendas.");
              }}
            >
              <label>
                E-mail do sistema
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                />
              </label>
              <label>
                Senha do sistema
                <input
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                />
              </label>
              {error && (
                <p role="alert" className="local-error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                Conectar
              </button>
            </form>
          </section>
        </div>
      )}
      {accessModal && (
        <div className="local-overlay">
          <section
            className="local-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="access-title"
          >
            <button
              className="local-close"
              aria-label="Fechar acesso da loja"
              onClick={() => setAccessModal(false)}
            >
              <X />
            </button>
            <h2 id="access-title">
              {data.owner
                ? "Acesso da loja"
                : "Configurar a loja neste navegador"}
            </h2>
            <p>
              {data.owner
                ? "Informe sua senha numérica para abrir o caixa e administrar produtos."
                : "Crie uma senha numérica de 6 a 12 dígitos. Os produtos começam vazios para você cadastrar preços e estoque reais."}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  if (data.owner) await repository.unlock(pin);
                  else await repository.setup(pin, data.company);
                  setLocked(false);
                  setPin("");
                  setAccessModal(false);
                  setView(desiredView);
                }, "Acesso da loja liberado.");
              }}
            >
              <label>
                Senha da loja
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  minLength={6}
                  maxLength={12}
                  required
                />
              </label>
              {error && (
                <p role="alert" className="local-error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                {data.owner ? "Entrar" : "Criar acesso e começar"}
              </button>
            </form>
          </section>
        </div>
      )}
      {cartModal && (
        <div className="local-overlay">
          <section
            className="local-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
          >
            <button
              className="local-close"
              aria-label="Fechar carrinho"
              onClick={() => setCartModal(false)}
            >
              <X />
            </button>
            <h2 id="cart-title">Seu carrinho</h2>
            <div className="local-sale-lines">
              {data.cart.map((i) => {
                const p = data.products.find((p) => p.id === i.productId)!;
                return (
                  <div key={p.id}>
                    <span>
                      {thumb(p.id)}
                      <strong>{p.name}</strong>
                      <small>
                        {formatBRL(lineTotalCents(p.priceCents, i.qty))}
                      </small>
                    </span>
                    <label>
                      Quantidade
                      <input
                        aria-label={`Quantidade de ${p.name}`}
                        type="number"
                        min={
                          p.fraction ? (p.unit === "m³" ? "0.5" : "0.1") : "1"
                        }
                        step={p.fraction ? "0.01" : "1"}
                        value={i.qty}
                        onChange={(e) => {
                          if (Number(e.target.value) > 0)
                            updateItems("cart", p.id, Number(e.target.value));
                        }}
                      />
                    </label>
                    <button
                      aria-label={`Remover ${p.name}`}
                      onClick={() => updateItems("cart", p.id, 0)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="local-total">
              <span>Total</span>
              <strong>{formatBRL(itemsTotal(data.cart))}</strong>
            </div>
            <p>
              Pedido salvo neste navegador para pagamento e retirada na loja.
              Para comprar de outro dispositivo com pagamento online, use a loja
              conectada.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run(async () => {
                  await repository.placeOrder(
                    {
                      name: String(f.get("name")),
                      phone: String(f.get("phone")),
                    },
                    data.cartKey,
                  );
                  setCartModal(false);
                }, "Pedido reservado neste navegador. A loja pode recebê-lo na aba Pedidos.");
              }}
            >
              <label>
                Seu nome
                <input name="name" required minLength={3} />
              </label>
              <label>
                Telefone com DDD
                <input name="phone" inputMode="tel" required minLength={10} />
              </label>
              {error && (
                <p role="alert" className="local-error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy || !data.cart.length}>
                Reservar para retirada
              </button>
            </form>
          </section>
        </div>
      )}
      {productModal !== false && (
        <div className="local-overlay">
          <section
            className="local-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-title"
          >
            <button
              className="local-close"
              aria-label="Fechar cadastro de produto"
              onClick={() => setProductModal(false)}
            >
              <X />
            </button>
            <h2 id="product-title">
              {productModal ? "Editar produto" : "Novo produto"}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run(async () => {
                  const file = f.get("photo");
                  await repository.saveProduct({
                    image:
                      file instanceof File && file.size
                        ? await readPhoto(file)
                        : productModal?.image,
                    id: productModal?.id,
                    serverId: productModal?.serverId,
                    name: String(f.get("name")),
                    sku: String(f.get("sku")),
                    barcode: String(f.get("barcode")),
                    category: String(f.get("category")),
                    unit: String(f.get("unit")),
                    fraction: f.has("fraction"),
                    priceCents: real(f.get("price")),
                    costCents: real(f.get("cost")),
                    costKnown: String(f.get("cost")).trim() !== "",
                    stock: quantity(f.get("stock")),
                    active: f.has("active"),
                  });
                  setProductModal(false);
                }, "Produto salvo na loja e no caixa.");
              }}
            >
              <label>
                Foto do produto
                <input name="photo" type="file" accept="image/*" />
              </label>
              {productModal && photo(productModal) && (
                <img
                  className="local-photo-preview"
                  src={photo(productModal)!}
                  alt="Foto atual do produto"
                />
              )}
              <label>
                Nome do produto
                <input name="name" defaultValue={productModal?.name} required />
              </label>
              <div className="local-two-cols">
                <label>
                  SKU / código
                  <input name="sku" defaultValue={productModal?.sku} required />
                </label>
                <label>
                  Código de barras
                  <input name="barcode" defaultValue={productModal?.barcode} />
                </label>
              </div>
              <label>
                Categoria
                <input name="category" defaultValue={productModal?.category} />
              </label>
              <div className="local-two-cols">
                <label>
                  Unidade
                  <select
                    aria-label="Unidade"
                    name="unit"
                    defaultValue={productModal?.unit || "un"}
                  >
                    {[
                      "un",
                      "saco",
                      "caixa",
                      "kg",
                      "t",
                      "L",
                      "mt",
                      "m",
                      "barra",
                      "balde",
                      "chapa",
                      "kit",
                      "lata",
                      "pacote",
                      "par",
                      "peça",
                      "pote",
                      "rolo",
                      "m²",
                      "m³",
                    ].map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Estoque
                  <input
                    name="stock"
                    inputMode="decimal"
                    defaultValue={productModal?.stock ?? 0}
                    required
                  />
                </label>
                <label>
                  Preço de venda (R$)
                  <input
                    name="price"
                    inputMode="decimal"
                    defaultValue={
                      productModal
                        ? (productModal.priceCents / 100).toFixed(2)
                        : ""
                    }
                    required
                  />
                </label>
                <label>
                  Custo de compra (R$)
                  <input
                    name="cost"
                    inputMode="decimal"
                    defaultValue={
                      productModal?.costKnown
                        ? (productModal.costCents / 100).toFixed(2)
                        : ""
                    }
                    placeholder="Opcional"
                  />
                </label>
              </div>
              <label className="local-check">
                <input
                  name="fraction"
                  type="checkbox"
                  defaultChecked={productModal?.fraction}
                />
                Permitir quantidade fracionada
              </label>
              <label className="local-check">
                <input
                  name="active"
                  type="checkbox"
                  defaultChecked={productModal?.active ?? true}
                />
                Disponível para venda
              </label>
              {error && (
                <p role="alert" className="local-error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                Salvar produto
              </button>
            </form>
          </section>
        </div>
      )}
      {cashAction && (
        <div className="local-overlay">
          <section
            className="local-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cash-title"
          >
            <button
              className="local-close"
              aria-label="Fechar movimentação de caixa"
              onClick={() => setCashAction(null)}
            >
              <X />
            </button>
            <h2 id="cash-title">
              {cashAction === "open"
                ? "Abrir caixa"
                : cashAction === "close"
                  ? "Fechar caixa"
                  : "Movimentar dinheiro"}
            </h2>
            {cashAction === "close" && cash && (
              <p>
                Dinheiro esperado:{" "}
                <strong>{formatBRL(cashBalance(cash))}</strong>
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run(async () => {
                  const amount = real(f.get("amount"));
                  if (cashAction === "open") await repository.openCash(amount);
                  else if (cashAction === "close")
                    await repository.closeCash(amount);
                  else
                    await repository.moveCash(
                      String(f.get("type")) as "suprimento" | "sangria",
                      amount,
                      String(f.get("note")),
                    );
                  setCashAction(null);
                }, "Caixa atualizado.");
              }}
            >
              {cashAction === "movement" && (
                <label>
                  Operação
                  <select aria-label="Operação" name="type">
                    <option value="suprimento">Adicionar dinheiro</option>
                    <option value="sangria">Retirar dinheiro</option>
                  </select>
                </label>
              )}
              <label>
                {cashAction === "open"
                  ? "Dinheiro inicial para troco (R$)"
                  : cashAction === "close"
                    ? "Dinheiro contado no caixa (R$)"
                    : "Valor (R$)"}
                <input
                  name="amount"
                  inputMode="decimal"
                  required
                  defaultValue="0"
                />
              </label>
              {cashAction === "movement" && (
                <label>
                  Motivo
                  <input name="note" required minLength={3} />
                </label>
              )}
              {error && (
                <p role="alert" className="local-error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                Confirmar
              </button>
            </form>
          </section>
        </div>
      )}
      {receipt && (
        <div className="local-overlay">
          <section
            className="local-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-title"
          >
            <button
              className="local-close"
              aria-label="Fechar comprovante"
              onClick={() => setReceipt(null)}
            >
              <X />
            </button>
            <h2 id="receipt-title">{receipt.number}</h2>
            <p>
              Comprovante não fiscal ·{" "}
              {receipt.status === "concluida"
                ? "Venda recebida"
                : receipt.status === "cancelado"
                  ? "Cancelado"
                  : "Pedido ainda não pago"}
            </p>
            {receipt.lines.map((l) => (
              <p key={l.productId}>
                {formatQtyBR(l.qty)} {l.unit} · {l.name} —{" "}
                {formatBRL(l.totalCents)}
              </p>
            ))}
            <div className="local-total">
              <span>Total</span>
              <strong>{formatBRL(receipt.totalCents)}</strong>
            </div>
            <p>
              Troco: <strong>{formatBRL(receipt.changeCents)}</strong>
            </p>
            <div className="local-inline">
              <button onClick={() => triggerPrint(receiptDoc(receipt))}>
                <Printer size={17} />
                Imprimir
              </button>
              <button onClick={() => downloadPrintPdf(receiptDoc(receipt))}>
                <Download size={17} />
                Baixar PDF
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
