import { lineTotalCents } from '../../shared/commerce.ts';
import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { db } from '../db.ts';
import { type AuthRequest, checkRateLimit, getEffectivePriceCents } from '../auth.ts';
import { dispatchNotification } from '../services/notificationService.ts';
import { getGatewayStatus, onlinePaymentAvailable } from '../services/paymentGateway.ts';

export const publicRouter = Router();

const QUOTES_UPLOAD_DIR = path.resolve(process.env.UPLOADS_DIR || path.join(process.cwd(), 'server', 'uploads'), 'quotes');

function detectMimeByMagicBytes(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 4) return null;
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return { mime: 'application/pdf', ext: 'pdf' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

function formatProduct(row: Record<string, unknown>) {
  const p = row as {
    id: number;
    name: string;
    sku: string;
    barcode: string;
    category_id: number;
    category_name?: string;
    category_slug?: string;
    brand_id: number;
    brand_name?: string;
    description: string;
    specs_json: string;
    images_json: string;
    unit: string;
    conversion_factor: number;
    conversion_label: string;
    cost_cents: number;
    price_cents: number;
    promo_price_cents: number | null;
    promo_start: string | null;
    promo_end: string | null;
    weight_kg: number;
    stock_qty: number;
    reserved_qty: number;
    min_stock: number;
    allow_fraction: number;
    allow_negative_stock: number;
    featured: number;
    is_new: number;
    active: number;
    sell_online: number;
    sell_pdv: number;
    sales_count: number;
    ncm?: string;
    cfop?: string;
    cest?: string;
    csosn?: string;
    origin?: number;
    volume_m3?: number;
  };

  const effectivePrice = getEffectivePriceCents(p);
  const availableStock = Math.max(0, Number((p.stock_qty - p.reserved_qty).toFixed(2)));
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    category_id: p.category_id,
    category_name: p.category_name || '',
    category_slug: p.category_slug || '',
    brand_id: p.brand_id,
    brand_name: p.brand_name || '',
    description: p.description,
    specs: JSON.parse(p.specs_json || '{}'),
    images: (JSON.parse(p.images_json || '[]') as string[]).filter(url=>typeof url==='string' && !url.startsWith('svg-cat:') && !(url.includes('/prod_') && /_\d{13}\.jpg$/.test(url))),
    unit: p.unit,
    conversion_factor: p.conversion_factor,
    conversion_label: p.conversion_label,
    price_cents: p.price_cents,
    promo_price_cents: effectivePrice < p.price_cents ? effectivePrice : null,
    effective_price_cents: effectivePrice,
    weight_kg: p.weight_kg,
    volume_m3: p.volume_m3 || 0,
    available_stock: availableStock,
    min_stock: p.min_stock,
    allow_fraction: Boolean(p.allow_fraction),
    allow_negative_stock: Boolean(p.allow_negative_stock),
    featured: Boolean(p.featured),
    is_new: Boolean(p.is_new),
    sales_count: p.sales_count,
    ncm: p.ncm || '68109900',
    cfop: p.cfop || '5102',
    csosn: p.csosn || '102',
  };
}

publicRouter.get('/bootstrap', (_req, res) => {
  const categories = db.prepare('SELECT * FROM categories WHERE active = 1 ORDER BY sort_order ASC').all();
  const brands = db.prepare('SELECT * FROM brands WHERE active = 1 ORDER BY name ASC').all();
  const banners = db.prepare('SELECT * FROM banners WHERE active = 1 ORDER BY sort_order ASC').all();
  const settingsRows = db.prepare('SELECT key, value_json FROM settings').all() as Array<{ key: string; value_json: string }>;
  const settings: Record<string, unknown> = {};
  for (const row of settingsRows) {
    if (row.key !== 'discount_limits' && row.key !== 'fiscal_secrets') {
      settings[row.key] = JSON.parse(row.value_json);
    }
  }
  settings.checkout_mode=getGatewayStatus().mode;
  settings.online_payment_available=onlinePaymentAvailable();
  res.json({ categories, brands, banners, settings });
});

publicRouter.get('/products', (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const brand = String(req.query.brand || '').trim();
  const promo = req.query.promo === '1';
  const featured = req.query.featured === '1';
  const isNew = req.query.new === '1';
  const availableOnly = req.query.available === '1';
  const parsedMin = req.query.minPrice ? Number(req.query.minPrice) * 100 : null;
  const parsedMax = req.query.maxPrice ? Number(req.query.maxPrice) * 100 : null;
  const minPrice = parsedMin !== null && Number.isFinite(parsedMin) ? parsedMin : null;
  const maxPrice = parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null;
  const sort = String(req.query.sort || 'relevance');
  const rawPage = Number(req.query.page || 1);
  const rawLimit = Number(req.query.limit || 24);
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 24;

  const where: string[] = ['p.active = 1', 'p.sell_online = 1'];
  const params: unknown[] = [];

  if (q) {
    where.push('(lower(p.name) LIKE ? OR lower(p.sku) LIKE ? OR p.barcode LIKE ? OR lower(b.name) LIKE ? OR lower(p.description) LIKE ?)');
    const like = `%${q.toLowerCase()}%`;
    params.push(like, like, like, like, like);
  }
  if (category) {
    where.push('(c.slug = ? OR c.id = ? OR c.parent_id = (SELECT id FROM categories WHERE slug = ? OR id = ? LIMIT 1))');
    params.push(category, Number(category) || 0, category, Number(category) || 0);
  }
  if (brand) {
    where.push('(b.slug = ? OR b.id = ?)');
    params.push(brand, Number(brand) || 0);
  }
  if (featured) {
    where.push('p.featured = 1');
  }
  if (isNew) {
    where.push('p.is_new = 1');
  }
  if (promo) {
    where.push('p.promo_price_cents IS NOT NULL AND p.promo_price_cents < p.price_cents');
  }
  if (availableOnly) {
    where.push('(p.stock_qty - p.reserved_qty) > 0');
  }
  if (minPrice !== null) {
    where.push('COALESCE(p.promo_price_cents, p.price_cents) >= ?');
    params.push(minPrice);
  }
  if (maxPrice !== null) {
    where.push('COALESCE(p.promo_price_cents, p.price_cents) <= ?');
    params.push(maxPrice);
  }

  let orderBy = 'p.featured DESC, p.sales_count DESC, p.id ASC';
  if (sort === 'price_asc') orderBy = 'COALESCE(p.promo_price_cents, p.price_cents) ASC';
  if (sort === 'price_desc') orderBy = 'COALESCE(p.promo_price_cents, p.price_cents) DESC';
  if (sort === 'bestsellers') orderBy = 'p.sales_count DESC';
  if (sort === 'az') orderBy = 'p.name ASC';

  const whereSql = where.join(' AND ');
  const countRow = db
    .prepare(
      `SELECT COUNT(*) as total
       FROM products p
       JOIN categories c ON c.id = p.category_id
       JOIN brands b ON b.id = p.brand_id
       WHERE ${whereSql}`
    )
    .get(...params) as { total: number };

  const offset = (page - 1) * limit;
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug, b.name as brand_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       JOIN brands b ON b.id = p.brand_id
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as Record<string, unknown>[];

  res.json({
    items: rows.map(formatProduct),
    total: countRow.total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
  });
});

publicRouter.get('/products/:id', (req, res) => {
  const idOrSku = String(req.params.id);
  const row = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug, b.name as brand_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       JOIN brands b ON b.id = p.brand_id
       WHERE (p.id = ? OR p.sku = ?) AND p.active = 1`
    )
    .get(Number(idOrSku) || 0, idOrSku) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }

  const product = formatProduct(row);
  const related = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug, b.name as brand_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       JOIN brands b ON b.id = p.brand_id
       WHERE p.category_id = ? AND p.id != ? AND p.active = 1 AND p.sell_online = 1
       ORDER BY p.sales_count DESC LIMIT 4`
    )
    .all(product.category_id, product.id) as Record<string, unknown>[];

  const reviews = db
    .prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC')
    .all(product.id);

  res.json({ product, related: related.map(formatProduct), reviews });
});

publicRouter.post('/products/:id/reviews', (req, res) => {
  const productId = Number(req.params.id);
  const authorName = String(req.body?.author_name || '').trim();
  const rating = Number(req.body?.rating || 5);
  const comment = String(req.body?.comment || '').trim();
  if (!productId || authorName.length < 2 || comment.length < 5 || !Number.isFinite(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Preencha seu nome, nota de 1 a 5 e um comentário.' });
    return;
  }
  const prodExists = db.prepare('SELECT id FROM products WHERE id = ? AND active = 1').get(productId);
  if (!prodExists) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  db.prepare('INSERT INTO reviews (product_id, author_name, rating, comment) VALUES (?, ?, ?, ?)').run(
    productId,
    authorName,
    Math.round(rating),
    comment
  );
  const reviews = db.prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC').all(productId);
  res.status(201).json({ reviews });
});

publicRouter.post('/products/:id/notify', async (req, res) => {
  const productId = Number(req.params.id);
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  if (!productId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Informe um e-mail válido para receber o alerta de reposição.' });
    return;
  }
  const prod = db.prepare('SELECT id, name FROM products WHERE id = ? AND active = 1').get(productId) as
    | { id: number; name: string }
    | undefined;
  if (!prod) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const dup = db
    .prepare('SELECT id FROM stock_alerts WHERE product_id = ? AND lower(email) = ? AND notified_at IS NULL')
    .get(productId, email);
  if (!dup) {
    db.prepare('INSERT INTO stock_alerts (product_id, email, phone) VALUES (?, ?, ?)').run(productId, email, phone);
  }
  res.status(201).json({ message: `Aviso cadastrado! Você será notificado assim que "${prod.name}" retornar ao estoque.` });
});

export function calculateShippingDetails(params: {
  cep: string;
  subtotalCents: number;
  items?: Array<{ product_id?: number; qty?: number }>;
}): {
  ruleName: string;
  feeCents: number;
  originalFeeCents: number;
  weightSurchargeCents: number;
  bulkSurchargeCents: number;
  totalWeightKg: number;
  freeShippingApplied: boolean;
  freeShippingMinCents: number;
  estimatedDays: number;
} {
  const rawCep = params.cep.replace(/\D/g, '');
  const freeSetting = db.prepare("SELECT value_json FROM settings WHERE key = 'free_shipping_min_cents'").get() as
    | { value_json: string }
    | undefined;
  const freeMin = freeSetting ? Number(JSON.parse(freeSetting.value_json)) : 49900;

  const rules = db.prepare('SELECT * FROM freight_rules WHERE active = 1').all() as Array<{
    id: number;
    name: string;
    cep_start: string;
    cep_end: string;
    neighborhood: string;
    fee_cents: number;
    estimated_days: number;
    fee_per_kg_cents: number;
    max_weight_kg: number;
    bulk_fee_cents: number;
  }>;

  const matched = rules.find((r) => rawCep >= r.cep_start && rawCep <= r.cep_end) || {
    name: 'Entrega Regional Padrão',
    neighborhood: 'Demais localidades',
    fee_cents: 5990,
    estimated_days: 3,
    fee_per_kg_cents: 0,
    max_weight_kg: 10000,
    bulk_fee_cents: 3500,
  };

  let totalWeightKg = 0;
  let hasBulk = false;
  if (Array.isArray(params.items) && params.items.length > 0) {
    for (const it of params.items) {
      const pid = Number(it.product_id || 0);
      const qty = Math.max(0, Number(it.qty || 0));
      if (!pid || !Number.isFinite(qty) || qty <= 0) continue;
      const p = db.prepare('SELECT weight_kg, unit FROM products WHERE id = ?').get(pid) as
        | { weight_kg: number; unit: string }
        | undefined;
      if (!p) continue;
      totalWeightKg += (p.weight_kg || 1) * qty;
      if (p.unit === 'm³' || p.unit === 't') {
        hasBulk = true;
      }
    }
  }
  totalWeightKg = Math.round(totalWeightKg * 100) / 100;

  // Adicional por peso excedente acima de 100kg (materiais pesados)
  const excessWeightKg = Math.max(0, totalWeightKg - 100);
  const weightSurchargeCents =
    matched.fee_per_kg_cents > 0 ? Math.round(excessWeightKg * matched.fee_per_kg_cents) : Math.round(excessWeightKg * 20);
  const bulkSurchargeCents = hasBulk ? matched.bulk_fee_cents || 3500 : 0;

  const originalFeeCents = matched.fee_cents + weightSurchargeCents + bulkSurchargeCents;
  const isFreeBase = params.subtotalCents >= freeMin;
  // Frete grátis isenta a taxa fixa da região; cargas a granel (m³/t) acima de 1 tonelada mantêm apenas a taxa de caminhão basculante se aplicável
  const feeCents = isFreeBase ? (hasBulk && totalWeightKg >= 1000 ? bulkSurchargeCents : 0) : originalFeeCents;

  return {
    ruleName: matched.name,
    feeCents,
    originalFeeCents,
    weightSurchargeCents,
    bulkSurchargeCents,
    totalWeightKg,
    freeShippingApplied: isFreeBase && feeCents === 0,
    freeShippingMinCents: freeMin,
    estimatedDays: matched.estimated_days,
  };
}

publicRouter.post('/shipping/calculate', async (req, res) => {
  const rawCep = String(req.body?.cep || '').replace(/\D/g, '');
  const subtotalCents = Math.max(0, Math.round(Number(req.body?.subtotal_cents || 0)));
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawCep.length !== 8) {
    res.status(400).json({ error: 'Informe um CEP válido com 8 dígitos.' });
    return;
  }

  const calc = calculateShippingDetails({ cep: rawCep, subtotalCents, items });

  let addressData: Record<string, string> | null = null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const viaRes = await fetch(`https://viacep.com.br/ws/${rawCep}/json/`, { signal: controller.signal });
    clearTimeout(timeout);
    if (viaRes.ok) {
      const json = (await viaRes.json()) as Record<string, string | boolean>;
      if (!json.erro) {
        addressData = {
          cep: String(json.cep || rawCep),
          street: String(json.logradouro || ''),
          neighborhood: String(json.bairro || ''),
          city: String(json.localidade || ''),
          state: String(json.uf || ''),
        };
      }
    }
  } catch {
    // Fallback silencioso caso offline
  }

  res.json({
    cep: rawCep,
    rule_name: calc.ruleName,
    fee_cents: calc.feeCents,
    original_fee_cents: calc.originalFeeCents,
    weight_surcharge_cents: calc.weightSurchargeCents,
    bulk_surcharge_cents: calc.bulkSurchargeCents,
    total_weight_kg: calc.totalWeightKg,
    free_shipping_applied: calc.freeShippingApplied,
    free_shipping_min_cents: calc.freeShippingMinCents,
    estimated_days: calc.estimatedDays,
    address: addressData,
  });
});

publicRouter.post('/coupons/validate', (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!code) {
    res.status(400).json({ error: 'Digite um código de cupom.' });
    return;
  }

  const coupon = db.prepare('SELECT * FROM coupons WHERE upper(code) = ? AND active = 1').get(code) as
    | {
        id: number;
        code: string;
        type: 'percent' | 'fixed';
        value: number;
        min_order_cents: number;
        max_uses: number;
        used_count: number;
        valid_from: string;
        valid_until: string;
        category_ids_json: string;
      }
    | undefined;

  if (!coupon) {
    res.status(404).json({ error: 'Cupom inválido ou não encontrado.' });
    return;
  }
  const now = Date.now();
  if (Date.parse(coupon.valid_from) > now || Date.parse(coupon.valid_until) < now) {
    res.status(400).json({ error: 'Este cupom está fora do prazo de validade.' });
    return;
  }
  if (coupon.used_count >= coupon.max_uses) {
    res.status(400).json({ error: 'Este cupom atingiu o limite máximo de utilizações.' });
    return;
  }

  const allowedCategories: number[] = JSON.parse(coupon.category_ids_json || '[]');
  let eligibleSubtotal = 0;
  let totalSubtotal = 0;

  for (const item of items) {
    const prod = db
      .prepare('SELECT id, category_id, price_cents, promo_price_cents, promo_start, promo_end FROM products WHERE id = ?')
      .get(Number(item.product_id)) as
      | {
          id: number;
          category_id: number;
          price_cents: number;
          promo_price_cents: number | null;
          promo_start: string | null;
          promo_end: string | null;
        }
      | undefined;
    if (!prod) continue;
    const qty = Math.max(0, Number(item.qty || 0));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    let lineCents: number;
    try { lineCents=lineTotalCents(getEffectivePriceCents(prod),qty); } catch {res.status(400).json({error:'Quantidade inválida no cupom.'});return;}
    totalSubtotal += lineCents;
    if (allowedCategories.length === 0 || allowedCategories.includes(prod.category_id)) {
      eligibleSubtotal += lineCents;
    }
  }

  if (totalSubtotal < coupon.min_order_cents) {
    res.status(400).json({
      error: `Pedido mínimo de R$ ${(coupon.min_order_cents / 100).toFixed(2).replace('.', ',')} para usar este cupom.`,
    });
    return;
  }
  if (eligibleSubtotal <= 0) {
    res.status(400).json({ error: 'Nenhum item do carrinho se aplica às categorias deste cupom.' });
    return;
  }

  const discountCents =
    coupon.type === 'percent'
      ? Math.round((eligibleSubtotal * coupon.value) / 100)
      : Math.min(eligibleSubtotal, Math.round(coupon.value));

  res.json({
    valid: true,
    code: coupon.code,
    type: coupon.type,
    value: coupon.value,
    discount_cents: discountCents,
    message: `Cupom ${coupon.code} aplicado com sucesso!`,
  });
});

publicRouter.post('/quotes', async (req, res) => {
  const ip = req.ip || '0.0.0.0';
  if (!checkRateLimit(`quotes:${ip}`, 15, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Muitos envios seguidos. Aguarde alguns minutos.' });
    return;
  }

  const customerName = String(req.body?.customer_name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const email = String(req.body?.email || '').trim();
  const message = String(req.body?.message || '').trim();
  const itemsText = String(req.body?.items_text || '').trim();
  let attachmentName = req.body?.attachment_name ? path.basename(String(req.body.attachment_name)).slice(0, 120) : null;
  let attachmentPath: string | null = null;
  let attachmentMime: string | null = null;
  let attachmentSize: number | null = null;

  if (customerName.length < 3 || phone.length < 8 || itemsText.length < 5) {
    res.status(400).json({ error: 'Preencha nome, telefone/WhatsApp e os materiais desejados.' });
    return;
  }

  if (typeof req.body?.attachment_base64 === 'string' && req.body.attachment_base64.trim()) {
    const rawB64 = req.body.attachment_base64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(rawB64, 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'O anexo não pode ultrapassar 5 MB.' });
      return;
    }
    const detected = detectMimeByMagicBytes(buffer);
    if (!detected) {
      res.status(400).json({ error: 'Formato de arquivo não permitido. Envie PDF, PNG, JPG ou WEBP.' });
      return;
    }
    if (!fs.existsSync(QUOTES_UPLOAD_DIR)) {
      fs.mkdirSync(QUOTES_UPLOAD_DIR, { recursive: true });
    }
    const storedName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${detected.ext}`;
    const fullPath = path.resolve(QUOTES_UPLOAD_DIR, storedName);
    if (!fullPath.startsWith(QUOTES_UPLOAD_DIR)) {
      res.status(400).json({ error: 'Caminho de arquivo inválido.' });
      return;
    }
    fs.writeFileSync(fullPath, buffer);
    attachmentPath = storedName;
    attachmentMime = detected.mime;
    attachmentSize = buffer.length;
    if (!attachmentName) attachmentName = `anexo.${detected.ext}`;
  }

  const r = db
    .prepare(
      `INSERT INTO quote_requests (customer_name, phone, email, message, items_text, attachment_name, attachment_path, attachment_mime, attachment_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(customerName, phone, email, message, itemsText, attachmentName, attachmentPath, attachmentMime, attachmentSize);

  const quoteId = Number(r.lastInsertRowid);
  if (email) {
    await dispatchNotification({
      channel: 'email',
      recipient: email,
      subject: `Orçamento #${quoteId} recebido — Depósito Construir`,
      body: `Olá ${customerName}, recebemos sua solicitação de orçamento (#${quoteId}). Nossa equipe comercial responderá pelo WhatsApp ${phone}.`,
    });
  }

  res.status(201).json({
    id: quoteId,
    has_attachment: Boolean(attachmentPath),
    message: 'Orçamento recebido! Nossa equipe responderá pelo WhatsApp em breve.',
  });
});

publicRouter.post('/contact', async (req, res) => {
  const ip = req.ip || '0.0.0.0';
  if (!checkRateLimit(`contact:${ip}`, 10, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Muitas mensagens em sequência. Aguarde alguns minutos.' });
    return;
  }

  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const subject = String(req.body?.subject || '').trim();
  const message = String(req.body?.message || '').trim();

  if (name.length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10) {
    res.status(400).json({ error: 'Preencha nome, e-mail válido e uma mensagem com ao menos 10 caracteres.' });
    return;
  }

  const r = db
    .prepare('INSERT INTO contact_messages (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)')
    .run(name, email, phone || '(00) 00000-0000', subject || 'Contato pelo site', message);

  await dispatchNotification({
    channel: 'email',
    recipient: email,
    subject: `Recebemos sua mensagem (#${Number(r.lastInsertRowid)}) — Depósito Construir`,
    body: `Olá ${name},\n\nRecebemos seu contato sobre "${subject || 'Atendimento'}" e responderemos em breve.\n\nEquipe Depósito Construir`,
  });

  res.status(201).json({
    id: Number(r.lastInsertRowid),
    message: 'Mensagem registrada com sucesso! Nossa equipe comercial retornará em breve.',
  });
});

publicRouter.post('/consent', (req: AuthRequest, res) => {
  const visitorId = String(req.body?.visitor_id || 'anon').slice(0, 80);
  const preferences = req.body?.preferences && typeof req.body.preferences === 'object' ? req.body.preferences : { essential: true };
  db.prepare('INSERT INTO consent_logs (visitor_id, user_id, preferences_json, ip) VALUES (?, ?, ?, ?)').run(
    visitorId,
    req.user?.id || null,
    JSON.stringify({ essential: true, ...preferences }),
    req.ip || '0.0.0.0'
  );
  res.status(201).json({ saved: true });
});

publicRouter.post('/newsletter', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Informe um e-mail válido.' });
    return;
  }
  db.prepare('INSERT OR IGNORE INTO newsletter (email) VALUES (?)').run(email);
  res.json({ message: 'E-mail cadastrado com sucesso para receber nossas ofertas!' });
});

