import Database from 'better-sqlite3';
import path from 'path';

const dbPath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.resolve(process.cwd(), 'construir.db');
export const db = new Database(dbPath);

// Configurações de performance e integridade transacional
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function migrateUsersExpandedRoles(): void {
  const tableDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;

  if (!tableDef?.sql || (tableDef.sql.includes("'proprietario'") && tableDef.sql.includes("'financeiro'") && tableDef.sql.includes("'entregador'"))) {
    return;
  }

  db.pragma('foreign_keys = OFF');
  try {
    const tx = db.transaction(() => {
      db.exec(`
        CREATE TABLE users_migrated (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('proprietario','admin','gerente','financeiro','vendedor','caixa','estoquista','entregador','cliente')),
          active INTEGER NOT NULL DEFAULT 1,
          last_login TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_migrated (id, name, email, password_hash, role, active, last_login, created_at)
        SELECT id, name, email, password_hash, role, active, last_login, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_migrated RENAME TO users;
      `);
    });
    tx();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('proprietario','admin','gerente','financeiro','vendedor','caixa','estoquista','entregador','cliente')),
      active INTEGER NOT NULL DEFAULT 1,
      last_login TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      last_activity_at TEXT NOT NULL,
      ip TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK(type IN ('PF','PJ')) DEFAULT 'PF',
      name TEXT NOT NULL,
      document TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      addresses_json TEXT NOT NULL DEFAULT '[]',
      credit_limit_cents INTEGER NOT NULL DEFAULT 0,
      debt_balance_cents INTEGER NOT NULL DEFAULT 0,
      birth_date TEXT,
      notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      icon TEXT NOT NULL DEFAULT 'Package',
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      parent_id INTEGER REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sku TEXT NOT NULL UNIQUE,
      barcode TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      brand_id INTEGER NOT NULL REFERENCES brands(id),
      description TEXT NOT NULL DEFAULT '',
      specs_json TEXT NOT NULL DEFAULT '{}',
      images_json TEXT NOT NULL DEFAULT '[]',
      unit TEXT NOT NULL DEFAULT 'un',
      conversion_factor REAL NOT NULL DEFAULT 1,
      conversion_label TEXT DEFAULT '',
      cost_cents INTEGER NOT NULL DEFAULT 0,
      price_cents INTEGER NOT NULL DEFAULT 0,
      promo_price_cents INTEGER,
      promo_start TEXT,
      promo_end TEXT,
      weight_kg REAL NOT NULL DEFAULT 1,
      stock_qty REAL NOT NULL DEFAULT 0,
      reserved_qty REAL NOT NULL DEFAULT 0,
      min_stock REAL NOT NULL DEFAULT 5,
      allow_fraction INTEGER NOT NULL DEFAULT 0,
      allow_negative_stock INTEGER NOT NULL DEFAULT 0,
      featured INTEGER NOT NULL DEFAULT 0,
      is_new INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      sell_online INTEGER NOT NULL DEFAULT 1,
      sell_pdv INTEGER NOT NULL DEFAULT 1,
      sales_count INTEGER NOT NULL DEFAULT 0,
      ncm TEXT DEFAULT '68109900',
      cfop TEXT DEFAULT '5102',
      cest TEXT DEFAULT '',
      csosn TEXT DEFAULT '102',
      origin INTEGER DEFAULT 0,
      volume_m3 REAL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      type TEXT NOT NULL CHECK(type IN ('entrada','saida','ajuste','venda_online','venda_pdv','devolucao','cancelamento','inventario')),
      qty REAL NOT NULL,
      prev_balance REAL NOT NULL,
      new_balance REAL NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      user_id INTEGER REFERENCES users(id),
      user_name TEXT DEFAULT 'Sistema',
      origin TEXT NOT NULL DEFAULT 'painel',
      ref_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      cnpj TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      address TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      status TEXT NOT NULL CHECK(status IN ('rascunho','enviado','recebido','cancelado')) DEFAULT 'rascunho',
      total_cents INTEGER NOT NULL DEFAULT 0,
      items_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT DEFAULT '',
      user_id INTEGER REFERENCES users(id),
      received_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK(type IN ('percent','fixed')),
      value REAL NOT NULL,
      min_order_cents INTEGER NOT NULL DEFAULT 0,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      valid_from TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      category_ids_json TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id),
      user_id INTEGER REFERENCES users(id),
      customer_name TEXT NOT NULL,
      customer_document TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('aguardando_pagamento','pago','em_separacao','enviado','pronto_retirada','entregue','cancelado')),
      payment_method TEXT NOT NULL CHECK(payment_method IN ('pix','cartao','boleto','retirada')),
      payment_status TEXT NOT NULL CHECK(payment_status IN ('pendente','aprovado','expirado','estornado')),
      delivery_type TEXT NOT NULL CHECK(delivery_type IN ('entrega','retirada')),
      address_json TEXT NOT NULL DEFAULT '{}',
      subtotal_cents INTEGER NOT NULL,
      discount_cents INTEGER NOT NULL DEFAULT 0,
      coupon_code TEXT,
      shipping_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL,
      installments INTEGER NOT NULL DEFAULT 1,
      payment_code TEXT,
      expires_at TEXT,
      stock_deducted INTEGER NOT NULL DEFAULT 0,
      history_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT DEFAULT '',
      lookup_token TEXT,
      gateway_provider TEXT DEFAULT 'sandbox',
      gateway_tx_id TEXT,
      shipping_weight_kg REAL DEFAULT 0,
      fiscal_status TEXT DEFAULT 'nao_emitida',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      unit TEXT NOT NULL,
      qty REAL NOT NULL,
      unit_price_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cash_registers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      operator_id INTEGER NOT NULL REFERENCES users(id),
      operator_name TEXT NOT NULL,
      opened_at TEXT NOT NULL DEFAULT (datetime('now')),
      closed_at TEXT,
      initial_cents INTEGER NOT NULL DEFAULT 0,
      expected_cents INTEGER NOT NULL DEFAULT 0,
      counted_cents INTEGER,
      difference_cents INTEGER,
      status TEXT NOT NULL CHECK(status IN ('aberto','fechado')) DEFAULT 'aberto',
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS cash_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      register_id INTEGER NOT NULL REFERENCES cash_registers(id),
      type TEXT NOT NULL CHECK(type IN ('sangria','suprimento','venda','recebimento')),
      amount_cents INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      user_id INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pdv_sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_number INTEGER NOT NULL UNIQUE,
      register_id INTEGER REFERENCES cash_registers(id),
      operator_id INTEGER NOT NULL REFERENCES users(id),
      operator_name TEXT NOT NULL,
      customer_id INTEGER REFERENCES customers(id),
      customer_name TEXT DEFAULT 'Consumidor Final',
      customer_doc_note TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('concluida','espera','orcamento','cancelada','devolvida')) DEFAULT 'concluida',
      subtotal_cents INTEGER NOT NULL,
      discount_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL,
      change_cents INTEGER NOT NULL DEFAULT 0,
      payments_json TEXT NOT NULL DEFAULT '[]',
      items_json TEXT NOT NULL DEFAULT '[]',
      delivery_order_id INTEGER,
      valid_until TEXT,
      cancel_reason TEXT,
      authorized_by TEXT,
      fiscal_status TEXT DEFAULT 'nao_fiscal',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS financial_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('receber','pagar')),
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Vendas',
      amount_cents INTEGER NOT NULL,
      paid_cents INTEGER NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL,
      paid_at TEXT,
      status TEXT NOT NULL CHECK(status IN ('pendente','parcial','pago','vencido','cancelado')) DEFAULT 'pendente',
      customer_id INTEGER REFERENCES customers(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      ref_type TEXT,
      ref_id INTEGER,
      payment_method TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plate TEXT NOT NULL UNIQUE,
      model TEXT NOT NULL,
      vehicle_type TEXT NOT NULL DEFAULT 'Caminhão Toco',
      capacity_kg REAL NOT NULL DEFAULT 4000,
      capacity_m3 REAL NOT NULL DEFAULT 8,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      license_category TEXT NOT NULL DEFAULT 'C',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES orders(id),
      pdv_sale_id INTEGER REFERENCES pdv_sales(id),
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_json TEXT NOT NULL DEFAULT '{}',
      driver_name TEXT DEFAULT '',
      vehicle TEXT DEFAULT '',
      route_name TEXT DEFAULT '',
      fee_cents INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('aguardando','em_rota','entregue','problema')) DEFAULT 'aguardando',
      receiver_name TEXT,
      proof_note TEXT,
      delivered_at TEXT,
      scheduled_date TEXT,
      scheduled_window TEXT DEFAULT '',
      vehicle_id INTEGER REFERENCES vehicles(id),
      driver_id INTEGER REFERENCES drivers(id),
      occurrence_log TEXT DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS freight_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      cep_start TEXT NOT NULL,
      cep_end TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      fee_cents INTEGER NOT NULL,
      estimated_days INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      fee_per_kg_cents INTEGER NOT NULL DEFAULT 0,
      max_weight_kg REAL NOT NULL DEFAULT 5000,
      bulk_fee_cents INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      cta_text TEXT NOT NULL,
      cta_link TEXT NOT NULL,
      image_url TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS quote_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      message TEXT NOT NULL,
      items_text TEXT NOT NULL,
      attachment_name TEXT,
      attachment_path TEXT,
      attachment_mime TEXT,
      attachment_size INTEGER,
      converted_ref TEXT,
      updated_at TEXT,
      status TEXT NOT NULL CHECK(status IN ('novo','em_atendimento','enviado','convertido')) DEFAULT 'novo',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('novo','em_atendimento','respondido','arquivado')) DEFAULT 'novo',
      admin_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      notified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consent_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      preferences_json TEXT NOT NULL DEFAULT '{}',
      ip TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fiscal_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_type TEXT NOT NULL CHECK(ref_type IN ('order','pdv_sale')),
      ref_id INTEGER NOT NULL,
      doc_type TEXT NOT NULL CHECK(doc_type IN ('NF-e','NFC-e','CUPOM_NAO_FISCAL')),
      series TEXT NOT NULL DEFAULT '001',
      number TEXT NOT NULL,
      access_key TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('nao_fiscal','rascunho','pendente_integracao','autorizada','rejeitada','cancelada','contingencia')) DEFAULT 'nao_fiscal',
      provider TEXT NOT NULL DEFAULT 'manual_nao_fiscal',
      total_cents INTEGER NOT NULL DEFAULT 0,
      xml_preview TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL CHECK(channel IN ('email','whatsapp')),
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('enviado','pendente_configuracao','erro')) DEFAULT 'pendente_configuracao',
      provider_response TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      response_json TEXT NOT NULL,
      status_code INTEGER NOT NULL DEFAULT 200,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT,
      before_json TEXT,
      after_json TEXT,
      ip TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Índices para busca rápida
    CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_pdv_sales_created ON pdv_sales(created_at);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_prod ON stock_movements(product_id);
    CREATE INDEX IF NOT EXISTS idx_financial_due ON financial_accounts(due_date);
    CREATE INDEX IF NOT EXISTS idx_stock_alerts_prod ON stock_alerts(product_id);
    CREATE INDEX IF NOT EXISTS idx_fiscal_ref ON fiscal_documents(ref_type, ref_id);
  `);

  ensureColumn('idempotency_keys', 'request_hash', "TEXT NOT NULL DEFAULT ''");

  // Migrações incrementais não destrutivas para bases existentes
  migrateUsersExpandedRoles();

  ensureColumn('categories', 'parent_id', 'INTEGER REFERENCES categories(id) ON DELETE SET NULL');
  ensureColumn('products', 'ncm', "TEXT DEFAULT '68109900'");
  ensureColumn('products', 'cfop', "TEXT DEFAULT '5102'");
  ensureColumn('products', 'cest', "TEXT DEFAULT ''");
  ensureColumn('products', 'csosn', "TEXT DEFAULT '102'");
  ensureColumn('products', 'origin', 'INTEGER DEFAULT 0');
  ensureColumn('products', 'volume_m3', 'REAL DEFAULT 0');
  ensureColumn('orders', 'lookup_token', 'TEXT');
  ensureColumn('orders', 'gateway_provider', "TEXT DEFAULT 'sandbox'");
  ensureColumn('orders', 'gateway_tx_id', 'TEXT');
  ensureColumn('orders', 'shipping_weight_kg', 'REAL DEFAULT 0');
  ensureColumn('orders', 'fiscal_status', "TEXT DEFAULT 'nao_emitida'");
  ensureColumn('freight_rules', 'fee_per_kg_cents', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('freight_rules', 'max_weight_kg', 'REAL NOT NULL DEFAULT 5000');
  ensureColumn('freight_rules', 'bulk_fee_cents', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('deliveries', 'scheduled_date', 'TEXT');
  ensureColumn('deliveries', 'scheduled_window', "TEXT DEFAULT ''");
  ensureColumn('deliveries', 'vehicle_id', 'INTEGER REFERENCES vehicles(id)');
  ensureColumn('deliveries', 'driver_id', 'INTEGER REFERENCES drivers(id)');
  ensureColumn('deliveries', 'occurrence_log', "TEXT DEFAULT '[]'");
  ensureColumn('quote_requests', 'attachment_path', 'TEXT');
  ensureColumn('quote_requests', 'attachment_mime', 'TEXT');
  ensureColumn('quote_requests', 'attachment_size', 'INTEGER');
  ensureColumn('quote_requests', 'converted_ref', 'TEXT');
  ensureColumn('quote_requests', 'updated_at', 'TEXT');
  ensureColumn('pdv_sales', 'fiscal_status', "TEXT DEFAULT 'nao_fiscal'");

  db.prepare("INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (1, 'initial_schema')").run();
  db.prepare("INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (2, 'audit_security_fiscal_fleet_rbac')").run();
  db.prepare("INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (3, 'idempotency_request_hash')").run();
}

