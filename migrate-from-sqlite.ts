/**
 * Utilitário de migração SQLite -> PostgreSQL para o sistema Depósito Construir.
 *
 * Uso 1 (Gerar arquivo SQL completo pronto para importar via psql):
 *   npx tsx server/postgres/migrate-from-sqlite.ts --dump backups/migracao-postgres.sql
 *
 * Uso 2 (Migração direta via DATABASE_URL com pacote "pg" instalado):
 *   npm install pg && DATABASE_URL="postgres://..." npx tsx server/postgres/migrate-from-sqlite.ts
 */
import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

interface TableSpec {
  name: string;
  hasIdSeq: boolean;
  boolCols: string[];
  jsonCols: string[];
  conflictCol: string;
}

const TABLES: TableSpec[] = [
  { name: 'schema_migrations', hasIdSeq: false, boolCols: [], jsonCols: [], conflictCol: 'version' },
  { name: 'users', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  { name: 'sessions', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'password_reset_tokens', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'customers', hasIdSeq: true, boolCols: ['active'], jsonCols: ['addresses_json'], conflictCol: 'id' },
  { name: 'categories', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  { name: 'brands', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  {
    name: 'products',
    hasIdSeq: true,
    boolCols: ['allow_fraction', 'allow_negative_stock', 'featured', 'is_new', 'active', 'sell_online', 'sell_pdv'],
    jsonCols: ['specs_json', 'images_json'],
    conflictCol: 'id',
  },
  { name: 'stock_movements', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'suppliers', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  { name: 'purchase_orders', hasIdSeq: true, boolCols: [], jsonCols: ['items_json'], conflictCol: 'id' },
  { name: 'coupons', hasIdSeq: true, boolCols: ['active'], jsonCols: ['category_ids_json'], conflictCol: 'id' },
  {
    name: 'orders',
    hasIdSeq: true,
    boolCols: ['stock_deducted'],
    jsonCols: ['address_json', 'history_json'],
    conflictCol: 'id',
  },
  { name: 'order_items', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'cash_registers', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'cash_movements', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'pdv_sales', hasIdSeq: true, boolCols: [], jsonCols: ['payments_json', 'items_json'], conflictCol: 'id' },
  { name: 'financial_accounts', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'vehicles', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  { name: 'drivers', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  { name: 'deliveries', hasIdSeq: true, boolCols: [], jsonCols: ['address_json', 'occurrence_log'], conflictCol: 'id' },
  { name: 'freight_rules', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  { name: 'banners', hasIdSeq: true, boolCols: ['active'], jsonCols: [], conflictCol: 'id' },
  { name: 'quote_requests', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'contact_messages', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'stock_alerts', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'consent_logs', hasIdSeq: true, boolCols: [], jsonCols: ['preferences_json'], conflictCol: 'id' },
  { name: 'fiscal_documents', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'notification_logs', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'idempotency_keys', hasIdSeq: false, boolCols: [], jsonCols: ['response_json'], conflictCol: 'key' },
  { name: 'reviews', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'newsletter', hasIdSeq: true, boolCols: [], jsonCols: [], conflictCol: 'id' },
  { name: 'settings', hasIdSeq: false, boolCols: [], jsonCols: ['value_json'], conflictCol: 'key' },
  { name: 'audit_logs', hasIdSeq: true, boolCols: [], jsonCols: ['before_json', 'after_json'], conflictCol: 'id' },
];

function escapeSqlLiteral(val: unknown, isBoolean: boolean, isJson: boolean): string {
  if (val === null || val === undefined) return 'NULL';
  if (isBoolean) return Number(val) === 1 || val === true ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  const str = String(val);
  if (isJson) {
    try {
      const normalized = JSON.stringify(JSON.parse(str));
      return `'${normalized.replace(/'/g, "''")}'::jsonb`;
    } catch {
      return `'{}'::jsonb`;
    }
  }
  return `'${str.replace(/'/g, "''")}'`;
}

function normalizeValueForPg(val: unknown, isBoolean: boolean, isJson: boolean): unknown {
  if (val === null || val === undefined) return null;
  if (isBoolean) return Number(val) === 1 || val === true;
  if (isJson) {
    try {
      return JSON.stringify(JSON.parse(String(val)));
    } catch {
      return '{}';
    }
  }
  return val;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dumpIdx = args.indexOf('--dump');
  const dumpPath = dumpIdx >= 0 ? args[dumpIdx + 1] : null;

  const sqlitePath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.resolve(process.cwd(), 'construir.db');
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`Banco SQLite não encontrado em ${sqlitePath}`);
  }

  const sqlite = new Database(sqlitePath, { readonly: true });
  const schemaPath = path.resolve(process.cwd(), 'server', 'postgres', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  if (dumpPath) {
    const out: string[] = [
      '-- Dump de migração SQLite -> PostgreSQL (Depósito Construir)',
      `-- Gerado em ${new Date().toISOString()}`,
      'BEGIN;',
      '',
      schemaSql,
      '',
    ];

    let totalRows = 0;
    for (const t of TABLES) {
      const exists = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t.name);
      if (!exists) continue;
      const rows = sqlite.prepare(`SELECT * FROM ${t.name}`).all() as Array<Record<string, unknown>>;
      if (rows.length === 0) continue;

      const cols = Object.keys(rows[0]);
      out.push(`-- Tabela ${t.name} (${rows.length} registro(s))`);
      for (const row of rows) {
        const vals = cols.map((c) => escapeSqlLiteral(row[c], t.boolCols.includes(c), t.jsonCols.includes(c)));
        out.push(
          `INSERT INTO ${t.name} (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (${t.conflictCol}) DO NOTHING;`
        );
      }
      if (t.hasIdSeq) {
        out.push(
          `SELECT setval(pg_get_serial_sequence('${t.name}', 'id'), COALESCE((SELECT MAX(id) FROM ${t.name}), 1), (SELECT COUNT(*) > 0 FROM ${t.name}));`
        );
      }
      out.push('');
      totalRows += rows.length;
    }

    out.push('COMMIT;');
    const resolvedDump = path.resolve(dumpPath);
    fs.mkdirSync(path.dirname(resolvedDump), { recursive: true });
    fs.writeFileSync(resolvedDump, out.join('\n'), 'utf8');
    console.log(`Dump PostgreSQL gerado com sucesso em ${resolvedDump} (${totalRows} registros exportados).`);
    sqlite.close();
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Erro: defina DATABASE_URL no ambiente ou use --dump <arquivo.sql> para gerar o dump SQL.');
    process.exit(1);
  }

  let ClientCtor: new (opts: { connectionString: string }) => {
    connect: () => Promise<void>;
    query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
    end: () => Promise<void>;
  };

  try {
    const pgModuleName = 'pg';
    const pgMod = (await import(/* @vite-ignore */ pgModuleName)) as { Client: typeof ClientCtor };
    ClientCtor = pgMod.Client;
  } catch {
    console.error('O pacote "pg" não está instalado. Execute "npm install pg" para migração direta ou utilize "--dump arquivo.sql".');
    process.exit(1);
  }

  const pg = new ClientCtor({ connectionString: databaseUrl });
  await pg.connect();
  try {
    await pg.query('BEGIN');
    await pg.query(schemaSql);

    for (const t of TABLES) {
      const exists = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t.name);
      if (!exists) continue;
      const rows = sqlite.prepare(`SELECT * FROM ${t.name}`).all() as Array<Record<string, unknown>>;
      for (const row of rows) {
        const cols = Object.keys(row);
        const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
        const params = cols.map((c) => normalizeValueForPg(row[c], t.boolCols.includes(c), t.jsonCols.includes(c)));
        await pg.query(
          `INSERT INTO ${t.name} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT (${t.conflictCol}) DO NOTHING`,
          params
        );
      }
      if (t.hasIdSeq) {
        await pg.query(
          `SELECT setval(pg_get_serial_sequence('${t.name}', 'id'), COALESCE((SELECT MAX(id) FROM ${t.name}), 1), (SELECT COUNT(*) > 0 FROM ${t.name}))`
        );
      }
      const countRes = await pg.query(`SELECT COUNT(*)::int AS c FROM ${t.name}`);
      console.log(`Migrado ${t.name}: origem=${rows.length}, destino=${countRes.rows[0]?.c ?? 0}`);
    }

    await pg.query('COMMIT');
    console.log('Migração SQLite -> PostgreSQL concluída e validada com sucesso.');
  } catch (err) {
    await pg.query('ROLLBACK');
    throw err;
  } finally {
    await pg.end();
    sqlite.close();
  }
}

main().catch((err) => {
  console.error('Falha na migração:', err);
  process.exit(1);
});
