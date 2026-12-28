import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LocalCommerce,
  LOCAL_KEY,
  cashBalance,
  available,
  localSummary,
  type LocalProduct,
} from "../src/local/commerce.ts";
class MemoryStorage {
  data = new Map<string, string>();
  fail = false;
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.fail) throw new Error("quota");
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}
async function fixture() {
  const storage = new MemoryStorage();
  const repo = new LocalCommerce(storage);
  await repo.setup("123456", {
    name: "Construir Teste",
    address: "",
    phone: "",
  });
  const id = await repo.saveProduct({
    name: "Areia de teste",
    sku: "ARE-TESTE",
    barcode: "7890",
    category: "Agregados",
    unit: "m³",
    fraction: true,
    priceCents: 10000,
    costCents: 5000,
    costKnown: true,
    stock: 10,
    active: true,
  });
  return { storage, repo, id };
}

test("Loja reserva estoque; recebimento no PDV registra dinheiro, troco, custo e receita uma única vez", async () => {
  const { repo, id } = await fixture();
  await repo.setItems("cart", [{ productId: id, qty: 1.5 }]);
  const key = repo.read().cartKey;
  const orderId = await repo.placeOrder(
    { name: "Cliente Teste", phone: "11999998888" },
    key,
  );
  assert.equal(
    await repo.placeOrder({ name: "Cliente Teste", phone: "11999998888" }, key),
    orderId,
  );
  assert.equal(available(repo.read(), repo.read().products[0]), 8.5);
  assert.equal(repo.read().products[0].stock, 10);
  assert.equal(localSummary(repo.read()).salesCents, 0);
  await repo.openCash(10000);
  await repo.sell(
    [],
    [{ method: "dinheiro", amountCents: 20000 }],
    0,
    key,
    orderId,
  );
  await repo.sell(
    [],
    [{ method: "dinheiro", amountCents: 20000 }],
    0,
    key,
    orderId,
  );
  const data = repo.read();
  assert.equal(data.orders.length, 1);
  assert.equal(data.orders[0].changeCents, 5000);
  assert.equal(data.products[0].stock, 8.5);
  assert.equal(cashBalance(data.cash[0]), 25000);
  assert.equal(localSummary(data).salesCents, 15000);
  assert.equal(localSummary(data).grossProfitCents, 7500);
});

test("Duas vendas competindo pelo estoque não vendem quantidade indisponível", async () => {
  const { repo, id } = await fixture();
  await repo.openCash(0);
  const all = await Promise.allSettled([
    repo.sell(
      [{ productId: id, qty: 6 }],
      [{ method: "dinheiro", amountCents: 60000 }],
      0,
      "one",
    ),
    repo.sell(
      [{ productId: id, qty: 6 }],
      [{ method: "dinheiro", amountCents: 60000 }],
      0,
      "two",
    ),
  ]);
  assert.equal(all.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(repo.read().products[0].stock, 4);
  assert.equal(repo.read().orders.length, 1);
});

test("Venda mista, devolução e fechamento mantêm o caixa correto", async () => {
  const { repo, id } = await fixture();
  await repo.openCash(10000);
  const sale = await repo.sell(
    [{ productId: id, qty: 1 }],
    [
      { method: "pix", amountCents: 4000 },
      { method: "dinheiro", amountCents: 8000 },
    ],
    0,
    "sale",
  );
  assert.equal(cashBalance(repo.read().cash[0]), 16000);
  await repo.cancel(sale, "Devolução já efetuada");
  assert.equal(repo.read().products[0].stock, 10);
  assert.equal(cashBalance(repo.read().cash[0]), 10000);
  assert.equal(localSummary(repo.read()).salesCents, 0);
  await assert.rejects(repo.cancel(sale, "Repetição"), /já cancelado/);
  await repo.moveCash("sangria", 2000, "Retirada para cofre");
  await repo.moveCash("suprimento", 1000, "Reforço de troco");
  await repo.closeCash(8800);
  assert.equal(repo.read().cash[0].differenceCents, -200);
});

test("Recarregar recupera o carrinho e exige senha da loja para alterações administrativas", async () => {
  const { repo, id, storage } = await fixture();
  await repo.setItems("pdv", [{ productId: id, qty: 0.5 }]);
  // O aparelho segue liberado até alguém bloquear.
  assert.equal(new LocalCommerce(storage).isUnlocked(), true);
  repo.lock();
  const reopened = new LocalCommerce(storage);
  assert.equal(reopened.read().pdv[0].qty, 0.5);
  await assert.rejects(reopened.openCash(0), /Entre no acesso/);
  await assert.rejects(reopened.unlock("999999"), /incorreta/);
  await reopened.unlock("123456");
  await reopened.openCash(0);
  assert.equal(reopened.read().cash.length, 1);
  assert.ok(!storage.getItem(LOCAL_KEY)!.includes("123456"));
});

test("Falha de armazenamento não confirma venda nem modifica estoque", async () => {
  const { repo, id, storage } = await fixture();
  await repo.openCash(0);
  const before = storage.getItem(LOCAL_KEY);
  storage.fail = true;
  await assert.rejects(
    repo.sell(
      [{ productId: id, qty: 1 }],
      [{ method: "dinheiro", amountCents: 10000 }],
      0,
      "failed",
    ),
    /Não foi possível salvar/,
  );
  assert.equal(storage.getItem(LOCAL_KEY), before);
});

test("Backup completo recupera registros e rejeita backup com totais adulterados", async () => {
  const { repo, id, storage } = await fixture();
  await repo.openCash(0);
  await repo.sell(
    [{ productId: id, qty: 1 }],
    [{ method: "dinheiro", amountCents: 10000 }],
    0,
    "first",
  );
  const saved = repo.export();
  await repo.sell(
    [{ productId: id, qty: 1 }],
    [{ method: "dinheiro", amountCents: 10000 }],
    0,
    "second",
  );
  await repo.restore(saved);
  assert.equal(repo.read().orders.length, 1);
  assert.equal(repo.read().products[0].stock, 9);
  assert.ok(storage.getItem(LOCAL_KEY + "-antes-restauracao"));
  const altered = JSON.parse(saved);
  altered.data.orders[0].totalCents = 1;
  assert.throws(() => repo.restore(JSON.stringify(altered)), /Totais/);
});

test("Pedido pendente cancelado libera a reserva sem criar receita; quantidades e troco inválidos são bloqueados", async () => {
  const { repo, id } = await fixture();
  await repo.setItems("cart", [{ productId: id, qty: 2 }]);
  const order = await repo.placeOrder(
    { name: "Cliente Teste", phone: "11999998888" },
    "order",
  );
  await repo.cancel(order, "Pedido desistido");
  assert.equal(available(repo.read(), repo.read().products[0]), 10);
  await repo.openCash(0);
  await assert.rejects(
    repo.sell(
      [{ productId: id, qty: 0.001 }],
      [{ method: "dinheiro", amountCents: 10000 }],
      0,
      "bad-qty",
    ),
  );
  await assert.rejects(
    repo.sell(
      [{ productId: id, qty: 1 }],
      [{ method: "pix", amountCents: 12000 }],
      0,
      "bad-change",
    ),
    /troco/,
  );
});

test("Envio fica bloqueado para outro operador e cancelamento não desfaz venda possivelmente registrada no servidor", async () => {
  const { repo, id } = await fixture();
  await repo.openCash(0);
  const sale = await repo.sell(
    [{ productId: id, qty: 1 }],
    [{ method: "dinheiro", amountCents: 10000 }],
    0,
    "sync",
  );
  const context = {
    operatorId: 1,
    origin: "https://example.com",
    registerId: 1,
    payload: '{"same":true}',
  };
  await repo.beginSync(sale, context);
  await assert.rejects(
    repo.cancel(sale, "Cancelar durante envio"),
    /Consulte o sistema/,
  );
  await assert.rejects(
    repo.beginSync(sale, { ...context, operatorId: 2 }),
    /mesmo usuário/,
  );
  assert.equal(
    (await repo.beginSync(sale, { ...context, payload: "changed" }))!.payload,
    context.payload,
  );
  await repo.markSync(sale, { id: 42 });
  assert.equal(repo.read().orders[0].serverSaleId, 42);
});

test("Pagamentos parciais e desconto da venda em montagem sobrevivem ao recarregamento", async () => {
  const { repo, id, storage } = await fixture();
  await repo.setItems("pdv", [{ productId: id, qty: 1 }]);
  await repo.savePaymentDraft([{ method: "pix", amountCents: 4000 }], 1000);
  const reopened = new LocalCommerce(storage);
  assert.equal(reopened.read().pdvPayments[0].amountCents, 4000);
  assert.equal(reopened.read().pdvDiscountCents, 1000);
  await reopened.unlock("123456");
  await reopened.openCash(0);
  await reopened.sell(
    reopened.read().pdv,
    [...reopened.read().pdvPayments, { method: "dinheiro", amountCents: 5000 }],
    reopened.read().pdvDiscountCents,
    reopened.read().pdvKey,
  );
  assert.equal(reopened.read().orders[0].totalCents, 9000);
  assert.deepEqual(reopened.read().pdvPayments, []);
  assert.equal(reopened.read().pdvDiscountCents, 0);
});

test("Pedido em recebimento conserva vínculo e parcelas após reabrir o navegador", async () => {
  const { repo, id, storage } = await fixture();
  await repo.setItems("cart", [{ productId: id, qty: 1 }]);
  const key = repo.read().cartKey;
  const order = await repo.placeOrder(
    { name: "Cliente Teste", phone: "11999998888" },
    key,
  );
  await repo.selectOrder(order);
  await repo.savePaymentDraft([{ method: "pix", amountCents: 4000 }], 0);
  const reopened = new LocalCommerce(storage);
  assert.equal(reopened.read().pdvOrderId, order);
  await reopened.unlock("123456");
  await assert.rejects(reopened.selectOrder(null), /pagamentos/);
  await assert.rejects(
    reopened.setItems("pdv", [{ productId: id, qty: 1 }]),
    /recebimento/,
  );
  await reopened.openCash(0);
  await reopened.sell(
    [],
    [...reopened.read().pdvPayments, { method: "dinheiro", amountCents: 6000 }],
    0,
    key,
    order,
  );
  assert.equal(reopened.read().pdvOrderId, null);
  assert.equal(reopened.read().orders[0].totalCents, 10000);
});
