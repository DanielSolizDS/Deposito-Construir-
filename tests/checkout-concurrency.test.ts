import { before, after, test, mock } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { db as DatabaseType } from "../server/db.ts";

const directory = mkdtempSync(path.join(os.tmpdir(), "construir-concurrency-"));
let db: typeof DatabaseType;
let server: Server;
let base = "";
let pid = 0;
const realFetch = globalThis.fetch;
const body = () => ({
  items: [{ product_id: pid, qty: 1 }],
  customer_name: "Cliente Teste",
  customer_document: "52998224725",
  customer_phone: "11988887777",
  customer_email: "teste@example.com",
  delivery_type: "retirada",
  payment_method: "pix",
  expected_total_cents: 10000,
});
async function post(key: string, payload = body()) {
  const response = await realFetch(`${base}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(payload),
  });
  return { status: response.status, json: await response.json() };
}
function gateway(handler: (request: unknown) => Promise<Response>) {
  return mock.method(
    globalThis,
    "fetch",
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (String(input).startsWith("https://api.mercadopago.com/"))
        return handler({ url: String(input), ...init });
      return realFetch(input, init);
    },
  );
}
before(async () => {
  process.env.NODE_ENV = "test";
  process.env.DB_PATH = path.join(directory, "db.sqlite");
  delete process.env.RESEND_API_KEY;
  delete process.env.WHATSAPP_API_TOKEN;
  const { createApp } = await import("../server.ts");
  db = (await import("../server/db.ts")).db;
  const app = createApp();
  pid = Number(
    (
      db
        .prepare("SELECT id FROM products WHERE allow_fraction=0 LIMIT 1")
        .get() as { id: number }
    ).id,
  );
  db.prepare(
    "UPDATE products SET stock_qty=1,reserved_qty=0,price_cents=10000,promo_price_cents=NULL,allow_negative_stock=0 WHERE id=?",
  ).run(pid);
  db.prepare(
    "UPDATE settings SET value_json='0' WHERE key='pix_discount_percent'",
  ).run();
  process.env.PAYMENT_GATEWAY_MODE = "production";
  process.env.MERCADOPAGO_ACCESS_TOKEN = "TEST-ISOLATED-NO-REAL-NETWORK";
  process.env.PAYMENT_WEBHOOK_SECRET = "test-secret";
  process.env.APP_URL = "https://example.com";
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
  });
});
after(async () => {
  mock.restoreAll();
  await new Promise<void>((r) => server.close(() => r()));
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

test("Reserva persiste antes do gateway; duplo clique e concorrência não duplicam cobrança nem estoque", async () => {
  let entered!: () => void;
  const started = new Promise<void>((r) => (entered = r));
  let release!: () => void;
  const wait = new Promise<void>((r) => (release = r));
  let calls = 0;
  const stub = gateway(async () => {
    calls++;
    assert.equal(
      (
        db.prepare("SELECT reserved_qty FROM products WHERE id=?").get(pid) as {
          reserved_qty: number;
        }
      ).reserved_qty,
      1,
    );
    assert.ok(
      db.prepare("SELECT id FROM orders WHERE total_cents=10000").get(),
    );
    entered();
    await wait;
    return Response.json({
      id: 123,
      status: "pending",
      live_mode: true,
      point_of_interaction: {
        transaction_data: { qr_code: "PIX-TEST-ISOLATED" },
      },
    });
  });
  try {
    const first = post("concurrent-one");
    await started;
    assert.equal((await post("concurrent-one")).status, 409);
    assert.equal((await post("concurrent-two")).status, 400);
    release();
    const accepted = await first;
    assert.equal(accepted.status, 201);
    assert.equal(calls, 1);
    const replay = await post("concurrent-one");
    assert.equal(replay.status, 201);
    assert.equal(replay.json.order.id, accepted.json.order.id);
    assert.equal(calls, 1);
    assert.equal(
      (await post("concurrent-one", { ...body(), customer_name: "Outro Nome" }))
        .status,
      409,
    );
  } finally {
    release();
    stub.mock.restore();
  }
});

test("Falha de rede mantém pedido rastreável e nova tentativa não emite outra cobrança", async () => {
  db.prepare("UPDATE products SET stock_qty=3 WHERE id=?").run(pid);
  let calls = 0;
  const stub = gateway(async () => {
    calls++;
    throw new Error("timeout simulado");
  });
  try {
    const first = await post("failed-gateway");
    assert.equal(first.status, 503);
    assert.match(first.json.error, /DC-[A-F0-9]{16}/);
    assert.equal((await post("failed-gateway")).status, 503);
    assert.equal(calls, 1);
    assert.equal(
      (
        db.prepare("SELECT reserved_qty FROM products WHERE id=?").get(pid) as {
          reserved_qty: number;
        }
      ).reserved_qty,
      2,
    );
  } finally {
    stub.mock.restore();
  }
});

test("Total divergente e pagamento na retirada com entrega bloqueiam cobrança", async () => {
  let calls = 0;
  const stub = gateway(async () => {
    calls++;
    throw new Error("não deveria chamar");
  });
  try {
    assert.equal(
      (await post("wrong-total", { ...body(), expected_total_cents: 1 }))
        .status,
      400,
    );
    assert.equal(
      (
        await post("wrong-delivery", {
          ...body(),
          payment_method: "retirada",
          delivery_type: "entrega",
        })
      ).status,
      400,
    );
    assert.equal(calls, 0);
  } finally {
    stub.mock.restore();
  }
});

test("Webhook rejeita assinatura/valor inválidos e repetições não duplicam recebimento", async () => {
  const order = db
    .prepare("SELECT * FROM orders WHERE gateway_tx_id='123'")
    .get() as { id: number; order_number: string };
  const signature =
    "ts=123,v1=" +
    crypto
      .createHmac("sha256", "test-secret")
      .update("id:123;request-id:abc;ts:123;")
      .digest("hex");
  let amount = 1;
  const stub = gateway(async () =>
    Response.json({
      id: 123,
      live_mode: true,
      status: "approved",
      external_reference: order.order_number,
      currency_id: "BRL",
      transaction_amount: amount,
      payment_method_id: "pix",
      payment_type_id: "bank_transfer",
    }),
  );
  const webhook = async (sig: string) =>
    realFetch(`${base}/api/webhooks/payments/mercadopago?data.id=123`, {
      method: "POST",
      headers: {
        "x-signature": sig,
        "x-request-id": "abc",
        "Content-Type": "application/json",
      },
      body: "{}",
    });
  try {
    assert.equal((await webhook("bad")).status, 401);
    assert.equal((await webhook(signature)).status, 409);
    amount = 100;
    assert.equal((await webhook(signature)).status, 200);
    assert.equal((await webhook(signature)).status, 200);
    assert.equal(
      (
        db
          .prepare(
            "SELECT paid_cents FROM financial_accounts WHERE ref_type='order' AND ref_id=?",
          )
          .get(order.id) as { paid_cents: number }
      ).paid_cents,
      10000,
    );
    assert.equal(
      (
        db
          .prepare(
            "SELECT COUNT(*) n FROM audit_logs WHERE action='PAGAMENTO_CONFIRMADO_WEBHOOK' AND entity_id=?",
          )
          .get(order.order_number) as { n: number }
      ).n,
      1,
    );
  } finally {
    stub.mock.restore();
  }
});
