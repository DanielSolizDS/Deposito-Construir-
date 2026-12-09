import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../db.ts";

// Dependency order is explicit. Sessions and reset tokens are never exported or restored.
const TABLES = [
  "users",
  "categories",
  "brands",
  "customers",
  "suppliers",
  "products",
  "stock_movements",
  "purchase_orders",
  "coupons",
  "orders",
  "order_items",
  "cash_registers",
  "cash_movements",
  "pdv_sales",
  "financial_accounts",
  "vehicles",
  "drivers",
  "deliveries",
  "freight_rules",
  "banners",
  "quote_requests",
  "contact_messages",
  "stock_alerts",
  "consent_logs",
  "fiscal_documents",
  "notification_logs",
  "idempotency_keys",
  "reviews",
  "newsletter",
  "settings",
  "audit_logs",
] as const;

export async function createSqliteSnapshot(
  label = "manual",
): Promise<{ fileName: string; filePath: string }> {
  const directory = path.resolve(
    process.env.BACKUP_DIR || path.join(process.cwd(), "backups"),
  );
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const fileName = `construir-${label.replace(/[^a-zA-Z0-9_-]/g, "")}-${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID()}.db`;
  const filePath = path.join(directory, fileName);
  await db.backup(filePath);
  fs.chmodSync(filePath, 0o600);
  return { fileName, filePath };
}

export function exportDatabaseJson(): Record<string, unknown> {
  return db.transaction(() => ({
    exported_at: new Date().toISOString(),
    schema_version: 3,
    data: Object.fromEntries(
      TABLES.map((table) => [
        table,
        db.prepare(`SELECT * FROM ${table}`).all(),
      ]),
    ),
  }))();
}

export async function restoreDatabaseJson(payload: {
  schema_version?: number;
  data?: Record<string, unknown[]>;
}): Promise<{
  restoredTables: Record<string, number>;
  preRestoreBackup: string;
}> {
  if (
    payload?.schema_version !== 3 ||
    !payload.data ||
    typeof payload.data !== "object" ||
    TABLES.some((table) => !Array.isArray(payload.data![table]))
  ) {
    throw new Error(
      "Backup incompleto ou incompatível. Exporte um backup integral na versão 3 antes de restaurar. Backups antigos devem ser recuperados por um responsável técnico.",
    );
  }
  const data = payload.data;
  let rowCount = 0;
  for (const table of TABLES) {
    const columns = new Set(
      (
        db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
      ).map((c) => c.name),
    );
    for (const row of data[table]) {
      rowCount++;
      if (
        !row ||
        typeof row !== "object" ||
        Array.isArray(row) ||
        Object.keys(row).some((key) => !columns.has(key))
      )
        throw new Error(`Registro inválido no backup de ${table}.`);
    }
  }
  if (rowCount > 100000)
    throw new Error(
      "Backup excede o limite da restauração online. Utilize o snapshot SQLite em manutenção.",
    );
  // A hot snapshot preserves committed WAL data before any change to the live database.
  const snapshot = await createSqliteSnapshot("pre-restore");
  const restoredTables: Record<string, number> = {};
  db.transaction(() => {
    db.pragma("defer_foreign_keys = ON");
    db.prepare("DELETE FROM sessions").run();
    db.prepare("DELETE FROM password_reset_tokens").run();
    for (const table of [...TABLES].reverse())
      db.prepare(`DELETE FROM ${table}`).run();
    for (const table of TABLES) {
      const columns = (
        db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
      ).map((c) => c.name);
      for (const raw of data[table]) {
        const row = raw as Record<string, unknown>;
        const keys = columns.filter((key) => Object.hasOwn(row, key));
        if (!keys.length) throw new Error(`Registro vazio em ${table}.`);
        db.prepare(
          `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`,
        ).run(...keys.map((key) => row[key]));
      }
      restoredTables[table] = data[table].length;
    }
    if ((db.pragma("foreign_key_check") as unknown[]).length)
      throw new Error(
        "Backup inconsistente: referências inválidas. A restauração foi revertida.",
      );
  })();
  return { restoredTables, preRestoreBackup: snapshot.fileName };
}
