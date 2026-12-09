import { Router } from 'express';
import bcrypt from 'bcryptjs';
import path from 'path';
import fs from 'fs';
import { db } from '../db.ts';
import { type AuthRequest, isSafeImageUrl, logAudit, requireAuth, requireRole } from '../auth.ts';
import { releaseExpiredOrders } from './orders.ts';
import { getGatewayStatus } from '../services/paymentGateway.ts';
import { emitFiscalDocument, getFiscalConfigStatus } from '../services/fiscalService.ts';
import { dispatchNotification, getNotificationConfigStatus } from '../services/notificationService.ts';
import { exportDatabaseJson, restoreDatabaseJson } from '../services/backupService.ts';

export const adminRouter = Router();

const QUOTES_UPLOAD_DIR = path.resolve(process.env.UPLOADS_DIR || path.join(process.cwd(), 'server', 'uploads'), 'quotes');

// Todos os endpoints administrativos exigem usuário interno (não cliente)
adminRouter.use(
  requireAuth,
  requireRole('proprietario', 'admin', 'gerente', 'financeiro', 'vendedor', 'caixa', 'estoquista', 'entregador')
);

function sanitizeImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((u) => String(u || '').trim()).filter((u) => isSafeImageUrl(u)).slice(0, 8);
}

// 1. DASHBOARD E NOTIFICAÇÕES
adminRouter.get('/dashboard', (req: AuthRequest, res) => {
  releaseExpiredOrders();
  const periodDays = Math.min(365, Math.max(7, Number(req.query.days || 30) || 30));
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);
  const yearStr = todayStr.slice(0, 4);

  const onlineToday = db
    .prepare("SELECT COALESCE(SUM(total_cents), 0) as s, COUNT(*) as c FROM orders WHERE status != 'cancelado' AND payment_status = 'aprovado' AND substr(created_at, 1, 10) = ?")
    .get(todayStr) as { s: number; c: number };
  const pdvToday = db
    .prepare("SELECT COALESCE(SUM(total_cents), 0) as s, COUNT(*) as c FROM pdv_sales WHERE status = 'concluida' AND substr(created_at, 1, 10) = ?")
    .get(todayStr) as { s: number; c: number };

  const onlineMonth = db
    .prepare("SELECT COALESCE(SUM(total_cents), 0) as s, COUNT(*) as c FROM orders WHERE status != 'cancelado' AND payment_status = 'aprovado' AND substr(created_at, 1, 7) = ?")
    .get(monthStr) as { s: number; c: number };
  const pdvMonth = db
    .prepare("SELECT COALESCE(SUM(total_cents), 0) as s, COUNT(*) as c FROM pdv_sales WHERE status = 'concluida' AND substr(created_at, 1, 7) = ?")
    .get(monthStr) as { s: number; c: number };

  const onlineYear = db
    .prepare("SELECT COALESCE(SUM(total_cents), 0) as s FROM orders WHERE status != 'cancelado' AND payment_status = 'aprovado' AND substr(created_at, 1, 4) = ?")
    .get(yearStr) as { s: number };
  const pdvYear = db
    .prepare("SELECT COALESCE(SUM(total_cents), 0) as s FROM pdv_sales WHERE status = 'concluida' AND substr(created_at, 1, 4) = ?")
    .get(yearStr) as { s: number };

  const totalMonthSalesCount = onlineMonth.c + pdvMonth.c;
  const totalMonthCents = onlineMonth.s + pdvMonth.s;
  const avgTicketCents = totalMonthSalesCount > 0 ? Math.round(totalMonthCents / totalMonthSalesCount) : 0;

  const pendingOrders = db
    .prepare("SELECT COUNT(*) as c FROM orders WHERE status IN ('aguardando_pagamento','pago','em_separacao')")
    .get() as { c: number };
  const pendingDeliveries = db
    .prepare("SELECT COUNT(*) as c FROM deliveries WHERE status IN ('aguardando','em_rota')")
    .get() as { c: number };
  const lowStockCount = db
    .prepare('SELECT COUNT(*) as c FROM products WHERE active = 1 AND (stock_qty - reserved_qty) <= min_stock')
    .get() as { c: number };
  const dueSoonCutoff = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const billsDueCount = db
    .prepare(
      "SELECT COUNT(*) as c, COALESCE(SUM(amount_cents - paid_cents), 0) as s FROM financial_accounts WHERE type = 'pagar' AND status IN ('pendente','parcial','vencido') AND due_date <= ?"
    )
    .get(dueSoonCutoff) as { c: number; s: number };

  // Margem média estimada de catálogo ativo
  const marginRow = db
    .prepare(
      `SELECT COALESCE(AVG(CASE WHEN COALESCE(promo_price_cents, price_cents) > 0 THEN ((COALESCE(promo_price_cents, price_cents) - cost_cents) * 100.0) / COALESCE(promo_price_cents, price_cents) ELSE 0 END), 0) as avg_margin
       FROM products WHERE active = 1`
    )
    .get() as { avg_margin: number };

  // Série dinâmica (7, 30, 90 ou 365 dias)
  const dailyMap = new Map<string, { date: string; online_cents: number; pdv_cents: number }>();
  for (let i = periodDays - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    dailyMap.set(d, { date: d, online_cents: 0, pdv_cents: 0 });
  }
  const startPeriod = new Date(Date.now() - (periodDays - 1) * 86400000).toISOString().slice(0, 10);
  const onlineRows = db
    .prepare("SELECT substr(created_at, 1, 10) as d, SUM(total_cents) as s FROM orders WHERE status != 'cancelado' AND payment_status = 'aprovado' AND substr(created_at, 1, 10) >= ? GROUP BY d")
    .all(startPeriod) as Array<{ d: string; s: number }>;
  for (const r of onlineRows) {
    const item = dailyMap.get(r.d);
    if (item) item.online_cents = r.s;
  }
  const pdvRows = db
    .prepare("SELECT substr(created_at, 1, 10) as d, SUM(total_cents) as s FROM pdv_sales WHERE status = 'concluida' AND substr(created_at, 1, 10) >= ? GROUP BY d")
    .all(startPeriod) as Array<{ d: string; s: number }>;
  for (const r of pdvRows) {
    const item = dailyMap.get(r.d);
    if (item) item.pdv_cents = r.s;
  }

  const catSales = db.prepare(`
    SELECT c.name, SUM(lines.total_cents) total_cents FROM (
      SELECT oi.product_id,oi.total_cents FROM order_items oi JOIN orders o ON o.id=oi.order_id
      WHERE o.payment_status='aprovado' AND o.status!='cancelado' AND substr(o.created_at,1,10)>=?
      UNION ALL
      SELECT json_extract(item.value,'$.product_id'),json_extract(item.value,'$.total_cents')
      FROM pdv_sales s,json_each(s.items_json) item WHERE s.status='concluida' AND substr(s.created_at,1,10)>=?
    ) lines JOIN products p ON p.id=lines.product_id JOIN categories c ON c.id=p.category_id
    GROUP BY c.id ORDER BY total_cents DESC LIMIT 8
  `).all(startPeriod,startPeriod);

  const paymentBreakdown = db.prepare(`
    SELECT COALESCE(payment_method,'outros') method,SUM(paid_cents) total_cents,COUNT(*) count
    FROM financial_accounts WHERE type='receber' AND status!='cancelado' AND paid_cents>0 AND substr(COALESCE(paid_at,created_at),1,10)>=?
    GROUP BY method ORDER BY total_cents DESC
  `).all(startPeriod);

  const productActivity = `WITH activity AS (
    SELECT oi.product_id,oi.order_id, 'online' channel FROM order_items oi JOIN orders o ON o.id=oi.order_id
    WHERE o.status!='cancelado' AND o.payment_status='aprovado' AND substr(o.created_at,1,10)>=?
    UNION ALL
    SELECT json_extract(item.value,'$.product_id'),s.id,'pdv' FROM pdv_sales s,json_each(s.items_json) item
    WHERE s.status='concluida' AND substr(s.created_at,1,10)>=?
  ), counts AS (SELECT product_id,COUNT(DISTINCT channel||':'||order_id) sales_count FROM activity GROUP BY product_id)
  SELECT p.id,p.name,p.sku,p.unit,p.price_cents,p.cost_cents,p.stock_qty,p.reserved_qty,COALESCE(counts.sales_count,0) sales_count
  FROM products p LEFT JOIN counts ON counts.product_id=p.id WHERE p.active=1`;
  const topProducts=db.prepare(productActivity+' AND COALESCE(counts.sales_count,0)>0 ORDER BY sales_count DESC LIMIT 6').all(startPeriod,startPeriod);
  const stagnantProducts=db.prepare(productActivity+' AND p.stock_qty>0 ORDER BY sales_count ASC,p.stock_qty DESC LIMIT 6').all(startPeriod,startPeriod);

  const topOperators = db
    .prepare("SELECT operator_name as name, COUNT(*) as count, SUM(total_cents) as total_cents FROM pdv_sales WHERE status = 'concluida' AND substr(created_at,1,10)>=? GROUP BY operator_name ORDER BY total_cents DESC LIMIT 5")
    .all(startPeriod);

  const mySalesCount =
    req.user!.role === 'vendedor'
      ? (db.prepare("SELECT COUNT(*) as c, COALESCE(SUM(total_cents), 0) as s FROM pdv_sales WHERE operator_id = ?").get(req.user!.id) as { c: number; s: number })
      : null;

  res.json({
    updated_at: new Date().toISOString(),
    period: {start:startPeriod,end:todayStr},
    kpis: {
      sales_today_cents: onlineToday.s + pdvToday.s,
      sales_today_count: onlineToday.c + pdvToday.c,
      sales_month_cents: totalMonthCents,
      sales_year_cents: onlineYear.s + pdvYear.s,
      sales_month_count: totalMonthSalesCount,
      avg_ticket_cents: avgTicketCents,
      avg_margin_percent: Number((marginRow.avg_margin || 0).toFixed(1)),
      pending_orders: pendingOrders.c,
      pending_deliveries: pendingDeliveries.c,
      low_stock_count: lowStockCount,
      bills_due_count: billsDueCount.c,
      bills_due_cents: billsDueCount.s,
      online_month_cents: onlineMonth.s,
      pdv_month_cents: pdvMonth.s,
    },
    daily_series: Array.from(dailyMap.values()),
    category_sales: catSales,
    payment_breakdown: paymentBreakdown,
    top_products: topProducts,
    stagnant_products: stagnantProducts,
    top_operators: topOperators,
    my_sales: mySalesCount,
  });
});

adminRouter.get('/notifications', (req: AuthRequest, res) => {
  const lowStock = db
    .prepare('SELECT id, name, sku, stock_qty, reserved_qty, min_stock FROM products WHERE active = 1 AND (stock_qty - reserved_qty) <= min_stock LIMIT 8')
    .all();
  const pendingOrders = db
    .prepare("SELECT id, order_number, customer_name, total_cents, status FROM orders WHERE status IN ('aguardando_pagamento','pago','em_separacao') ORDER BY id DESC LIMIT 8")
    .all();
  const dueSoonCutoff = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const bills = db
    .prepare("SELECT id, description, amount_cents, due_date, status FROM financial_accounts WHERE type = 'pagar' AND status IN ('pendente','parcial','vencido') AND due_date <= ? ORDER BY due_date ASC LIMIT 8")
    .all(dueSoonCutoff);
  const unreadContacts = db.prepare("SELECT COUNT(*) as c FROM contact_messages WHERE status = 'novo'").get() as { c: number };
  res.json({lowStock, pendingOrders, bills: ['proprietario','admin','gerente','financeiro','caixa'].includes(req.user!.role)?bills:[], unreadContacts:['proprietario','admin','gerente','vendedor'].includes(req.user!.role)?unreadContacts.c:0});
});

// 2. PRODUTOS
adminRouter.get('/products', requireRole('proprietario','admin','gerente','estoquista','vendedor'), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const cat = req.query.category_id ? Number(req.query.category_id) : null;
  const activeFilter = req.query.active !== undefined ? Number(req.query.active) : null;

  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (q) {
    where.push('(lower(p.name) LIKE ? OR lower(p.sku) LIKE ? OR p.barcode LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (cat) {
    where.push('p.category_id = ?');
    params.push(cat);
  }
  if (activeFilter !== null && !Number.isNaN(activeFilter)) {
    where.push('p.active = ?');
    params.push(activeFilter);
  }

  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, b.name as brand_name
       FROM products p JOIN categories c ON c.id = p.category_id JOIN brands b ON b.id = p.brand_id
       WHERE ${where.join(' AND ')} ORDER BY p.id DESC`
    )
    .all(...params);
  res.json({ products: rows });
});

adminRouter.post('/products', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const sku = String(b.sku || '').trim().toUpperCase();
  const barcode = String(b.barcode || '').trim() || `789${Date.now().toString().slice(-10)}`;
  const costCents = Math.round(Number(b.cost_cents || 0));
  const priceCents = Math.round(Number(b.price_cents || 0));
  if (name.length < 3 || !sku || !b.category_id || !b.brand_id || !Number.isFinite(priceCents) || priceCents < 0 || !Number.isFinite(costCents)) {
    res.status(400).json({ error: 'Preencha nome, SKU, categoria, marca e valores válidos.' });
    return;
  }
  const safeImages = sanitizeImages(b.images);
  try {
    const r = db
      .prepare(
        `INSERT INTO products (
          name, sku, barcode, category_id, brand_id, description, specs_json, images_json,
          unit, conversion_factor, conversion_label, cost_cents, price_cents, promo_price_cents,
          promo_start, promo_end, weight_kg, stock_qty, min_stock, allow_fraction, allow_negative_stock,
          featured, is_new, active, sell_online, sell_pdv, ncm, cfop, cest, csosn, origin, volume_m3
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        sku,
        barcode,
        Number(b.category_id),
        Number(b.brand_id),
        String(b.description || ''),
        JSON.stringify(b.specs || {}),
        JSON.stringify(safeImages.length > 0 ? safeImages : ['svg-cat:geral']),
        String(b.unit || 'un'),
        Math.max(0.01, Number(b.conversion_factor || 1)),
        String(b.conversion_label || ''),
        Math.max(0, costCents),
        priceCents,
        b.promo_price_cents ? Math.round(Number(b.promo_price_cents)) : null,
        b.promo_start || null,
        b.promo_end || null,
        Math.max(0.01, Number(b.weight_kg || 1)),
        Math.max(0, Number(b.stock_qty || 0)),
        Math.max(0, Number(b.min_stock || 5)),
        b.allow_fraction ? 1 : 0,
        b.allow_negative_stock ? 1 : 0,
        b.featured ? 1 : 0,
        b.is_new ? 1 : 0,
        b.sell_online !== false ? 1 : 0,
        b.sell_pdv !== false ? 1 : 0,
        String(b.ncm || '68109900'),
        String(b.cfop || '5102'),
        String(b.cest || ''),
        String(b.csosn || '102'),
        Number(b.origin || 0),
        Math.max(0, Number(b.volume_m3 || 0))
      );
    const id = Number(r.lastInsertRowid);
    logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'PRODUTO_CRIADO', entity: 'produto', entityId: id, after: { name, sku }, ip: req.ip });
    res.status(201).json({ id, message: 'Produto cadastrado com sucesso.' });
  } catch (e) {
    res.status(400).json({ error: e instanceof Error && e.message.includes('UNIQUE') ? 'SKU já cadastrado.' : 'Erro ao salvar produto.' });
  }
});

adminRouter.put('/products/:id', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const old = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!old) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const b = req.body || {};
  const nextImages = b.images !== undefined ? sanitizeImages(b.images) : null;
  db.prepare(
    `UPDATE products SET
      name = ?, sku = ?, barcode = ?, category_id = ?, brand_id = ?, description = ?,
      unit = ?, conversion_factor = ?, conversion_label = ?, cost_cents = ?, price_cents = ?,
      promo_price_cents = ?, promo_start = ?, promo_end = ?, weight_kg = ?, min_stock = ?,
      allow_fraction = ?, allow_negative_stock = ?, featured = ?, is_new = ?, active = ?, sell_online = ?, sell_pdv = ?,
      images_json = ?, ncm = ?, cfop = ?, cest = ?, csosn = ?, origin = ?, volume_m3 = ?
     WHERE id = ?`
  ).run(
    String(b.name ?? old.name),
    String(b.sku ?? old.sku).toUpperCase(),
    String(b.barcode ?? old.barcode),
    Number(b.category_id ?? old.category_id),
    Number(b.brand_id ?? old.brand_id),
    String(b.description ?? old.description),
    String(b.unit ?? old.unit),
    Number(b.conversion_factor ?? old.conversion_factor),
    String(b.conversion_label ?? old.conversion_label),
    Math.round(Number(b.cost_cents ?? old.cost_cents)),
    Math.round(Number(b.price_cents ?? old.price_cents)),
    b.promo_price_cents !== undefined ? (b.promo_price_cents ? Math.round(Number(b.promo_price_cents)) : null) : old.promo_price_cents,
    b.promo_start !== undefined ? b.promo_start : old.promo_start,
    b.promo_end !== undefined ? b.promo_end : old.promo_end,
    Math.max(0.01, Number(b.weight_kg ?? old.weight_kg ?? 1)),
    Number(b.min_stock ?? old.min_stock),
    b.allow_fraction !== undefined ? (b.allow_fraction ? 1 : 0) : old.allow_fraction,
    b.allow_negative_stock !== undefined ? (b.allow_negative_stock ? 1 : 0) : old.allow_negative_stock,
    b.featured !== undefined ? (b.featured ? 1 : 0) : old.featured,
    b.is_new !== undefined ? (b.is_new ? 1 : 0) : old.is_new,
    b.active !== undefined ? (b.active ? 1 : 0) : old.active,
    b.sell_online !== undefined ? (b.sell_online ? 1 : 0) : old.sell_online,
    b.sell_pdv !== undefined ? (b.sell_pdv ? 1 : 0) : old.sell_pdv,
    nextImages !== null ? JSON.stringify(nextImages.length > 0 ? nextImages : ['svg-cat:geral']) : old.images_json,
    String(b.ncm ?? old.ncm ?? '68109900'),
    String(b.cfop ?? old.cfop ?? '5102'),
    String(b.cest ?? old.cest ?? ''),
    String(b.csosn ?? old.csosn ?? '102'),
    Number(b.origin ?? old.origin ?? 0),
    Number(b.volume_m3 ?? old.volume_m3 ?? 0),
    id
  );

  logAudit({
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'PRODUTO_EDITADO',
    entity: 'produto',
    entityId: id,
    before: { price_cents: old.price_cents, active: old.active },
    after: { price_cents: b.price_cents ?? old.price_cents, active: b.active ?? old.active },
    ip: req.ip,
  });
  res.json({ message: 'Produto atualizado com sucesso.' });
});

adminRouter.post('/products/:id/duplicate', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const orig = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!orig) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const newSku = `${orig.sku}-CP${Math.floor(Math.random() * 900 + 100)}`;
  const r = db
    .prepare(
      `INSERT INTO products (name, sku, barcode, category_id, brand_id, description, specs_json, images_json, unit, conversion_factor, conversion_label, cost_cents, price_cents, weight_kg, stock_qty, min_stock, allow_fraction, active, sell_online, sell_pdv, ncm, cfop, csosn)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?, ?, ?, ?, ?)`
    )
    .run(
      `${orig.name} (Cópia)`,
      newSku,
      `789${Date.now().toString().slice(-10)}`,
      orig.category_id,
      orig.brand_id,
      orig.description,
      orig.specs_json,
      orig.images_json,
      orig.unit,
      orig.conversion_factor,
      orig.conversion_label,
      orig.cost_cents,
      orig.price_cents,
      orig.weight_kg,
      orig.min_stock,
      orig.allow_fraction,
      orig.sell_online,
      orig.sell_pdv,
      orig.ncm || '68109900',
      orig.cfop || '5102',
      orig.csosn || '102'
    );
  res.status(201).json({ id: Number(r.lastInsertRowid), message: 'Produto duplicado com sucesso.' });
});

adminRouter.post('/products/import-csv', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req: AuthRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Nenhuma linha informada para importação.' });
    return;
  }
  const defaultCat = db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number };
  const defaultBrand = db.prepare('SELECT id FROM brands LIMIT 1').get() as { id: number };
  let imported = 0;
  const errors: Array<{ line: number; message: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const line = i + 1;
    const name = String(r.name || '').trim();
    const sku = String(r.sku || '').trim().toUpperCase();
    const priceCents = Math.round(Number(r.price || 0) * 100);
    const costCents = Math.round(Number(r.cost || 0) * 100);
    const stock = Number(r.stock || 0);
    if (name.length < 3 || !sku || !Number.isFinite(priceCents) || priceCents <= 0) {
      errors.push({ line, message: 'Nome, SKU ou preço inválido.' });
      continue;
    }
    const exists = db.prepare('SELECT id FROM products WHERE sku = ?').get(sku);
    if (exists) {
      errors.push({ line, message: `SKU ${sku} já existe no cadastro.` });
      continue;
    }
    db.prepare(
      `INSERT INTO products (name, sku, barcode, category_id, brand_id, unit, cost_cents, price_cents, stock_qty, images_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '["svg-cat:geral"]')`
    ).run(name, sku, `789${Date.now().toString().slice(-8)}${line}`, defaultCat.id, defaultBrand.id, String(r.unit || 'un'), Math.max(0, costCents), priceCents, Math.max(0, stock));
    imported += 1;
  }

  logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'IMPORTACAO_PRODUTOS', entity: 'produto', after: { imported, errors: errors.length }, ip: req.ip });
  res.json({ imported, errors, message: `${imported} produto(s) importado(s).` });
});

// 3. CATEGORIAS, SUBCATEGORIAS E MARCAS
adminRouter.get('/categories', requireRole('proprietario','admin','gerente','estoquista'), (_req, res) => {
  res.json({
    categories: db.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all(),
    brands: db.prepare('SELECT * FROM brands ORDER BY name ASC').all(),
  });
});

adminRouter.post('/categories', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req, res) => {
  const name = String(req.body?.name || '').trim();
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
  const icon = String(req.body?.icon || 'Package');
  const parentId = req.body?.parent_id ? Number(req.body.parent_id) : null;
  if (name.length < 2) {
    res.status(400).json({ error: 'Nome da categoria inválido.' });
    return;
  }
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM categories').get() as { m: number };
  try {
    const r = db
      .prepare('INSERT INTO categories (name, slug, icon, sort_order, active, parent_id) VALUES (?, ?, ?, ?, 1, ?)')
      .run(name, slug, icon, maxOrder.m + 1, parentId);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Categoria com este identificador já existe.' });
  }
});

adminRouter.put('/categories/reorder', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req, res) => {
  const orderedIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
  db.transaction(() => {
    orderedIds.forEach((id: number, idx: number) => {
      db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?').run(idx + 1, Number(id));
    });
  })();
  res.json({ ok: true });
});

adminRouter.post('/brands', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req, res) => {
  const name = String(req.body?.name || '').trim();
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
  if (name.length < 2) {
    res.status(400).json({ error: 'Nome da marca inválido.' });
    return;
  }
  try {
    const r = db.prepare('INSERT INTO brands (name, slug, active) VALUES (?, ?, 1)').run(name, slug);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Marca já cadastrada.' });
  }
});

// 4. ESTOQUE, INVENTÁRIO E ALERTAS DE REPOSIÇÃO
adminRouter.get('/inventory', requireRole('proprietario','admin','gerente','estoquista','vendedor'), (_req, res) => {
  const products = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.unit, p.stock_qty, p.reserved_qty, p.min_stock, p.cost_cents, p.price_cents, p.sales_count, c.name as category_name
       FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active = 1 ORDER BY (p.stock_qty - p.reserved_qty) ASC`
    )
    .all() as Array<{
    id: number;
    name: string;
    sku: string;
    unit: string;
    stock_qty: number;
    reserved_qty: number;
    min_stock: number;
    cost_cents: number;
    price_cents: number;
    sales_count: number;
    category_name: string;
  }>;

  const movements = db
    .prepare(
      `SELECT m.*, p.name as product_name, p.sku
       FROM stock_movements m JOIN products p ON p.id = m.product_id
       ORDER BY m.id DESC LIMIT 120`
    )
    .all();

  const stockAlerts = db
    .prepare(
      `SELECT sa.*, p.name as product_name, p.sku, p.stock_qty
       FROM stock_alerts sa JOIN products p ON p.id = sa.product_id
       ORDER BY sa.id DESC LIMIT 50`
    )
    .all();

  const scored = products
    .map((p) => ({ ...p, turnover_cents: p.sales_count * p.price_cents }))
    .sort((a, b) => b.turnover_cents - a.turnover_cents);
  const grandTotal = scored.reduce((a, b) => a + b.turnover_cents, 0) || 1;
  let cum = 0;
  const abc = scored.map((p) => {
    cum += p.turnover_cents;
    const pct = (cum / grandTotal) * 100;
    const cls = pct <= 80 ? 'A' : pct <= 95 ? 'B' : 'C';
    return { ...p, abc_class: cls };
  });

  res.json({ products, movements, abc, stockAlerts });
});

adminRouter.post('/inventory/move', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), async (req: AuthRequest, res) => {
  const productId = Number(req.body?.product_id);
  const type = ['entrada', 'saida', 'ajuste', 'inventario'].includes(req.body?.type) ? req.body.type : 'ajuste';
  const qty = Number(req.body?.qty);
  const reason = String(req.body?.reason || '').trim();

  if (!productId || !Number.isFinite(qty) || reason.length < 3) {
    res.status(400).json({ error: 'Selecione o produto, informe a quantidade e um motivo válido.' });
    return;
  }

  try {
    let prodName = '';
    let crossedPositive = false;
    db.transaction(() => {
      const prod = db.prepare('SELECT id, name, stock_qty, reserved_qty, allow_negative_stock FROM products WHERE id = ?').get(productId) as
        | { id: number; name: string; stock_qty: number; reserved_qty: number; allow_negative_stock: number }
        | undefined;
      if (!prod) throw new Error('Produto não encontrado.');
      prodName = prod.name;

      let delta = qty;
      let newBalance = prod.stock_qty + delta;
      if (type === 'saida') {
        delta = -Math.abs(qty);
        newBalance = prod.stock_qty + delta;
      } else if (type === 'entrada') {
        delta = Math.abs(qty);
        newBalance = prod.stock_qty + delta;
      } else if (type === 'inventario') {
        newBalance = qty;
        delta = newBalance - prod.stock_qty;
      }

      if (!prod.allow_negative_stock && newBalance < prod.reserved_qty) {
        throw new Error(`Operação bloqueada: saldo não pode ficar menor que a reserva online (${prod.reserved_qty}).`);
      }

      crossedPositive = prod.stock_qty <= prod.reserved_qty && newBalance > prod.reserved_qty;

      db.prepare('UPDATE products SET stock_qty = ? WHERE id = ?').run(newBalance, prod.id);
      db.prepare(
        `INSERT INTO stock_movements (product_id, type, qty, prev_balance, new_balance, reason, user_id, user_name, origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'painel')`
      ).run(prod.id, type, delta, prod.stock_qty, newBalance, reason, req.user!.id, req.user!.name);

      logAudit({
        userId: req.user!.id,
        userName: req.user!.name,
        action: `ESTOQUE_${type.toUpperCase()}`,
        entity: 'produto',
        entityId: prod.id,
        before: { stock_qty: prod.stock_qty },
        after: { stock_qty: newBalance, reason },
        ip: req.ip,
      });
    })();

    // Dispara alertas de reposição pendentes caso o produto volte a ter saldo disponível
    if (crossedPositive) {
      const pendingAlerts = db
        .prepare('SELECT id, email FROM stock_alerts WHERE product_id = ? AND notified_at IS NULL')
        .all(productId) as Array<{ id: number; email: string }>;
      const nowIso = new Date().toISOString();
      for (const al of pendingAlerts) {
        await dispatchNotification({
          channel: 'email',
          recipient: al.email,
          subject: `${prodName} voltou ao estoque! — Depósito Construir`,
          body: `Boa notícia! O produto "${prodName}" já está disponível novamente em nosso estoque para compra imediata.`,
        });
        db.prepare('UPDATE stock_alerts SET notified_at = ? WHERE id = ?').run(nowIso, al.id);
      }
    }

    res.json({ message: 'Movimentação de estoque registrada com sucesso.' });
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : 'Erro ao movimentar estoque.' });
  }
});

// 5. PEDIDOS ONLINE (LISTA ADMIN)
adminRouter.get('/orders', requireRole('proprietario','admin','gerente','estoquista','vendedor','caixa','entregador'), (req, res) => {
  releaseExpiredOrders();
  const status = req.query.status ? String(req.query.status) : '';
  const rows = status
    ? db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY id DESC').all(status)
    : db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  const orders = (rows as Array<Record<string, unknown>>).map((o) => ({
    ...o,
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id),
    address: JSON.parse(String(o.address_json || '{}')),
    history: JSON.parse(String(o.history_json || '[]')),
  }));
  res.json({ orders });
});

// 6. CLIENTES E FIADO
adminRouter.get('/customers', requireRole('proprietario','admin','gerente','financeiro','vendedor','caixa'), (_req, res) => {
  const customers = db.prepare('SELECT * FROM customers ORDER BY name ASC').all();
  res.json({ customers });
});

adminRouter.post('/customers', requireRole('proprietario','admin','gerente','financeiro','vendedor','caixa'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const doc = String(b.document || '').trim();
  const phone = String(b.phone || '').trim();
  if (name.length < 3 || doc.length < 11) {
    res.status(400).json({ error: 'Informe nome e CPF/CNPJ válido.' });
    return;
  }
  const r = db
    .prepare(
      'INSERT INTO customers (type, name, document, phone, email, addresses_json, credit_limit_cents, birth_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      b.type === 'PJ' ? 'PJ' : 'PF',
      name,
      doc,
      phone,
      String(b.email || ''),
      JSON.stringify(b.addresses || []),
      Math.round(Number(b.credit_limit_cents || 0)),
      b.birth_date || null,
      String(b.notes || '')
    );
  res.status(201).json({ id: Number(r.lastInsertRowid), message: 'Cliente cadastrado com sucesso.' });
});

adminRouter.put('/customers/:id', requireRole('proprietario','admin','gerente','financeiro','vendedor','caixa'), (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  db.prepare(
    'UPDATE customers SET type = ?, name = ?, document = ?, phone = ?, email = ?, credit_limit_cents = ?, birth_date = ?, notes = ?, active = ? WHERE id = ?'
  ).run(
    b.type === 'PJ' ? 'PJ' : 'PF',
    String(b.name),
    String(b.document),
    String(b.phone),
    String(b.email || ''),
    Math.round(Number(b.credit_limit_cents || 0)),
    b.birth_date || null,
    String(b.notes || ''),
    b.active !== false ? 1 : 0,
    id
  );
  res.json({ message: 'Cliente atualizado com sucesso.' });
});

adminRouter.post('/customers/:id/pay-debt', requireRole('proprietario', 'admin', 'gerente', 'financeiro', 'caixa'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const amountCents = Math.round(Number(req.body?.amount_cents || 0));
  const method = String(req.body?.payment_method || 'dinheiro');
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    res.status(400).json({ error: 'Valor de pagamento inválido.' });
    return;
  }

  db.transaction(() => {
    const cust = db.prepare('SELECT id, name, debt_balance_cents FROM customers WHERE id = ?').get(id) as
      | { id: number; name: string; debt_balance_cents: number }
      | undefined;
    if (!cust) throw new Error('Cliente não encontrado.');

    const pay = Math.min(amountCents, cust.debt_balance_cents);
    db.prepare('UPDATE customers SET debt_balance_cents = debt_balance_cents - ? WHERE id = ?').run(pay, id);

    let rem = pay;
    const openAccs = db
      .prepare("SELECT * FROM financial_accounts WHERE customer_id = ? AND type = 'receber' AND ref_type='pdv_sale' AND payment_method='fiado' AND status IN ('pendente','parcial','vencido') ORDER BY due_date ASC")
      .all(id) as Array<{ id: number; amount_cents: number; paid_cents: number }>;

    const nowIso = new Date().toISOString();
    for (const acc of openAccs) {
      if (rem <= 0) break;
      const owing = acc.amount_cents - acc.paid_cents;
      const apply = Math.min(rem, owing);
      const newPaid = acc.paid_cents + apply;
      const newStatus = newPaid >= acc.amount_cents ? 'pago' : 'parcial';
      db.prepare('UPDATE financial_accounts SET paid_cents = ?, status = ?, paid_at = ?, payment_method = ? WHERE id = ?').run(
        newPaid,
        newStatus,
        newStatus === 'pago' ? nowIso : null,
        method,
        acc.id
      );
      rem -= apply;
    }

    if (method === 'dinheiro') {
      const reg = db.prepare("SELECT id FROM cash_registers WHERE status = 'aberto' ORDER BY id DESC LIMIT 1").get() as { id: number } | undefined;
      if (reg) {
        db.prepare('UPDATE cash_registers SET expected_cents = expected_cents + ? WHERE id = ?').run(pay, reg.id);
        db.prepare('INSERT INTO cash_movements (register_id, type, amount_cents, reason, user_id) VALUES (?, ?, ?, ?, ?)').run(
          reg.id,
          'recebimento',
          pay,
          `Recebimento fiado: ${cust.name}`,
          req.user!.id
        );
      }
    }

    logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'RECEBIMENTO_FIADO', entity: 'cliente', entityId: id, after: { paid_cents: pay, method }, ip: req.ip });
  })();

  res.json({ message: 'Pagamento de débito registrado com sucesso.' });
});

// 7. FORNECEDORES E COMPRAS
adminRouter.get('/purchases', requireRole('proprietario', 'admin', 'gerente', 'estoquista', 'financeiro'), (_req, res) => {
  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY name ASC').all();
  const orders = db
    .prepare(
      `SELECT po.*, s.name as supplier_name
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
       ORDER BY po.id DESC`
    )
    .all();
  res.json({ suppliers, orders });
});

adminRouter.post('/suppliers', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.cnpj) {
    res.status(400).json({ error: 'Informe razão social e CNPJ do fornecedor.' });
    return;
  }
  const r = db
    .prepare('INSERT INTO suppliers (name, cnpj, phone, email, address, notes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(String(b.name), String(b.cnpj), String(b.phone || ''), String(b.email || ''), String(b.address || ''), String(b.notes || ''));
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.post('/purchases', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req: AuthRequest, res) => {
  const supplierId = Number(req.body?.supplier_id);
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const notes = String(req.body?.notes || '');
  if (!supplierId || items.length === 0) {
    res.status(400).json({ error: 'Selecione o fornecedor e ao menos um produto.' });
    return;
  }
  const totalCents = items.reduce((a: number, it: { qty: number; cost_cents: number }) => a + Math.round(it.qty * it.cost_cents), 0);
  const r = db
    .prepare("INSERT INTO purchase_orders (supplier_id, status, total_cents, items_json, notes, user_id) VALUES (?, 'enviado', ?, ?, ?, ?)")
    .run(supplierId, totalCents, JSON.stringify(items), notes, req.user!.id);
  res.status(201).json({ id: Number(r.lastInsertRowid), message: 'Pedido de compra criado com sucesso.' });
});

adminRouter.post('/purchases/:id/receive', requireRole('proprietario', 'admin', 'gerente', 'estoquista'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id) as
    | { id: number; supplier_id: number; status: string; total_cents: number; items_json: string }
    | undefined;
  if (!po || po.status === 'recebido') {
    res.status(400).json({ error: 'Pedido de compra inválido ou já recebido.' });
    return;
  }

  db.transaction(() => {
    const items = JSON.parse(po.items_json || '[]') as Array<{ product_id: number; qty: number; cost_cents: number }>;
    const nowIso = new Date().toISOString();
    for (const it of items) {
      const p = db.prepare('SELECT stock_qty, cost_cents FROM products WHERE id = ?').get(it.product_id) as
        | { stock_qty: number; cost_cents: number }
        | undefined;
      if (!p) continue;
      const newBal = p.stock_qty + it.qty;
      // Cálculo de custo médio ponderado
      const avgCost =
        newBal > 0 && p.stock_qty > 0
          ? Math.round((p.stock_qty * p.cost_cents + it.qty * it.cost_cents) / newBal)
          : it.cost_cents;
      db.prepare('UPDATE products SET stock_qty = ?, cost_cents = ? WHERE id = ?').run(newBal, avgCost, it.product_id);
      db.prepare(
        `INSERT INTO stock_movements (product_id, type, qty, prev_balance, new_balance, reason, user_id, user_name, origin, ref_id)
         VALUES (?, 'entrada', ?, ?, ?, ?, ?, ?, 'compra', ?)`
      ).run(it.product_id, it.qty, p.stock_qty, newBal, `Recebimento Compra #${po.id}`, req.user!.id, req.user!.name, String(po.id));
    }
    db.prepare("UPDATE purchase_orders SET status = 'recebido', received_at = ? WHERE id = ?").run(nowIso, po.id);
    const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    db.prepare(
      `INSERT INTO financial_accounts (type, description, category, amount_cents, paid_cents, due_date, status, supplier_id, ref_type, ref_id, payment_method, created_at)
       VALUES ('pagar', ?, 'Compra de Mercadorias', ?, 0, ?, 'pendente', ?, 'purchase_order', ?, 'boleto', ?)`
    ).run(`Pedido de Compra #${po.id}`, po.total_cents, due, po.supplier_id, po.id, nowIso);

    logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'RECEBIMENTO_COMPRA', entity: 'purchase_order', entityId: po.id, after: { total_cents: po.total_cents }, ip: req.ip });
  })();

  res.json({ message: 'Compra recebida, estoque/custo médio atualizado e conta a pagar gerada.' });
});

// 8. ENTREGAS, FROTA, MOTORISTAS E FRETE
adminRouter.get('/deliveries', requireRole('proprietario','admin','gerente','estoquista','vendedor','entregador'), (_req, res) => {
  const deliveries = db.prepare('SELECT * FROM deliveries ORDER BY id DESC').all();
  const freightRules = db.prepare('SELECT * FROM freight_rules ORDER BY cep_start ASC').all();
  const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY id DESC').all();
  const drivers = db.prepare('SELECT * FROM drivers ORDER BY id DESC').all();
  res.json({ deliveries, freightRules, vehicles, drivers });
});

adminRouter.patch('/deliveries/:id', requireRole('proprietario', 'admin', 'gerente', 'entregador', 'estoquista'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const nowIso = new Date().toISOString();
  const current = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(id) as
    | { order_id: number | null; occurrence_log: string | null }
    | undefined;
  if (!current) {
    res.status(404).json({ error: 'Entrega não encontrada.' });
    return;
  }

  let occurrences = [];
  try {
    occurrences = JSON.parse(current.occurrence_log || '[]');
  } catch {
    occurrences = [];
  }
  if (b.occurrence_note) {
    occurrences.push({ date: nowIso, user: req.user!.name, status: b.status || 'atualizacao', note: String(b.occurrence_note) });
  }

  db.prepare(
    `UPDATE deliveries SET
      driver_name = ?, vehicle = ?, route_name = ?, status = ?, receiver_name = ?, proof_note = ?,
      delivered_at = ?, scheduled_date = ?, scheduled_window = ?, vehicle_id = ?, driver_id = ?, occurrence_log = ?
     WHERE id = ?`
  ).run(
    String(b.driver_name || ''),
    String(b.vehicle || ''),
    String(b.route_name || ''),
    String(b.status || 'aguardando'),
    b.receiver_name ? String(b.receiver_name) : null,
    b.proof_note ? String(b.proof_note) : null,
    b.status === 'entregue' ? nowIso : null,
    b.scheduled_date ? String(b.scheduled_date) : null,
    String(b.scheduled_window || ''),
    b.vehicle_id ? Number(b.vehicle_id) : null,
    b.driver_id ? Number(b.driver_id) : null,
    JSON.stringify(occurrences),
    id
  );
  if (current.order_id && b.status === 'entregue') {
    db.prepare("UPDATE orders SET status = 'entregue' WHERE id = ?").run(current.order_id);
  }
  logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'ENTREGA_ATUALIZADA', entity: 'delivery', entityId: id, after: { status: b.status }, ip: req.ip });
  res.json({ message: 'Entrega atualizada.' });
});

adminRouter.post('/vehicles', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  const b = req.body || {};
  const plate = String(b.plate || '').trim().toUpperCase();
  const model = String(b.model || '').trim();
  if (plate.length < 6 || model.length < 2) {
    res.status(400).json({ error: 'Informe placa e modelo do veículo.' });
    return;
  }
  try {
    const r = db
      .prepare('INSERT INTO vehicles (plate, model, vehicle_type, capacity_kg, capacity_m3, active) VALUES (?, ?, ?, ?, ?, 1)')
      .run(plate, model, String(b.vehicle_type || 'Caminhão Toco'), Number(b.capacity_kg || 4000), Number(b.capacity_m3 || 8));
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Veículo com esta placa já está cadastrado.' });
  }
});

adminRouter.delete('/vehicles/:id', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  db.prepare('DELETE FROM vehicles WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/drivers', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const phone = String(b.phone || '').trim();
  if (name.length < 3 || phone.length < 8) {
    res.status(400).json({ error: 'Informe nome e telefone do motorista.' });
    return;
  }
  const r = db
    .prepare('INSERT INTO drivers (name, phone, license_category, active) VALUES (?, ?, ?, 1)')
    .run(name, phone, String(b.license_category || 'C'));
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.delete('/drivers/:id', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  db.prepare('DELETE FROM drivers WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/freight-rules', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  const b = req.body || {};
  const cepStart = String(b.cep_start || '').replace(/\D/g, '');
  const cepEnd = String(b.cep_end || '').replace(/\D/g, '');
  if (!b.name || cepStart.length !== 8 || cepEnd.length !== 8) {
    res.status(400).json({ error: 'Informe nome da região e CEPs inicial/final com 8 dígitos.' });
    return;
  }
  const r = db
    .prepare(
      'INSERT INTO freight_rules (name, cep_start, cep_end, neighborhood, fee_cents, estimated_days, active, fee_per_kg_cents, max_weight_kg, bulk_fee_cents) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)'
    )
    .run(
      String(b.name),
      cepStart,
      cepEnd,
      String(b.neighborhood || ''),
      Math.round(Number(b.fee_cents || 0)),
      Math.max(1, Number(b.estimated_days || 1)),
      Math.max(0, Math.round(Number(b.fee_per_kg_cents || 0))),
      Math.max(100, Number(b.max_weight_kg || 5000)),
      Math.max(0, Math.round(Number(b.bulk_fee_cents || 0)))
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.put('/freight-rules/:id', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  const b = req.body || {};
  db.prepare(
    'UPDATE freight_rules SET name = ?, cep_start = ?, cep_end = ?, neighborhood = ?, fee_cents = ?, estimated_days = ?, active = ?, fee_per_kg_cents = ?, max_weight_kg = ?, bulk_fee_cents = ? WHERE id = ?'
  ).run(
    String(b.name),
    String(b.cep_start).replace(/\D/g, ''),
    String(b.cep_end).replace(/\D/g, ''),
    String(b.neighborhood || ''),
    Math.round(Number(b.fee_cents || 0)),
    Math.max(1, Number(b.estimated_days || 1)),
    b.active !== false ? 1 : 0,
    Math.max(0, Math.round(Number(b.fee_per_kg_cents || 0))),
    Math.max(100, Number(b.max_weight_kg || 5000)),
    Math.max(0, Math.round(Number(b.bulk_fee_cents || 0))),
    Number(req.params.id)
  );
  res.json({ ok: true });
});

adminRouter.delete('/freight-rules/:id', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  db.prepare('DELETE FROM freight_rules WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// 9. FINANCEIRO (CONTAS A PAGAR/RECEBER E DRE)
adminRouter.get('/financial', requireRole('proprietario', 'admin', 'gerente', 'financeiro', 'caixa'), (_req, res) => {
  const accounts = db.prepare('SELECT * FROM financial_accounts ORDER BY due_date ASC, id DESC').all() as Array<{
    id: number;
    type: 'receber' | 'pagar';
    amount_cents: number;
    paid_cents: number;
    status: string;
    payment_method: string | null;
    due_date: string;
  }>;

  const grossRevenue = accounts
    .filter((a) => a.type === 'receber' && a.status !== 'cancelado')
    .reduce((acc, a) => acc + a.amount_cents, 0);
  const receivedTotal = accounts
    .filter((a) => a.type === 'receber' && a.status !== 'cancelado')
    .reduce((acc, a) => acc + a.paid_cents, 0);
  const payableTotal = accounts
    .filter((a) => a.type === 'pagar' && a.status !== 'cancelado')
    .reduce((acc, a) => acc + a.amount_cents, 0);
  const paidExpenses = accounts
    .filter((a) => a.type === 'pagar' && a.status !== 'cancelado')
    .reduce((acc, a) => acc + a.paid_cents, 0);

  const todayStr = new Date().toISOString().slice(0, 10);
  const overdueReceivables = accounts.filter(
    (a) => a.type === 'receber' && ['pendente', 'parcial', 'vencido'].includes(a.status) && a.due_date < todayStr
  );

  res.json({
    accounts,
    summary: {
      gross_revenue_cents: grossRevenue,
      received_cents: receivedTotal,
      pending_receivable_cents: grossRevenue - receivedTotal,
      payable_total_cents: payableTotal,
      paid_expenses_cents: paidExpenses,
      pending_payable_cents: payableTotal - paidExpenses,
      net_result_cents: receivedTotal - paidExpenses,
      overdue_count: overdueReceivables.length,
    },
  });
});

adminRouter.post('/financial', requireRole('proprietario', 'admin', 'gerente', 'financeiro'), (req, res) => {
  const b = req.body || {};
  const amountCents = Math.round(Number(b.amount_cents || 0));
  if (!b.description || !Number.isFinite(amountCents) || amountCents <= 0) {
    res.status(400).json({ error: 'Descrição e valor positivo são obrigatórios.' });
    return;
  }
  const r = db
    .prepare(
      'INSERT INTO financial_accounts (type, description, category, amount_cents, due_date, status, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      b.type === 'pagar' ? 'pagar' : 'receber',
      String(b.description),
      String(b.category || 'Despesas Operacionais'),
      amountCents,
      String(b.due_date || new Date().toISOString().slice(0, 10)),
      'pendente',
      String(b.payment_method || 'boleto')
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.post('/financial/:id/settle', requireRole('proprietario', 'admin', 'gerente', 'financeiro', 'caixa'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const amountCents = Math.round(Number(req.body?.amount_cents || 0));
  const acc = db.prepare('SELECT * FROM financial_accounts WHERE id = ?').get(id) as
    | { id: number; amount_cents: number; paid_cents: number; customer_id: number | null; type: string; ref_type: string; ref_id: number; status: string }
    | undefined;
  if (!acc || !Number.isFinite(amountCents) || amountCents <= 0) {
    res.status(400).json({ error: 'Lançamento inválido ou valor incorreto.' });
    return;
  }
  if (acc.status === 'cancelado') { res.status(409).json({error:'Lançamento cancelado não pode receber baixa.'}); return; }
  if (acc.ref_type === 'order') { res.status(409).json({error:'Pagamento de pedido online deve ser confirmado pelo fluxo do pedido e pelo gateway.'}); return; }
  const newPaid = Math.min(acc.amount_cents, acc.paid_cents + amountCents);
  const newStatus = newPaid >= acc.amount_cents ? 'pago' : 'parcial';
  const nowIso = new Date().toISOString();

  db.transaction(() => {
    db.prepare('UPDATE financial_accounts SET paid_cents = ?, status = ?, paid_at = ? WHERE id = ?').run(
      newPaid,
      newStatus,
      newStatus === 'pago' ? nowIso : null,
      id
    );
    if (acc.type === 'receber' && acc.customer_id && acc.ref_type === 'pdv_sale') {
      db.prepare('UPDATE customers SET debt_balance_cents = MAX(0, debt_balance_cents - ?) WHERE id = ?').run(
        newPaid - acc.paid_cents,
        acc.customer_id
      );
    }
    logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'BAIXA_FINANCEIRA', entity: 'financial', entityId: id, after: { paid_cents: newPaid, status: newStatus }, ip: req.ip });
  })();
  res.json({ message: 'Baixa registrada com sucesso.' });
});

// 10. MARKETING, BANNERS, ORÇAMENTOS E MENSAGENS DE CONTATO
adminRouter.get('/marketing', requireRole('proprietario', 'admin', 'gerente', 'vendedor'), (_req, res) => {
  const coupons = db.prepare('SELECT * FROM coupons ORDER BY id DESC').all();
  const banners = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC').all();
  const quotes = db.prepare('SELECT * FROM quote_requests ORDER BY id DESC').all();
  const messages = db.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 100').all();
  res.json({ coupons, banners, quotes, messages });
});

adminRouter.post('/banners', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  const b = req.body || {};
  const imageUrl = String(b.image_url || '').trim();
  if (imageUrl && !isSafeImageUrl(imageUrl)) {
    res.status(400).json({ error: 'URL de imagem inválida.' });
    return;
  }
  const r = db
    .prepare('INSERT INTO banners (title, subtitle, cta_text, cta_link, image_url, active, sort_order) VALUES (?, ?, ?, ?, ?, 1, ?)')
    .run(
      String(b.title || 'Oferta Especial'),
      String(b.subtitle || ''),
      String(b.cta_text || 'Ver Ofertas'),
      String(b.cta_link || '/catalogo'),
      imageUrl,
      Number(b.sort_order || 1)
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.patch('/banners/:id/toggle', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  db.prepare('UPDATE banners SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.delete('/banners/:id', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  db.prepare('DELETE FROM banners WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/coupons', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  const b = req.body || {};
  try {
    const r = db
      .prepare(
        'INSERT INTO coupons (code, type, value, min_order_cents, max_uses, valid_from, valid_until, category_ids_json, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
      )
      .run(
        String(b.code).trim().toUpperCase(),
        b.type === 'fixed' ? 'fixed' : 'percent',
        Number(b.value || 10),
        Math.round(Number(b.min_order_cents || 0)),
        Number(b.max_uses || 100),
        b.valid_from || new Date().toISOString(),
        b.valid_until || new Date(Date.now() + 60 * 86400000).toISOString(),
        JSON.stringify(b.category_ids || [])
      );
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    res.status(400).json({ error: 'Código de cupom já existente.' });
  }
});

adminRouter.patch('/coupons/:id/toggle', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  db.prepare('UPDATE coupons SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.patch('/quotes/:id', requireRole('proprietario', 'admin', 'gerente', 'vendedor'), (req, res) => {
  db.prepare("UPDATE quote_requests SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
    String(req.body?.status || 'em_atendimento'),
    Number(req.params.id)
  );
  res.json({ ok: true });
});

adminRouter.get('/quotes/:id/attachment', requireRole('proprietario', 'admin', 'gerente', 'vendedor'), (req, res) => {
  const row = db
    .prepare('SELECT attachment_name, attachment_path, attachment_mime FROM quote_requests WHERE id = ?')
    .get(Number(req.params.id)) as
    | { attachment_name: string | null; attachment_path: string | null; attachment_mime: string | null }
    | undefined;
  if (!row || !row.attachment_path) {
    res.status(404).json({ error: 'Nenhum arquivo anexado neste orçamento.' });
    return;
  }
  const safePath = path.resolve(QUOTES_UPLOAD_DIR, row.attachment_path);
  if (!safePath.startsWith(QUOTES_UPLOAD_DIR) || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Arquivo não encontrado no servidor.' });
    return;
  }
  if (row.attachment_mime) res.setHeader('Content-Type', row.attachment_mime);
  res.setHeader('Content-Disposition', `attachment; filename="${path.basename(row.attachment_name || row.attachment_path)}"`);
  fs.createReadStream(safePath).pipe(res);
});

adminRouter.patch('/messages/:id', requireRole('proprietario', 'admin', 'gerente', 'vendedor'), (req, res) => {
  const status = ['novo', 'em_atendimento', 'respondido', 'arquivado'].includes(req.body?.status)
    ? String(req.body.status)
    : 'respondido';
  const notes = String(req.body?.admin_notes || '');
  db.prepare('UPDATE contact_messages SET status = ?, admin_notes = ? WHERE id = ?').run(status, notes, Number(req.params.id));
  res.json({ ok: true });
});

// 11. CENTRAL FISCAL E NOTIFICAÇÕES / INTEGRAÇÕES
adminRouter.get('/integrations/status', requireRole('proprietario', 'admin', 'gerente', 'financeiro', 'caixa'), (_req, res) => {
  const fiscalDocs = db.prepare('SELECT * FROM fiscal_documents ORDER BY id DESC LIMIT 40').all();
  const notifications = db.prepare('SELECT * FROM notification_logs ORDER BY id DESC LIMIT 40').all();
  res.json({
    gateway: getGatewayStatus(),
    fiscal: getFiscalConfigStatus(),
    notificationsConfig: getNotificationConfigStatus(),
    fiscalDocs,
    notifications,
  });
});

adminRouter.post('/fiscal/emit', requireRole('proprietario', 'admin', 'gerente', 'financeiro', 'caixa'), async (req: AuthRequest, res) => {
  const refType = req.body?.ref_type === 'pdv_sale' ? 'pdv_sale' : 'order';
  const refId = Number(req.body?.ref_id || 0);
  const docType = ['NFC-e', 'NF-e', 'CUPOM_NAO_FISCAL'].includes(req.body?.doc_type) ? req.body.doc_type : 'NFC-e';
  if (!refId) {
    res.status(400).json({ error: 'Informe a referência do pedido ou venda PDV.' });
    return;
  }

  if (refType === 'order') {
    const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(refId) as
      | { id: number; customer_name: string; customer_document: string; total_cents: number }
      | undefined;
    if (!ord) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    const items = db
      .prepare(
        `SELECT oi.sku, oi.product_name as name, oi.unit, oi.qty, oi.unit_price_cents, oi.total_cents, p.ncm, p.cfop, p.csosn
         FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`
      )
      .all(ord.id) as Array<{
      sku: string;
      name: string;
      unit: string;
      qty: number;
      unit_price_cents: number;
      total_cents: number;
      ncm: string;
      cfop: string;
      csosn: string;
    }>;
    const doc = await emitFiscalDocument({
      refType: 'order',
      refId: ord.id,
      docType,
      customerName: ord.customer_name,
      customerDocument: ord.customer_document,
      totalCents: ord.total_cents,
      items: items.map((i) => ({
        sku: i.sku,
        name: i.name,
        ncm: i.ncm,
        cfop: i.cfop,
        csosn: i.csosn,
        unit: i.unit,
        qty: i.qty,
        unitPriceCents: i.unit_price_cents,
        totalCents: i.total_cents,
      })),
    });
    db.prepare('UPDATE orders SET fiscal_status = ? WHERE id = ?').run(doc.status, ord.id);
    logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'EMISSAO_FISCAL', entity: 'fiscal', entityId: doc.id, after: doc, ip: req.ip });
    res.status(201).json({ document: doc });
    return;
  }

  const sale = db.prepare('SELECT * FROM pdv_sales WHERE id = ?').get(refId) as
    | { id: number; customer_name: string; customer_doc_note: string; total_cents: number; items_json: string }
    | undefined;
  if (!sale) {
    res.status(404).json({ error: 'Venda PDV não encontrada.' });
    return;
  }
  const saleItems = JSON.parse(sale.items_json || '[]') as Array<{
    sku: string;
    name: string;
    ncm?: string;
    cfop?: string;
    csosn?: string;
    unit: string;
    qty: number;
    unit_price_cents: number;
    total_cents: number;
  }>;
  const doc = await emitFiscalDocument({
    refType: 'pdv_sale',
    refId: sale.id,
    docType,
    customerName: sale.customer_name || 'Consumidor Final',
    customerDocument: sale.customer_doc_note || '',
    totalCents: sale.total_cents,
    items: saleItems.map((i) => ({
      sku: i.sku,
      name: i.name,
      ncm: i.ncm || '68109900',
      cfop: i.cfop || '5102',
      csosn: i.csosn || '102',
      unit: i.unit,
      qty: i.qty,
      unitPriceCents: i.unit_price_cents,
      totalCents: i.total_cents,
    })),
  });
  db.prepare('UPDATE pdv_sales SET fiscal_status = ? WHERE id = ?').run(doc.status, sale.id);
  logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'EMISSAO_FISCAL_PDV', entity: 'fiscal', entityId: doc.id, after: doc, ip: req.ip });
  res.status(201).json({ document: doc });
});

// 12. RELATÓRIOS COMPLETOS
adminRouter.get('/reports', requireRole('proprietario','admin','gerente','financeiro'), (req, res) => {
  const start = String(req.query.start || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const end = String(req.query.end || new Date().toISOString().slice(0, 10));

  const onlineOrders = db
    .prepare("SELECT * FROM orders WHERE substr(created_at, 1, 10) BETWEEN ? AND ? ORDER BY created_at DESC")
    .all(start, end);
  const pdvSales = db
    .prepare("SELECT * FROM pdv_sales WHERE substr(created_at, 1, 10) BETWEEN ? AND ? ORDER BY created_at DESC")
    .all(start, end);
  const cashRegisters = db.prepare('SELECT * FROM cash_registers ORDER BY id DESC LIMIT 30').all();
  const productMargins = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.cost_cents, p.price_cents, COALESCE(p.promo_price_cents, p.price_cents) as effective_cents, p.stock_qty, p.sales_count, c.name as category_name
       FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active = 1 ORDER BY p.sales_count DESC`
    )
    .all();
  const debtors = db
    .prepare('SELECT id, name, document, phone, credit_limit_cents, debt_balance_cents FROM customers WHERE debt_balance_cents > 0 ORDER BY debt_balance_cents DESC')
    .all();

  res.json({ onlineOrders, pdvSales, cashRegisters, productMargins, debtors });
});

// 13. CONFIGURAÇÕES, USUÁRIOS E BACKUP/RESTAURAÇÃO
adminRouter.get('/settings', requireRole('proprietario', 'admin', 'gerente'), (_req, res) => {
  const rows = db.prepare('SELECT key, value_json FROM settings').all() as Array<{ key: string; value_json: string }>;
  const settings: Record<string, unknown> = {};
  for (const r of rows) settings[r.key] = JSON.parse(r.value_json);
  res.json({ settings });
});

adminRouter.put('/settings', requireRole('proprietario', 'admin'), (req: AuthRequest, res) => {
  const updates = req.body || {};
  db.transaction(() => {
    for (const [k, v] of Object.entries(updates)) {
      db.prepare('INSERT INTO settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json').run(
        k,
        JSON.stringify(v)
      );
    }
    logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'CONFIGURACOES_ATUALIZADAS', entity: 'settings', after: Object.keys(updates), ip: req.ip });
  })();
  res.json({ message: 'Configurações salvas com sucesso.' });
});

adminRouter.get('/users', requireRole('proprietario', 'admin'), (_req, res) => {
  const users = db.prepare('SELECT id, name, email, role, active, last_login, created_at FROM users ORDER BY id ASC').all();
  res.json({ users });
});

adminRouter.post('/users', requireRole('proprietario', 'admin'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const pass = String(b.password || '');
  const allowedRoles = ['proprietario', 'admin', 'gerente', 'financeiro', 'vendedor', 'caixa', 'estoquista', 'entregador', 'cliente'];
  const role = allowedRoles.includes(b.role) ? b.role : 'vendedor';
  if (name.length < 3 || !email || pass.length < 6) {
    res.status(400).json({ error: 'Preencha nome, e-mail e senha (mín. 6 caracteres).' });
    return;
  }
  try {
    const hash = bcrypt.hashSync(pass, 10);
    const r = db.prepare('INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)').run(name, email, hash, role);
    logAudit({ userId: req.user!.id, userName: req.user!.name, action: 'USUARIO_CRIADO', entity: 'usuario', entityId: Number(r.lastInsertRowid), after: { email, role }, ip: req.ip });
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'E-mail já cadastrado.' });
  }
});

adminRouter.patch('/users/:id/toggle', requireRole('proprietario', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.id) {
    res.status(400).json({ error: 'Você não pode desativar sua própria conta.' });
    return;
  }
  db.prepare('UPDATE users SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(id);
  res.json({ ok: true });
});

adminRouter.get('/backup', requireRole('proprietario', 'admin'), (_req, res) => {
  const backup = exportDatabaseJson();
  res.setHeader('Content-Disposition', `attachment; filename="backup-deposito-construir-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(backup);
});

adminRouter.post('/backup/restore', requireRole('proprietario', 'admin'), async (req: AuthRequest, res) => {
  try {
    const result = await restoreDatabaseJson(req.body);
    logAudit({
      userId: req.user!.id,
      userName: req.user!.name,
      action: 'RESTAURACAO_BACKUP',
      entity: 'sistema',
      after: result,
      ip: req.ip,
    });
    res.json({ message: 'Backup restaurado com sucesso! Snapshot de segurança salvo automaticamente.', ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao restaurar backup.' });
  }
});

// 14. AUDITORIA
adminRouter.get('/audit', requireRole('proprietario', 'admin', 'gerente'), (req, res) => {
  const entity = req.query.entity ? String(req.query.entity) : '';
  const rows = entity
    ? db.prepare('SELECT * FROM audit_logs WHERE entity = ? ORDER BY id DESC LIMIT 150').all(entity)
    : db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150').all();
  res.json({ logs: rows });
});

