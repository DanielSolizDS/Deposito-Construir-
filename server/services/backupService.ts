import fs from 'fs';
import path from 'path';
import { db } from '../db.ts';

export async function createSqliteSnapshot(label = 'manual'): Promise<{ fileName: string; filePath: string }> {
  const backupsDir = path.resolve(process.cwd(), 'backups');
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `construir-${safeLabel}-${stamp}.db`;
  const filePath = path.join(backupsDir, fileName);
  await db.backup(filePath);
  return { fileName, filePath };
}

export function exportDatabaseJson(): Record<string, unknown> {
  return {
    exported_at: new Date().toISOString(),
    schema_version: 2,
    data: {
      categories: db.prepare('SELECT * FROM categories').all(),
      brands: db.prepare('SELECT * FROM brands').all(),
      products: db.prepare('SELECT * FROM products').all(),
      customers: db.prepare('SELECT * FROM customers').all(),
      suppliers: db.prepare('SELECT * FROM suppliers').all(),
      purchase_orders: db.prepare('SELECT * FROM purchase_orders').all(),
      freight_rules: db.prepare('SELECT * FROM freight_rules').all(),
      coupons: db.prepare('SELECT * FROM coupons').all(),
      banners: db.prepare('SELECT * FROM banners').all(),
      vehicles: db.prepare('SELECT * FROM vehicles').all(),
      drivers: db.prepare('SELECT * FROM drivers').all(),
      orders: db.prepare('SELECT * FROM orders').all(),
      order_items: db.prepare('SELECT * FROM order_items').all(),
      pdv_sales: db.prepare('SELECT * FROM pdv_sales').all(),
      financial_accounts: db.prepare('SELECT * FROM financial_accounts').all(),
      deliveries: db.prepare('SELECT * FROM deliveries').all(),
      quote_requests: db.prepare('SELECT * FROM quote_requests').all(),
      contact_messages: db.prepare('SELECT * FROM contact_messages').all(),
      stock_alerts: db.prepare('SELECT * FROM stock_alerts').all(),
      settings: db.prepare('SELECT * FROM settings').all(),
    },
  };
}

export async function restoreDatabaseJson(payload: {
  data?: Record<string, unknown[]>;
}): Promise<{ restoredTables: Record<string, number>; preRestoreBackup: string }> {
  if (!payload || typeof payload !== 'object' || !payload.data || typeof payload.data !== 'object') {
    throw new Error('Arquivo de backup inválido. Estrutura JSON esperada: { exported_at, data: { ... } }.');
  }

  // Snapshot obrigatório antes de sobrescrever dados
  const snap = await createSqliteSnapshot('pre-restore');
  const data = payload.data;
  const restoredTables: Record<string, number> = {};

  const tx = db.transaction(() => {
    db.pragma('foreign_keys = OFF');
    try {
      const insertSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value_json) VALUES (?, ?)');
      if (Array.isArray(data.settings)) {
        for (const row of data.settings as Array<{ key?: string; value_json?: string }>) {
          if (row.key && row.value_json) {
            insertSetting.run(String(row.key), String(row.value_json));
          }
        }
        restoredTables.settings = data.settings.length;
      }

      if (Array.isArray(data.categories)) {
        const stmt = db.prepare(
          'INSERT OR REPLACE INTO categories (id, name, slug, icon, sort_order, active, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        for (const r of data.categories as Array<Record<string, unknown>>) {
          stmt.run(r.id, r.name, r.slug, r.icon || 'Package', r.sort_order ?? 0, r.active ?? 1, r.parent_id ?? null);
        }
        restoredTables.categories = data.categories.length;
      }

      if (Array.isArray(data.brands)) {
        const stmt = db.prepare('INSERT OR REPLACE INTO brands (id, name, slug, active) VALUES (?, ?, ?, ?)');
        for (const r of data.brands as Array<Record<string, unknown>>) {
          stmt.run(r.id, r.name, r.slug, r.active ?? 1);
        }
        restoredTables.brands = data.brands.length;
      }

      if (Array.isArray(data.products)) {
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO products (
            id, name, sku, barcode, category_id, brand_id, description, specs_json, images_json, unit,
            conversion_factor, conversion_label, cost_cents, price_cents, promo_price_cents, promo_start, promo_end,
            weight_kg, stock_qty, reserved_qty, min_stock, allow_fraction, allow_negative_stock, featured, is_new,
            active, sell_online, sell_pdv, sales_count, ncm, cfop, cest, csosn, origin, volume_m3
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.products as Array<Record<string, unknown>>) {
          stmt.run(
            r.id,
            r.name,
            r.sku,
            r.barcode,
            r.category_id,
            r.brand_id,
            r.description || '',
            r.specs_json || '{}',
            r.images_json || '[]',
            r.unit || 'un',
            r.conversion_factor ?? 1,
            r.conversion_label || '',
            r.cost_cents ?? 0,
            r.price_cents ?? 0,
            r.promo_price_cents ?? null,
            r.promo_start ?? null,
            r.promo_end ?? null,
            r.weight_kg ?? 1,
            r.stock_qty ?? 0,
            r.reserved_qty ?? 0,
            r.min_stock ?? 5,
            r.allow_fraction ?? 0,
            r.allow_negative_stock ?? 0,
            r.featured ?? 0,
            r.is_new ?? 0,
            r.active ?? 1,
            r.sell_online ?? 1,
            r.sell_pdv ?? 1,
            r.sales_count ?? 0,
            r.ncm || '68109900',
            r.cfop || '5102',
            r.cest || '',
            r.csosn || '102',
            r.origin ?? 0,
            r.volume_m3 ?? 0
          );
        }
        restoredTables.products = data.products.length;
      }

      if (Array.isArray(data.freight_rules)) {
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO freight_rules (id, name, cep_start, cep_end, neighborhood, fee_cents, estimated_days, active, fee_per_kg_cents, max_weight_kg, bulk_fee_cents)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.freight_rules as Array<Record<string, unknown>>) {
          stmt.run(
            r.id,
            r.name,
            r.cep_start,
            r.cep_end,
            r.neighborhood,
            r.fee_cents,
            r.estimated_days ?? 1,
            r.active ?? 1,
            r.fee_per_kg_cents ?? 0,
            r.max_weight_kg ?? 5000,
            r.bulk_fee_cents ?? 0
          );
        }
        restoredTables.freight_rules = data.freight_rules.length;
      }

      if (Array.isArray(data.coupons)) {
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO coupons (id, code, type, value, min_order_cents, max_uses, used_count, valid_from, valid_until, category_ids_json, active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.coupons as Array<Record<string, unknown>>) {
          stmt.run(
            r.id,
            r.code,
            r.type,
            r.value,
            r.min_order_cents ?? 0,
            r.max_uses ?? 100,
            r.used_count ?? 0,
            r.valid_from,
            r.valid_until,
            r.category_ids_json || '[]',
            r.active ?? 1
          );
        }
        restoredTables.coupons = data.coupons.length;
      }

      if (Array.isArray(data.banners)) {
        const stmt = db.prepare(
          'INSERT OR REPLACE INTO banners (id, title, subtitle, cta_text, cta_link, image_url, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        for (const r of data.banners as Array<Record<string, unknown>>) {
          stmt.run(r.id, r.title, r.subtitle, r.cta_text, r.cta_link, r.image_url || '', r.active ?? 1, r.sort_order ?? 0);
        }
        restoredTables.banners = data.banners.length;
      }

      if (Array.isArray(data.customers)) {
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO customers (id, user_id, type, name, document, phone, email, addresses_json, credit_limit_cents, debt_balance_cents, birth_date, notes, active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.customers as Array<Record<string, unknown>>) {
          stmt.run(
            r.id,
            r.user_id ?? null,
            r.type || 'PF',
            r.name,
            r.document,
            r.phone,
            r.email ?? null,
            r.addresses_json || '[]',
            r.credit_limit_cents ?? 0,
            r.debt_balance_cents ?? 0,
            r.birth_date ?? null,
            r.notes || '',
            r.active ?? 1
          );
        }
        restoredTables.customers = data.customers.length;
      }

      if (Array.isArray(data.suppliers)) {
        const stmt = db.prepare(
          'INSERT OR REPLACE INTO suppliers (id, name, cnpj, phone, email, address, notes, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        for (const r of data.suppliers as Array<Record<string, unknown>>) {
          stmt.run(r.id, r.name, r.cnpj, r.phone, r.email ?? null, r.address || '', r.notes || '', r.active ?? 1);
        }
        restoredTables.suppliers = data.suppliers.length;
      }
    } finally {
      db.pragma('foreign_keys = ON');
    }
  });

  tx();
  return { restoredTables, preRestoreBackup: snap.fileName };
}
