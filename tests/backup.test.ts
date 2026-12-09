import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { db as DatabaseType } from "../server/db.ts";
import type * as Backup from "../server/services/backupService.ts";

const dir = mkdtempSync(path.join(os.tmpdir(), "construir-restore-"));
let db: typeof DatabaseType;
let backup: typeof Backup;
before(async () => {
  process.env.DB_PATH = path.join(dir, "database.sqlite");
  process.env.BACKUP_DIR = path.join(dir, "snapshots");
  const module = await import("../server/db.ts");
  db = module.db;
  module.initSchema();
  (await import("../server/seed.ts")).runSeeds();
  backup = await import("../server/services/backupService.ts");
});
after(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

test("Restauração integral recupera dados removidos, exclui alterações posteriores e conserva snapshot prévio", async () => {
  const snapshot = backup.exportDatabaseJson() as {
    schema_version: number;
    data: Record<string, Record<string, unknown>[]>;
  };
  const first = snapshot.data.products[0];
  db.prepare("UPDATE products SET stock_qty=9999 WHERE id=?").run(first.id);
  db.prepare(
    "INSERT INTO contact_messages (name,email,phone,subject,message) VALUES ('Posterior','teste@example.com','','Teste','Após o backup')",
  ).run();
  const restored = await backup.restoreDatabaseJson(snapshot);
  assert.equal(
    (
      db.prepare("SELECT stock_qty FROM products WHERE id=?").get(first.id) as {
        stock_qty: number;
      }
    ).stock_qty,
    first.stock_qty,
  );
  assert.equal(
    (
      db.prepare("SELECT COUNT(*) n FROM contact_messages").get() as {
        n: number;
      }
    ).n,
    snapshot.data.contact_messages.length,
  );
  for (const [table, rows] of Object.entries(snapshot.data)) {
    assert.equal(
      (db.prepare(`SELECT COUNT(*) n FROM ${table}`).get() as { n: number }).n,
      rows.length,
      table,
    );
  }
  assert.ok(existsSync(path.join(dir, "snapshots", restored.preRestoreBackup)));
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
});

test("Referência inválida reverte toda a restauração e backup incompleto é bloqueado", async () => {
  const snapshot = backup.exportDatabaseJson() as {
    schema_version: number;
    data: Record<string, Record<string, unknown>[]>;
  };
  const original = Number(snapshot.data.products[0].stock_qty);
  snapshot.data.products[0].category_id = 999999;
  await assert.rejects(
    backup.restoreDatabaseJson(snapshot),
    /referências|FOREIGN KEY/i,
  );
  assert.equal(
    (
      db
        .prepare("SELECT stock_qty FROM products WHERE id=?")
        .get(snapshot.data.products[0].id) as { stock_qty: number }
    ).stock_qty,
    original,
  );
  await assert.rejects(
    backup.restoreDatabaseJson({ data: { products: [] } }),
    /incompleto/,
  );
  assert.deepEqual(db.pragma("foreign_key_check"), []);
});
