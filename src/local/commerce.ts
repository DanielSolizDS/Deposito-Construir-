import { lineTotalCents, validateQuantity } from "../../shared/commerce.ts";

export const LOCAL_KEY = "construir-commerce-v1";
export const LOCAL_EVENT = "construir-local-change";
export type LocalProduct = {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string;
  fraction: boolean;
  priceCents: number;
  costCents: number;
  costKnown?: boolean;
  stock: number;
  active: boolean;
  serverId?: number;
  image?: string;
};
export type LocalItem = { productId: string; qty: number };
export type LocalPayment = {
  method: "dinheiro" | "pix" | "debito" | "credito";
  amountCents: number;
};
export type LocalLine = LocalItem & {
  name: string;
  sku: string;
  unit: string;
  priceCents: number;
  costCents: number;
  costKnown?: boolean;
  totalCents: number;
  serverId?: number;
};
export type LocalCustomer = { id: string; name: string; phone: string };
export type LocalOrder = {
  id: string;
  number: string;
  channel: "loja" | "pdv";
  status: "pendente" | "concluida" | "cancelado";
  lines: LocalLine[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  customer: LocalCustomer | null;
  createdAt: string;
  paidAt?: string;
  cancelledAt?: string;
  payments: LocalPayment[];
  changeCents: number;
  cashId?: string;
  sync: "local" | "pendente" | "confirmado" | "revisar";
  serverSaleId?: number;
  syncError?: string;
  syncKey: string;
  syncContext?: {
    operatorId: number;
    origin: string;
    registerId: number;
    payload: string;
  };
};
export type CashMovement = {
  id: string;
  type: "venda" | "devolucao" | "suprimento" | "sangria";
  amountCents: number;
  note: string;
  orderId?: string;
  at: string;
};
export type LocalCash = {
  id: string;
  openedAt: string;
  closedAt?: string;
  openingCents: number;
  countedCents?: number;
  expectedCents?: number;
  differenceCents?: number;
  movements: CashMovement[];
};
export type LocalData = {
  version: 1;
  revision: number;
  company: { name: string; address: string; phone: string };
  owner: { salt: string; hash: string } | null;
  products: LocalProduct[];
  customers: LocalCustomer[];
  orders: LocalOrder[];
  cash: LocalCash[];
  cart: LocalItem[];
  pdv: LocalItem[];
  cartKey: string;
  pdvKey: string;
  pdvPayments: LocalPayment[];
  pdvDiscountCents: number;
  pdvOrderId: string | null;
  audit: { id: string; action: string; at: string }[];
};
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const money = (value: number) => {
  if (!Number.isSafeInteger(value) || value < 0 || value > 1e12)
    throw new Error("Informe um valor válido em reais.");
  return value;
};
const text = (value: unknown, max = 200) =>
  String(value ?? "")
    .trim()
    .slice(0, max);
export const emptyLocalData = (): LocalData => ({
  version: 1,
  revision: 0,
  company: { name: "Depósito Construir", address: "", phone: "" },
  owner: null,
  products: [],
  customers: [],
  orders: [],
  cash: [],
  cart: [],
  pdv: [],
  cartKey: uid(),
  pdvKey: uid(),
  pdvPayments: [],
  pdvDiscountCents: 0,
  pdvOrderId: null,
  audit: [],
});
const sameItem = (items: LocalItem[]) => {
  const map = new Map<string, number>();
  if (!Array.isArray(items) || items.length > 200)
    throw new Error("Lista de produtos inválida.");
  for (const item of items) {
    if (
      !Number.isFinite(item.qty) ||
      item.qty <= 0 ||
      Math.abs(item.qty * 100 - Math.round(item.qty * 100)) > 1e-6
    )
      throw new Error("Use quantidades positivas com até duas casas decimais.");
    map.set(
      item.productId,
      (Math.round((map.get(item.productId) || 0) * 100) +
        Math.round(item.qty * 100)) /
        100,
    );
  }
  return Array.from(map, ([productId, qty]) => ({ productId, qty }));
};
export function reserved(
  data: LocalData,
  productId: string,
  exceptId?: string,
) {
  return data.orders
    .filter((o) => o.status === "pendente" && o.id !== exceptId)
    .flatMap((o) => o.lines)
    .filter((i) => i.productId === productId)
    .reduce((n, i) => Math.round((n + i.qty) * 100) / 100, 0);
}
export function available(
  data: LocalData,
  product: LocalProduct,
  exceptId?: string,
) {
  return (
    Math.round((product.stock - reserved(data, product.id, exceptId)) * 100) /
    100
  );
}
export function cashBalance(cash: LocalCash) {
  return (
    cash.openingCents +
    cash.movements.reduce(
      (sum, m) =>
        sum +
        (["sangria", "devolucao"].includes(m.type)
          ? -m.amountCents
          : m.amountCents),
      0,
    )
  );
}
export function localSummary(data: LocalData) {
  const sales = data.orders.filter((o) => o.status === "concluida");
  return {
    salesCents: sales.reduce((n, o) => n + o.totalCents, 0),
    salesCount: sales.length,
    pending: data.orders.filter((o) => o.status === "pendente").length,
    stockCostCents: data.products.reduce(
      (n, p) => n + lineTotalCents(p.costCents, p.stock),
      0,
    ),
    grossProfitCents: sales.some((o) => o.lines.some((l) => !l.costKnown))
      ? null
      : sales.reduce(
          (n, o) =>
            n +
            o.totalCents -
            o.lines.reduce((s, l) => s + lineTotalCents(l.costCents, l.qty), 0),
          0,
        ),
  };
}
export function validateLocalData(data: LocalData): void {
  if (
    !data ||
    typeof data.cartKey !== "string" ||
    typeof data.pdvKey !== "string" ||
    !data.cartKey ||
    !data.pdvKey ||
    data.version !== 1 ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !data.company ||
    typeof data.company.name !== "string"
  )
    throw new Error("Arquivo local inválido ou incompatível.");
  for (const name of [
    "products",
    "customers",
    "orders",
    "cash",
    "cart",
    "pdv",
    "audit",
  ] as const)
    if (!Array.isArray(data[name]) || data[name].length > 20000)
      throw new Error("Dados locais inválidos.");
  if (
    data.pdvOrderId !== null &&
    !data.orders.some(
      (o) => o.id === data.pdvOrderId && o.status === "pendente",
    )
  )
    throw new Error("Pedido em recebimento inválido.");
  money(data.pdvDiscountCents);
  if (!Array.isArray(data.pdvPayments) || data.pdvPayments.length > 20)
    throw new Error("Recebimento em montagem inválido.");
  for (const p of data.pdvPayments) {
    money(p.amountCents);
    if (
      !p.amountCents ||
      !["dinheiro", "pix", "debito", "credito"].includes(p.method)
    )
      throw new Error("Recebimento em montagem inválido.");
  }
  const unique = (rows: { id: string }[]) => {
    const ids = new Set<string>();
    for (const row of rows) {
      if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id))
        throw new Error("Identificadores locais inválidos.");
      ids.add(row.id);
    }
  };
  unique(data.products);
  unique(data.customers);
  unique(data.orders);
  unique(data.cash);
  const sku = new Set<string>();
  for (const p of data.products) {
    money(p.priceCents);
    money(p.costCents);
    lineTotalCents(p.costCents, p.stock);
    if (
      !p.name ||
      !p.sku ||
      !p.unit ||
      typeof p.active !== "boolean" ||
      typeof p.fraction !== "boolean" ||
      !Number.isFinite(p.stock) ||
      p.stock < 0 ||
      p.stock > 999999 ||
      Math.abs(p.stock * 100 - Math.round(p.stock * 100)) > 1e-6 ||
      (!p.fraction && !Number.isInteger(p.stock)) ||
      sku.has(p.sku.toUpperCase())
    )
      throw new Error("Produto ou estoque inválido.");
    sku.add(p.sku.toUpperCase());
  }
  for (const order of data.orders) {
    if (
      !["pendente", "concluida", "cancelado"].includes(order.status) ||
      !["loja", "pdv"].includes(order.channel) ||
      !Array.isArray(order.lines) ||
      !Array.isArray(order.payments) ||
      !order.syncKey
    )
      throw new Error("Pedido inválido.");
    money(order.totalCents);
    money(order.subtotalCents);
    money(order.discountCents);
    money(order.changeCents);
    if (
      order.lines.reduce(
        (n, l) => n + lineTotalCents(l.priceCents, l.qty),
        0,
      ) !== order.subtotalCents ||
      order.totalCents !== order.subtotalCents - order.discountCents
    )
      throw new Error("Totais do pedido não conferem.");
    for (const l of order.lines) {
      if (!data.products.some((p) => p.id === l.productId))
        throw new Error("Produto referenciado não encontrado.");
      money(l.costCents);
      if (l.totalCents !== lineTotalCents(l.priceCents, l.qty))
        throw new Error("Valor de item inválido.");
    }
    if (order.status === "concluida") {
      const pay = paymentTotals(order.payments, order.totalCents);
      if (
        pay.change !== order.changeCents ||
        !data.cash.some((c) => c.id === order.cashId)
      )
        throw new Error("Recebimento ou caixa inválido.");
    }
  }
  for (const p of data.products)
    if (reserved(data, p.id) > p.stock + 1e-6)
      throw new Error("Estoque menor que os pedidos reservados.");
  if (data.cash.filter((c) => !c.closedAt).length > 1)
    throw new Error("Existe mais de um caixa aberto.");
  for (const c of data.cash) {
    money(c.openingCents);
    if (!Array.isArray(c.movements))
      throw new Error("Movimentações de caixa inválidas.");
    for (const m of c.movements) {
      money(m.amountCents);
      if (!["venda", "devolucao", "suprimento", "sangria"].includes(m.type))
        throw new Error("Movimentação inválida.");
    }
    if (cashBalance(c) < 0) throw new Error("Saldo de caixa inválido.");
    if (c.closedAt) {
      money(c.countedCents!);
      if (
        c.expectedCents !== cashBalance(c) ||
        c.differenceCents !== c.countedCents! - c.expectedCents!
      )
        throw new Error("Fechamento de caixa inválido.");
    }
  }
  for (const list of [data.cart, data.pdv])
    for (const i of sameItem(list))
      if (!data.products.some((p) => p.id === i.productId))
        throw new Error("Carrinho contém produto desconhecido.");
  if (
    data.owner &&
    (!/^[a-f0-9]{32}$/.test(data.owner.salt) ||
      !/^[a-f0-9]{64}$/.test(data.owner.hash))
  )
    throw new Error("Acesso local inválido.");
}
function paymentTotals(payments: LocalPayment[], total: number) {
  if (!Array.isArray(payments) || !payments.length || payments.length > 20)
    throw new Error("Informe o pagamento recebido.");
  let paid = 0,
    cash = 0;
  for (const p of payments) {
    money(p.amountCents);
    if (
      !p.amountCents ||
      !["dinheiro", "pix", "debito", "credito"].includes(p.method)
    )
      throw new Error("Pagamento inválido.");
    paid += p.amountCents;
    if (p.method === "dinheiro") cash += p.amountCents;
  }
  money(paid);
  if (paid < total) throw new Error("O valor recebido é menor que a venda.");
  const change = paid - total;
  if (change > cash)
    throw new Error("O troco não pode exceder o dinheiro recebido.");
  return { change, cashNet: cash - change };
}
async function hashPin(pin: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: Uint8Array.from(salt.match(/../g)!.map((s) => parseInt(s, 16))),
          iterations: 150000,
          hash: "SHA-256",
        },
        key,
        256,
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}

export class LocalCommerce {
  private unlocked = false;
  private queue = Promise.resolve();
  constructor(
    private storage: StorageLike,
    private notify: () => void = () => {},
    private exclusive?: <T>(work: () => T) => Promise<T>,
  ) {
    // O aparelho continua liberado até alguém tocar em "Bloquear". Guarda só o resumo, nunca a senha.
    try {
      const owner = this.read().owner;
      this.unlocked = Boolean(
        owner && storage.getItem(LOCAL_KEY + "-liberado") === owner.hash,
      );
    } catch {
      this.unlocked = false;
    }
  }
  private remember(value: string) {
    try {
      this.storage.setItem(LOCAL_KEY + "-liberado", value);
    } catch {
      // Sem espaço ou em modo privado: o acesso vale só enquanto a página estiver aberta.
    }
  }
  read(): LocalData {
    const raw = this.storage.getItem(LOCAL_KEY);
    if (!raw) return emptyLocalData();
    try {
      const data = JSON.parse(raw);
      data.pdvPayments ??= [];
      data.pdvDiscountCents ??= 0;
      data.pdvOrderId ??= null;
      validateLocalData(data);
      return data;
    } catch {
      throw new Error(
        "Não foi possível ler os dados locais. Exporte uma cópia antes de restaurar um backup.",
      );
    }
  }
  private async commit<T>(
    action: string,
    work: (data: LocalData) => T,
    operator = true,
  ): Promise<T> {
    if (operator && !this.unlocked)
      throw new Error("Entre no acesso da loja para continuar.");
    const execute = () => {
      const data = this.read();
      const value = work(data);
      data.revision++;
      data.audit.push({ id: uid(), action, at: now() });
      data.audit = data.audit.slice(-2000);
      validateLocalData(data);
      try {
        this.storage.setItem(LOCAL_KEY, JSON.stringify(data));
      } catch {
        throw new Error(
          "Não foi possível salvar neste navegador. Libere espaço ou exporte seus dados. A operação não foi confirmada.",
        );
      }
      this.notify();
      return value;
    };
    const run = () =>
      this.exclusive ? this.exclusive(execute) : Promise.resolve(execute());
    const result = this.queue.then(run, run);
    this.queue = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  async setup(pin: string, company: LocalData["company"]) {
    if (!/^\d{6,12}$/.test(pin))
      throw new Error("Defina uma senha numérica de 6 a 12 dígitos.");
    if (this.read().owner)
      throw new Error("Este navegador já possui acesso da loja.");
    if (!text(company.name)) throw new Error("Informe o nome da loja.");
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    const hash = await hashPin(pin, salt);
    await this.commit(
      "Acesso da loja configurado",
      (d) => {
        if (d.owner) throw new Error("Acesso já configurado.");
        d.owner = { salt, hash };
        d.company = {
          name: text(company.name),
          address: text(company.address),
          phone: text(company.phone),
        };
      },
      false,
    );
    this.unlocked = true;
    this.remember(this.read().owner!.hash);
  }
  async unlock(pin: string) {
    const owner = this.read().owner;
    if (!owner || (await hashPin(pin, owner.salt)) !== owner.hash)
      throw new Error("Senha da loja incorreta.");
    this.unlocked = true;
    this.remember(owner.hash);
  }
  async changePin(current: string, next: string) {
    if (!this.unlocked) throw new Error("Entre no acesso da loja.");
    const owner = this.read().owner;
    if (!owner || (await hashPin(current, owner.salt)) !== owner.hash)
      throw new Error("Senha atual incorreta.");
    if (!/^\d{6,12}$/.test(next))
      throw new Error("Defina uma senha numérica de 6 a 12 dígitos.");
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    const hash = await hashPin(next, salt);
    await this.commit("Senha da loja alterada", (d) => {
      d.owner = { salt, hash };
    });
    this.remember(hash);
  }
  lock() {
    this.unlocked = false;
    this.remember("");
  }
  isUnlocked() {
    return this.unlocked;
  }
  saveProduct(input: Omit<LocalProduct, "id"> & { id?: string }) {
    return this.commit("Produto e estoque atualizados", (d) => {
      const id = input.id || uid();
      const product = {
        ...input,
        id,
        name: text(input.name),
        sku: text(input.sku, 50).toUpperCase(),
        barcode: text(input.barcode, 80),
        category: text(input.category, 80),
        unit: text(input.unit, 15),
      };
      const index = d.products.findIndex((p) => p.id === id);
      if (index < 0) d.products.push(product);
      else d.products[index] = product;
      return id;
    });
  }
  importSheetProducts(products: LocalProduct[]) {
    return this.commit("Produtos importados da planilha", (data) => {
      for (const product of products) {
        const index = data.products.findIndex((p) => p.id === product.id);
        if (index < 0) data.products.push(product);
        else data.products[index] = product;
      }
      return products.length;
    });
  }
  loadDemoCatalog(products: LocalProduct[]) {
    return this.commit("Catálogo de demonstração carregado", (data) => {
      const skus = new Set(data.products.map((product) => product.sku.toUpperCase()));
      const ids = new Set(data.products.map((product) => product.id));
      const additions = products.filter(
        (product) => !skus.has(product.sku) && !ids.has(product.id),
      );
      data.products.push(...additions);
      return additions.length;
    });
  }
  setItems(kind: "cart" | "pdv", items: LocalItem[]) {
    return this.commit(
      "Lista de compra atualizada",
      (d) => {
        if (kind === "pdv" && d.pdvOrderId)
          throw new Error(
            "Termine o recebimento do pedido antes de montar outra venda.",
          );
        d[kind] = sameItem(items);
        if (kind === "pdv") d.pdvKey = uid();
        else d.cartKey = uid();
      },
      kind === "pdv",
    );
  }
  selectOrder(orderId: string | null) {
    return this.commit("Pedido selecionado no PDV", (d) => {
      if (orderId === d.pdvOrderId) return;
      if (d.pdv.length || d.pdvPayments.length || d.pdvDiscountCents)
        throw new Error(
          "Finalize ou remova os itens, pagamentos e desconto da venda em montagem antes de trocar de pedido.",
        );
      if (
        orderId &&
        !d.orders.some((o) => o.id === orderId && o.status === "pendente")
      )
        throw new Error("Pedido indisponível para recebimento.");
      d.pdvOrderId = orderId;
    });
  }
  savePaymentDraft(payments: LocalPayment[], discountCents: number) {
    return this.commit("Recebimento em montagem salvo", (d) => {
      money(discountCents);
      if (!Array.isArray(payments) || payments.length > 20)
        throw new Error("Pagamentos inválidos.");
      for (const p of payments) {
        money(p.amountCents);
        if (
          !["dinheiro", "pix", "debito", "credito"].includes(p.method) ||
          !p.amountCents
        )
          throw new Error("Pagamento inválido.");
      }
      d.pdvPayments = payments;
      d.pdvDiscountCents = discountCents;
    });
  }
  private lines(d: LocalData, items: LocalItem[], exceptId?: string) {
    const list = sameItem(items);
    if (!list.length) throw new Error("Adicione pelo menos um produto.");
    return list.map((i) => {
      const p = d.products.find((p) => p.id === i.productId && p.active);
      if (!p) throw new Error("Produto indisponível.");
      validateQuantity({ allow_fraction: p.fraction, unit: p.unit }, i.qty);
      if (available(d, p, exceptId) < i.qty)
        throw new Error(`Estoque insuficiente para ${p.name}.`);
      return {
        ...i,
        name: p.name,
        sku: p.sku,
        unit: p.unit,
        priceCents: p.priceCents,
        costCents: p.costCents,
        costKnown: p.costKnown,
        totalCents: lineTotalCents(p.priceCents, i.qty),
        serverId: p.serverId,
      };
    });
  }
  placeOrder(customer: { name: string; phone: string }, requestKey: string) {
    return this.commit(
      "Pedido da loja recebido",
      (d) => {
        const existing = d.orders.find((o) => o.syncKey === requestKey);
        if (existing) return existing.id;
        if (
          text(customer.name).length < 3 ||
          text(customer.phone).replace(/\D/g, "").length < 10
        )
          throw new Error("Informe nome e telefone com DDD.");
        const lines = this.lines(d, d.cart);
        const subtotal = lines.reduce((n, l) => n + l.totalCents, 0);
        money(subtotal);
        const c = {
          id: uid(),
          name: text(customer.name),
          phone: text(customer.phone, 30),
        };
        d.customers.push(c);
        const id = uid();
        d.orders.unshift({
          id,
          number: "PED-" + id.slice(0, 8).toUpperCase(),
          channel: "loja",
          status: "pendente",
          lines,
          subtotalCents: subtotal,
          discountCents: 0,
          totalCents: subtotal,
          customer: c,
          createdAt: now(),
          payments: [],
          changeCents: 0,
          sync: "local",
          syncKey: requestKey,
        });
        d.cart = [];
        d.cartKey = uid();
        return id;
      },
      false,
    );
  }
  openCash(opening: number) {
    return this.commit("Caixa aberto", (d) => {
      money(opening);
      if (d.cash.some((c) => !c.closedAt))
        throw new Error("Já existe caixa aberto.");
      const id = uid();
      d.cash.unshift({
        id,
        openedAt: now(),
        openingCents: opening,
        movements: [],
      });
      return id;
    });
  }
  moveCash(type: "suprimento" | "sangria", amount: number, note: string) {
    return this.commit(
      type === "sangria" ? "Retirada do caixa" : "Dinheiro adicionado ao caixa",
      (d) => {
        const c = d.cash.find((c) => !c.closedAt);
        if (!c) throw new Error("Abra o caixa primeiro.");
        money(amount);
        if (amount === 0 || text(note).length < 3)
          throw new Error("Informe valor e motivo.");
        if (type === "sangria" && amount > cashBalance(c))
          throw new Error("Saldo em dinheiro insuficiente.");
        c.movements.push({
          id: uid(),
          type,
          amountCents: amount,
          note: text(note),
          at: now(),
        });
      },
    );
  }
  closeCash(counted: number) {
    return this.commit("Caixa fechado", (d) => {
      const c = d.cash.find((c) => !c.closedAt);
      if (!c) throw new Error("Não há caixa aberto.");
      money(counted);
      c.closedAt = now();
      c.expectedCents = cashBalance(c);
      c.countedCents = counted;
      c.differenceCents = counted - c.expectedCents;
      return c.id;
    });
  }
  sell(
    items: LocalItem[],
    payments: LocalPayment[],
    discount: number,
    requestKey: string,
    orderId?: string,
  ) {
    return this.commit("Venda recebida no caixa", (d) => {
      if (d.pdvOrderId && d.pdvOrderId !== orderId)
        throw new Error("Há outro pedido em recebimento no PDV.");
      const repeat = d.orders.find((o) => o.syncKey === requestKey);
      if (repeat && repeat.status !== "pendente") return repeat.id;
      if (repeat && repeat.id !== orderId)
        throw new Error("Esta venda já possui um pedido.");
      const cash = d.cash.find((c) => !c.closedAt);
      if (!cash) throw new Error("Abra o caixa primeiro.");
      const pending = orderId
        ? d.orders.find((o) => o.id === orderId && o.status === "pendente")
        : undefined;
      if (orderId && !pending)
        throw new Error("Este pedido já foi recebido ou cancelado.");
      const lines = pending ? pending.lines : this.lines(d, items);
      if (pending) this.lines(d, pending.lines, pending.id);
      const subtotal = lines.reduce((n, l) => n + l.totalCents, 0);
      money(discount);
      if (discount >= subtotal || subtotal <= 0)
        throw new Error("O desconto deve ser menor que o valor da venda.");
      if (pending && discount !== pending.discountCents)
        throw new Error("Receba o valor apresentado no pedido.");
      const total = subtotal - discount;
      const totals = paymentTotals(payments, total);
      for (const line of lines) {
        const p = d.products.find((p) => p.id === line.productId)!;
        p.stock = Math.round((p.stock - line.qty) * 100) / 100;
      }
      const id = pending?.id || uid();
      const sale: LocalOrder = {
        ...(pending || {}),
        id,
        number: pending?.number || "VEN-" + id.slice(0, 8).toUpperCase(),
        channel: pending?.channel || "pdv",
        status: "concluida",
        lines,
        subtotalCents: subtotal,
        discountCents: discount,
        totalCents: total,
        customer: pending?.customer || null,
        createdAt: pending?.createdAt || now(),
        paidAt: now(),
        payments,
        changeCents: totals.change,
        cashId: cash.id,
        sync: "pendente",
        syncKey: requestKey,
      };
      if (pending) Object.assign(pending, sale);
      else d.orders.unshift(sale);
      if (totals.cashNet)
        cash.movements.push({
          id: uid(),
          type: "venda",
          amountCents: totals.cashNet,
          note: sale.number,
          orderId: id,
          at: now(),
        });
      d.pdv = [];
      d.pdvPayments = [];
      d.pdvDiscountCents = 0;
      d.pdvOrderId = null;
      d.pdvKey = uid();
      return id;
    });
  }
  cancel(orderId: string, reason: string) {
    return this.commit("Pedido ou venda cancelado", (d) => {
      const o = d.orders.find((o) => o.id === orderId);
      if (!o || o.status === "cancelado")
        throw new Error("Pedido já cancelado ou não encontrado.");
      if (text(reason).length < 3)
        throw new Error("Informe o motivo do cancelamento.");
      if (o.sync === "confirmado" || o.sync === "revisar")
        throw new Error(
          "Consulte o sistema conectado antes de cancelar uma venda enviada.",
        );
      if (o.status === "concluida") {
        const cash = d.cash.find((c) => !c.closedAt);
        if (!cash) throw new Error("Abra o caixa para registrar a devolução.");
        const cashReturn =
          o.payments
            .filter((p) => p.method === "dinheiro")
            .reduce((n, p) => n + p.amountCents, 0) - o.changeCents;
        if (cashReturn > cashBalance(cash))
          throw new Error("Saldo insuficiente para devolver o dinheiro.");
        for (const l of o.lines) {
          const p = d.products.find((p) => p.id === l.productId)!;
          p.stock = Math.round((p.stock + l.qty) * 100) / 100;
        }
        if (cashReturn)
          cash.movements.push({
            id: uid(),
            type: "devolucao",
            amountCents: cashReturn,
            note: text(reason),
            orderId: o.id,
            at: now(),
          });
      }
      if (d.pdvOrderId === o.id) {
        if (d.pdvPayments.length)
          throw new Error(
            "Confira e remova os pagamentos em montagem antes de cancelar este pedido.",
          );
        d.pdvOrderId = null;
      }
      o.status = "cancelado";
      o.cancelledAt = now();
      o.sync = "local";
      o.syncError = undefined;
    });
  }
  beginSync(
    id: string,
    context: {
      operatorId: number;
      origin: string;
      registerId: number;
      payload: string;
    },
  ) {
    return this.commit("Envio ao sistema iniciado", (d) => {
      const o = d.orders.find((o) => o.id === id && o.status === "concluida");
      if (!o) throw new Error("Venda não encontrada.");
      if (o.sync === "confirmado") return o.syncContext;
      if (
        o.syncContext &&
        (o.syncContext.operatorId !== context.operatorId ||
          o.syncContext.origin !== context.origin ||
          o.syncContext.registerId !== context.registerId)
      )
        throw new Error(
          "Reenvie com o mesmo usuário, servidor e caixa da primeira tentativa.",
        );
      if (!o.syncContext) o.syncContext = context;
      o.sync = "revisar";
      return o.syncContext;
    });
  }
  markSync(
    id: string,
    result: { id?: number; error?: string; uncertain?: boolean },
  ) {
    return this.commit("Situação da integração atualizada", (d) => {
      if (
        result.id !== undefined &&
        (!Number.isSafeInteger(result.id) || result.id <= 0)
      )
        throw new Error("Resposta de integração inválida.");
      const o = d.orders.find((o) => o.id === id);
      if (!o) throw new Error("Venda não encontrada.");
      if (o.status !== "concluida")
        throw new Error("Venda não pode ser enviada.");
      o.sync = result.id
        ? "confirmado"
        : result.uncertain
          ? "revisar"
          : "pendente";
      o.serverSaleId = result.id;
      o.syncError = text(result.error, 300);
    });
  }
  importProducts(products: LocalProduct[]) {
    return this.commit("Catálogo recebido do sistema", (d) => {
      for (const source of products) {
        const exists = d.products.find((p) => p.sku === source.sku);
        if (exists) {
          exists.name = source.name;
          exists.priceCents = source.priceCents;
          exists.serverId = source.serverId;
          exists.category = source.category;
        } else d.products.push(source);
      }
    });
  }
  updateCompany(company: LocalData["company"]) {
    return this.commit("Dados da loja atualizados", (d) => {
      if (!text(company.name)) throw new Error("Informe o nome da loja.");
      d.company = {
        name: text(company.name),
        address: text(company.address),
        phone: text(company.phone),
      };
    });
  }
  export() {
    if (!this.unlocked) throw new Error("Entre no acesso da loja.");
    return JSON.stringify(
      {
        application: "deposito-construir-local",
        exportedAt: now(),
        data: this.read(),
      },
      null,
      2,
    );
  }
  restore(raw: string) {
    let backup: { application: string; data: LocalData };
    try {
      backup = JSON.parse(raw);
    } catch {
      throw new Error("Arquivo JSON inválido.");
    }
    if (backup.application !== "deposito-construir-local")
      throw new Error("Este arquivo não é um backup da loja local.");
    backup.data.pdvPayments ??= [];
    backup.data.pdvDiscountCents ??= 0;
    backup.data.pdvOrderId ??= null;
    validateLocalData(backup.data);
    if (!this.unlocked) throw new Error("Entre no acesso da loja.");
    try {
      this.storage.setItem(
        LOCAL_KEY + "-antes-restauracao",
        JSON.stringify(this.read()),
      );
    } catch {
      throw new Error(
        "Não foi possível criar a cópia de segurança. A restauração foi bloqueada.",
      );
    }
    return this.commit("Backup restaurado", (d) => {
      const revision = d.revision;
      Object.assign(d, structuredClone(backup.data));
      d.revision = revision;
    });
  }
}

let browserRepository: LocalCommerce | undefined;
export function browserCommerce() {
  if (!browserRepository) {
    const exclusive = async <T>(work: () => T): Promise<T> => {
      if (navigator.locks)
        return navigator.locks.request("construir-commerce-write", work);
      throw new Error(
        "Atualize o navegador para salvar vendas com proteção entre abas.",
      );
    };
    browserRepository = new LocalCommerce(
      {
        getItem: (key) => window.localStorage.getItem(key),
        setItem: (key, value) => window.localStorage.setItem(key, value),
        removeItem: (key) => window.localStorage.removeItem(key),
      },
      () => window.dispatchEvent(new Event(LOCAL_EVENT)),
      exclusive,
    );
  }
  return browserRepository;
}
