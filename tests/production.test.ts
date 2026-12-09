import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { db as DatabaseType } from "../server/db.ts";

const directory = mkdtempSync(path.join(os.tmpdir(), "construir-production-"));
let db: typeof DatabaseType;
let server: Server;
let base = "";
before(() => {
  process.env.NODE_ENV = "production";
  process.env.DB_PATH = path.join(directory, "data.sqlite");
  process.env.PRODUCTION_DATA_VERIFIED = "true";
  delete process.env.MERCADOPAGO_ACCESS_TOKEN;
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/create-owner.ts"],
    {
      env: {
        ...process.env,
        OWNER_NAME: "Responsável de Teste",
        OWNER_EMAIL: "owner@example.com",
        OWNER_PASSWORD: "Teste-Somente-Local-12345",
      },
      stdio: "pipe",
    },
  );
});
after(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()));
  if (db) db.close();
  rmSync(directory, { recursive: true, force: true });
});

test("Produção inicia com proprietário explícito, sem seeds e sem cobrança simulada", async () => {
  const { createApp } = await import("../server.ts");
  db = (await import("../server/db.ts")).db;
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
  });
  const response = await fetch(`${base}/api/public/bootstrap`);
  assert.equal(response.status, 200);
  const boot = await response.json();
  assert.equal(boot.settings.checkout_mode, "production");
  assert.equal(boot.settings.online_payment_available, false);
  assert.equal(
    (db.prepare("SELECT COUNT(*) n FROM products").get() as { n: number }).n,
    0,
  );
  assert.equal(
    (db.prepare("SELECT COUNT(*) n FROM users").get() as { n: number }).n,
    1,
  );
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
  assert.throws(() =>
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/create-owner.ts"],
      {
        env: {
          ...process.env,
          OWNER_NAME: "Outro",
          OWNER_EMAIL: "another@example.com",
          OWNER_PASSWORD: "Teste-Somente-Local-12345",
        },
        stdio: "pipe",
      },
    ),
  );
});
