import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.ts';
import { type AuthRequest, getEffectivePriceCents, logAudit, requireAuth, requireRole } from '../auth.ts';
import { emitFiscalDocument } from '../services/fiscalService.ts';

import { addQuantity, lineTotalCents, validateQuantity } from '../../shared/commerce.ts';
import { requestIdentity } from '../services/idempotency.ts';

export const pdvRouter = Router();

pdvRouter.use(requireAuth, requireRole('proprietario', 'admin', 'gerente', 'vendedor', 'caixa'));

function verifyManagerCredentials(email: string, password: string): { id: number; name: string } | null {
  const mgr = db
    .prepare("SELECT id, name, password_hash, active FROM users WHERE lower(email) = ? AND role IN ('proprietario','admin','gerente')")
    .get(email.trim().toLowerCase()) as
    | { id: number; name: string; password_hash: string; active: number }
    | undefined;
  if (!mgr || !mgr.active || !bcrypt.compareSync(password, mgr.password_hash)) return null;
  return { id: mgr.id, name: mgr.name };
}

pdvRouter.get('/register/current', (_req, res) => {
  const openReg = db.prepare("SELECT * FROM cash_registers WHERE status = 'aberto' ORDER BY id DESC LIMIT 1").get() as
    | Record<string, unknown>
    | undefined;
  const recentRegisters = db.prepare('SELECT * FROM cash_registers ORDER BY id DESC LIMIT 12').all();

  if (!openReg) {
    res.json({ register: null, movements: [], salesSummary: null, recentRegisters });
    return;
  }
  const movements = db.prepare('SELECT * FROM cash_movements WHERE register_id = ? ORDER BY created_at DESC').all(openReg.id);
  const sales = db
    .prepare("SELECT * FROM pdv_sales WHERE register_id = ? AND status = 'concluida' ORDER BY id DESC")
    .all(openReg.id) as Array<{ total_cents: number; payments_json: string; change_cents: number; operator_name: string }>;

  const byMethod: Record<string, number> = { dinheiro: 0, pix: 0, pix_maquininha: 0, debito: 0, credito: 0, fiado: 0, vale: 0 };
  const byOperator: Record<string, { count: number; total_cents: number }> = {};
  let totalSalesCents = 0;
  for (const s of sales) {
    totalSalesCents += s.total_cents;
    byOperator[s.operator_name] = byOperator[s.operator_name] || { count: 0, total_cents: 0 };
    byOperator[s.operator_name].count += 1;
    byOperator[s.operator_name].total_cents += s.total_cents;

    const pays = JSON.parse(s.payments_json || '[]') as Array<{ method: string; amount_cents: number }>;
    for (const p of pays) {
      byMethod[p.method] = (byMethod[p.method] || 0) + p.amount_cents;
    }
    if (s.change_cents > 0) {
      byMethod.dinheiro = Math.max(0, (byMethod.dinheiro || 0) - s.change_cents);
    }
  }

  res.json({
    register: openReg,
    movements,
    recentRegisters,
    salesSummary: {
      count: sales.length,
      total_cents: totalSalesCents,
      by_method: byMethod,
      by_operator: Object.entries(byOperator).map(([name, info]) => ({ name, ...info })),
    },
  });
});

pdvRouter.post('/register/open', requireRole('proprietario', 'admin', 'gerente', 'caixa'), (req: AuthRequest, res) => {
  const existing = db.prepare("SELECT id FROM cash_registers WHERE status = 'aberto'").get();
  if (existing) {
    res.status(400).json({ error: 'Já existe um caixa aberto no momento.' });
    return;
  }
  const initialCents = Math.max(0, Math.round(Number(req.body?.initial_cents || 0)));
  if (!Number.isFinite(initialCents)) {
    res.status(400).json({ error: 'Valor inicial inválido.' });
    return;
  }
  const notes = String(req.body?.notes || '').trim();
  const r = db
    .prepare(
      "INSERT INTO cash_registers (operator_id, operator_name, initial_cents, expected_cents, status, notes) VALUES (?, ?, ?, ?, 'aberto', ?)"
    )
    .run(req.user!.id, req.user!.name, initialCents, initialCents, notes);

  const register = db.prepare('SELECT * FROM cash_registers WHERE id = ?').get(Number(r.lastInsertRowid));
  logAudit({
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'ABERTURA_CAIXA',
    entity: 'caixa',
    entityId: Number(r.lastInsertRowid),
    after: { initial_cents: initialCents },
    ip: req.ip,
  });
  res.status(201).json({ register });
});

pdvRouter.post('/register/movement', requireRole('proprietario', 'admin', 'gerente', 'caixa'), (req: AuthRequest, res) => {
  const reg = db.prepare("SELECT * FROM cash_registers WHERE status = 'aberto' ORDER BY id DESC LIMIT 1").get() as
    | { id: number; expected_cents: number }
    | undefined;
  if (!reg) {
    res.status(400).json({ error: 'Abra o caixa antes de registrar sangria ou suprimento.' });
    return;
  }
  const type = req.body?.type === 'suprimento' ? 'suprimento' : 'sangria';
  const amountCents = Math.round(Number(req.body?.amount_cents || 0));
  const reason = String(req.body?.reason || '').trim();
  if (!Number.isFinite(amountCents) || amountCents <= 0 || reason.length < 3) {
    res.status(400).json({ error: 'Informe um valor positivo e o motivo da movimentação.' });
    return;
  }
  if (type === 'sangria' && amountCents > reg.expected_cents) {
    res.status(400).json({ error: 'Valor da sangria maior que o saldo em dinheiro disponível no caixa.' });
    return;
  }

  db.transaction(() => {
    db.prepare('INSERT INTO cash_movements (register_id, type, amount_cents, reason, user_id) VALUES (?, ?, ?, ?, ?)').run(
      reg.id,
      type,
      amountCents,
      reason,
      req.user!.id
    );
    const delta = type === 'suprimento' ? amountCents : -amountCents;
    db.prepare('UPDATE cash_registers SET expected_cents = expected_cents + ? WHERE id = ?').run(delta, reg.id);
    logAudit({
      userId: req.user!.id,
      userName: req.user!.name,
      action: type === 'sangria' ? 'SANGRIA_CAIXA' : 'SUPRIMENTO_CAIXA',
      entity: 'caixa',
      entityId: reg.id,
      after: { amount_cents: amountCents, reason },
      ip: req.ip,
    });
  })();

  const updated = db.prepare('SELECT * FROM cash_registers WHERE id = ?').get(reg.id);
  res.json({ register: updated, message: `${type === 'sangria' ? 'Sangria' : 'Suprimento'} registrado com sucesso.` });
});

pdvRouter.post('/register/close', requireRole('proprietario', 'admin', 'gerente', 'caixa'), (req: AuthRequest, res) => {
  const reg = db.prepare("SELECT * FROM cash_registers WHERE status = 'aberto' ORDER BY id DESC LIMIT 1").get() as
    | { id: number; expected_cents: number }
    | undefined;
  if (!reg) {
    res.status(400).json({ error: 'Nenhum caixa aberto para fechar.' });
    return;
  }
  const rawCounted = Number(req.body?.counted_cents ?? reg.expected_cents);
  const countedCents = Number.isFinite(rawCounted) ? Math.max(0, Math.round(rawCounted)) : reg.expected_cents;
  const notes = String(req.body?.notes || '').trim();
  const diff = countedCents - reg.expected_cents;
  const nowIso = new Date().toISOString();

  db.prepare(
    "UPDATE cash_registers SET status = 'fechado', closed_at = ?, counted_cents = ?, difference_cents = ?, notes = ? WHERE id = ?"
  ).run(nowIso, countedCents, diff, notes, reg.id);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'FECHAMENTO_CAIXA',
    entity: 'caixa',
    entityId: reg.id,
    after: { expected_cents: reg.expected_cents, counted_cents: countedCents, difference_cents: diff },
    ip: req.ip,
  });

  const closed = db.prepare('SELECT * FROM cash_registers WHERE id = ?').get(reg.id);
  res.json({ register: closed, message: 'Caixa fechado com sucesso.' });
});

pdvRouter.get('/catalog', (req: AuthRequest,res) => {
  const after=Math.max(0,Math.floor(Number(req.query.after)||0));
  const rows=db.prepare(`SELECT p.*,c.name category_name,b.name brand_name FROM products p JOIN categories c ON c.id=p.category_id JOIN brands b ON b.id=p.brand_id WHERE p.id>? AND p.active=1 AND p.sell_pdv=1 ORDER BY p.id LIMIT 101`).all(after) as Array<Record<string,unknown>>;
  const page=rows.slice(0,100);
  res.json({items:page.map(row=>({...mapPdvProduct(row),...(['proprietario','admin','gerente','financeiro'].includes(req.user!.role)?{cost_cents:row.cost_cents}:{})})),nextAfter:rows.length>100?Number(page[page.length-1].id):null});
});

pdvRouter.get('/products/search', (req, res) => {
  const raw = String(req.query.q || '').trim();
  if (!raw) {
    const top = db
      .prepare(
        `SELECT p.*, c.name as category_name, b.name as brand_name
         FROM products p JOIN categories c ON c.id = p.category_id JOIN brands b ON b.id = p.brand_id
         WHERE p.active = 1 AND p.sell_pdv = 1 ORDER BY p.sales_count DESC LIMIT 1000`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({ items: top.map(mapPdvProduct), parsedQty: null });
    return;
  }

  let parsedQty: number | null = null;
  let term = raw;
  const multMatch = raw.match(/^(\d+(?:[.,]\d+)?)\*(.+)$/);
  if (multMatch) {
    parsedQty = Number(multMatch[1].replace(',', '.'));
    term = multMatch[2].trim();
  }

  const like = `%${term.toLowerCase()}%`;
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, b.name as brand_name
       FROM products p JOIN categories c ON c.id = p.category_id JOIN brands b ON b.id = p.brand_id
       WHERE p.active = 1 AND p.sell_pdv = 1
         AND (p.barcode = ? OR lower(p.sku) = ? OR lower(p.name) LIKE ? OR lower(p.sku) LIKE ?)
       ORDER BY (p.barcode = ?) DESC, (lower(p.sku) = ?) DESC, p.sales_count DESC
       LIMIT 20`
    )
    .all(term, term.toLowerCase(), like, like, term, term.toLowerCase()) as Array<Record<string, unknown>>;

  res.json({ items: rows.map(mapPdvProduct), parsedQty });
});

function mapPdvProduct(p: Record<string, unknown>) {
  const prod = p as {
    id: number;
    name: string;
    sku: string;
    barcode: string;
    unit: string;
    price_cents: number;
    promo_price_cents: number | null;
    promo_start: string | null;
    promo_end: string | null;
    stock_qty: number;
    reserved_qty: number;
    allow_fraction: number;
    allow_negative_stock: number;
    category_name: string;
    brand_name: string;
    ncm?: string;
    cfop?: string;
    csosn?: string;
  };
  return {
    id: prod.id,
    name: prod.name,
    sku: prod.sku,
    barcode: prod.barcode,
    unit: prod.unit,
    price_cents: prod.price_cents,
    effective_price_cents: getEffectivePriceCents(prod),
    available_stock: Math.max(0, Number((prod.stock_qty - prod.reserved_qty).toFixed(2))),
    allow_fraction: Boolean(prod.allow_fraction),
    allow_negative_stock: Boolean(prod.allow_negative_stock),
    category_name: prod.category_name,
    brand_name: prod.brand_name,
    ncm: prod.ncm || '68109900',
    cfop: prod.cfop || '5102',
    csosn: prod.csosn || '102',
  };
}

pdvRouter.get('/sales', (req, res) => {
  const status = req.query.status ? String(req.query.status) : null;
  const rows = status
    ? db.prepare('SELECT * FROM pdv_sales WHERE status = ? ORDER BY id DESC LIMIT 50').all(status)
    : db.prepare('SELECT * FROM pdv_sales ORDER BY id DESC LIMIT 50').all();
  res.json({
    sales: (rows as Array<Record<string, unknown>>).map((s) => ({
      ...s,
      items: JSON.parse(String(s.items_json || '[]')),
      payments: JSON.parse(String(s.payments_json || '[]')),
    })),
  });
});

pdvRouter.get('/quotes-pending', (_req, res) => {
  const quotes = db
    .prepare("SELECT * FROM quote_requests WHERE status != 'convertido' ORDER BY id DESC LIMIT 25")
    .all();
  res.json({ quotes });
});

pdvRouter.post('/sales', async (req: AuthRequest, res) => {
  let identity: ReturnType<typeof requestIdentity>;
  try { identity = requestIdentity(req, 'pdv:sales:create'); }
  catch (error) { res.status(400).json({error:(error as Error).message}); return; }
  const { key: idempKey, hash: requestHash } = identity;
  if (idempKey) {
    const existing = db.prepare("SELECT response_json,status_code,request_hash FROM idempotency_keys WHERE key=? AND scope='pdv:sales:create'").get(idempKey) as {response_json:string;status_code:number;request_hash:string}|undefined;
    if (existing) {
      if (existing.request_hash !== requestHash) { res.status(409).json({error:'Esta chave já foi usada em outra venda.'}); return; }
      res.status(existing.status_code).json(JSON.parse(existing.response_json)); return;
    }
  }

  const status = ['concluida', 'espera', 'orcamento'].includes(req.body?.status)
    ? (req.body.status as 'concluida' | 'espera' | 'orcamento')
    : 'concluida';
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const customerId = req.body?.customer_id ? Number(req.body.customer_id) : null;
  const customerDocNote = String(req.body?.customer_doc_note || '').trim();
  const discountCents = Math.max(0, Math.round(Number(req.body?.discount_cents || 0)));
  const payments = Array.isArray(req.body?.payments) ? req.body.payments : [];
  const managerAuth = req.body?.manager_auth as { email?: string; password?: string } | undefined;
  const deliveryData = req.body?.delivery as { enabled?: boolean; address?: Record<string, string>; fee_cents?: number } | undefined;
  const resumeId = req.body?.resume_sale_id ? Number(req.body.resume_sale_id) : null;
  const quoteRequestId = req.body?.quote_request_id ? Number(req.body.quote_request_id) : null;
  const fiscalDocType = req.body?.fiscal_doc_type === 'NFC-e' ? 'NFC-e' : 'CUPOM_NAO_FISCAL';

  const allowedMethods = new Set(['dinheiro','pix','pix_maquininha','debito','credito','fiado','vale']);
  const methods = new Set<string>();
  for (const pay of payments) {
    if (!allowedMethods.has(pay?.method) || !Number.isSafeInteger(pay.amount_cents) || pay.amount_cents <= 0 || methods.has(pay.method)) {
      res.status(400).json({error:'Pagamento inválido. Informe centavos inteiros positivos e uma linha por forma de pagamento.'}); return;
    }
    methods.add(pay.method);
  }
  if (!Number.isSafeInteger(discountCents) || items.length > 200) { res.status(400).json({error:'Valor ou quantidade de itens inválida.'}); return; }
  if (items.length === 0) {
    res.status(400).json({ error: 'Adicione ao menos um item na venda.' });
    return;
  }

  let openReg: { id: number } | undefined;
  if (status === 'concluida') {
    if (req.user!.role === 'vendedor') {
      res.status(403).json({ error: 'Vendedores podem salvar orçamentos/vendas em espera. A finalização deve ser feita pelo Caixa ou Gerente.' });
      return;
    }
    openReg = db.prepare("SELECT id FROM cash_registers WHERE status = 'aberto' ORDER BY id DESC LIMIT 1").get() as
      | { id: number }
      | undefined;
    if (!openReg) {
      res.status(400).json({ error: 'Nenhum caixa aberto. Abra o caixa antes de finalizar vendas.' });
      return;
    }
  }

  try {
    const result = db.transaction(() => {
      if(status==='concluida' && req.body?.expected_register_id!==undefined && req.body.expected_register_id!==openReg?.id) throw new Error('O caixa mudou. Confira a sessão antes de enviar a venda.');
      let subtotalCents = 0;
      const resolvedItems: Array<{
        product_id: number;
        name: string;
        sku: string;
        unit: string;
        ncm: string;
        cfop: string;
        csosn: string;
        qty: number;
        unit_price_cents: number;
        discount_cents: number;
        total_cents: number;
      }> = [];

      const requestedByProduct = new Map<number,number>();
      for (const it of items) {
        const prod = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1 AND sell_pdv = 1').get(Number(it.product_id)) as
          | {
              id: number;
              name: string;
              sku: string;
              unit: string;
              ncm?: string;
              cfop?: string;
              csosn?: string;
              price_cents: number;
              promo_price_cents: number | null;
              promo_start: string | null;
              promo_end: string | null;
              stock_qty: number;
              reserved_qty: number;
              allow_fraction: number;
              allow_negative_stock: number;
            }
          | undefined;
        if (!prod) throw new Error('Produto não encontrado ou inativo.');

        const qty = Number(it.qty || 0);
        validateQuantity(prod, qty);
        const totalQty = addQuantity(requestedByProduct.get(prod.id) || 0, qty);
        requestedByProduct.set(prod.id, totalQty);

        if (status === 'concluida') {
          const available = Math.round((prod.stock_qty - prod.reserved_qty) * 100) / 100;
          if (!prod.allow_negative_stock && available < totalQty) {
            throw new Error(`Estoque insuficiente para "${prod.name}". Disponível: ${Math.max(0, available)} ${prod.unit}.`);
          }
        }

        const unitPrice = getEffectivePriceCents(prod);
        const itemDisc = Math.max(0, Math.round(Number(it.discount_cents || 0)));
        const gross = lineTotalCents(unitPrice, qty);
        if (!Number.isSafeInteger(itemDisc) || itemDisc > gross) throw new Error('Desconto de item inválido.');
        const lineTotal = gross - itemDisc;
        subtotalCents += lineTotal;
        resolvedItems.push({
          product_id: prod.id,
          name: prod.name,
          sku: prod.sku,
          unit: prod.unit,
          ncm: prod.ncm || '68109900',
          cfop: prod.cfop || '5102',
          csosn: prod.csosn || '102',
          qty,
          unit_price_cents: unitPrice,
          discount_cents: itemDisc,
          total_cents: lineTotal,
        });
      }

      // Verificar limite de desconto por perfil
      const totalItemDiscounts = resolvedItems.reduce((acc, i) => acc + i.discount_cents, 0);
      const grossBeforeSaleDiscount = subtotalCents + totalItemDiscounts;
      const totalDiscount = discountCents + totalItemDiscounts;
      const discountPct = grossBeforeSaleDiscount > 0 ? (totalDiscount / grossBeforeSaleDiscount) * 100 : 0;

      const limitsRow = db.prepare("SELECT value_json FROM settings WHERE key = 'discount_limits'").get() as
        | { value_json: string }
        | undefined;
      const limits: Record<string, number> = limitsRow
        ? JSON.parse(limitsRow.value_json)
        : { vendedor: 5, caixa: 5, gerente: 20, admin: 50, proprietario: 100 };
      const roleLimit = limits[req.user!.role] ?? (req.user!.role === 'proprietario' ? 100 : 5);

      let authorizedBy: string | null = null;
      if (discountPct > roleLimit + 0.01) {
        if (!managerAuth?.email || !managerAuth?.password) {
          throw new Error(`MANAGER_AUTH_REQUIRED:Desconto de ${discountPct.toFixed(1)}% excede o limite de ${roleLimit}% do seu perfil.`);
        }
        const mgr = verifyManagerCredentials(managerAuth.email, managerAuth.password);
        if (!mgr) {
          throw new Error('Credenciais de gerente inválidas para autorizar o desconto.');
        }
        authorizedBy = mgr.name;
      }

      const deliveryFee = deliveryData?.enabled ? Math.max(0, Math.round(Number(deliveryData.fee_cents || 0))) : 0;
      const totalCents = subtotalCents - discountCents + deliveryFee;
      if (!Number.isSafeInteger(totalCents) || totalCents < 0 || !Number.isSafeInteger(deliveryFee)) throw new Error('Total da venda inválido.');

      if(req.body?.expected_total_cents!==undefined && req.body.expected_total_cents!==totalCents) throw new Error('Os preços mudaram. Confira a venda local antes de enviar.');
      let customerName = 'Consumidor Final';
      let customerPhone = '';
      if (customerId) {
        const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as
          | { id: number; name: string; phone: string; credit_limit_cents: number; debt_balance_cents: number }
          | undefined;
        if (!cust) throw new Error('Cliente selecionado não encontrado.');
        customerName = cust.name;
        customerPhone = cust.phone;
      }

      let changeCents = 0;
      if (status === 'concluida') {
        const paidSum = payments.reduce((acc: number, p: { amount_cents?: number }) => acc + Math.round(Number(p.amount_cents || 0)), 0);
        if (!Number.isSafeInteger(paidSum)) throw new Error('Total de pagamentos inválido.');
        if (paidSum < totalCents) {
          throw new Error(`Valor pago (R$ ${(paidSum / 100).toFixed(2)}) é menor que o total da venda (R$ ${(totalCents / 100).toFixed(2)}).`);
        }
        const hasCash = payments.some((p: { method: string }) => p.method === 'dinheiro');
        if (paidSum > totalCents) {
          if (!hasCash) throw new Error('Pagamentos eletrônicos não podem exceder o valor total da venda.');
          changeCents = paidSum - totalCents;
          const cashPaid = payments.find((p: {method:string}) => p.method === 'dinheiro')?.amount_cents || 0;
          if (changeCents > cashPaid) throw new Error('O troco não pode exceder o dinheiro recebido.');
        }

        // Validar Fiado
        const fiadoAmount = payments
          .filter((p: { method: string }) => p.method === 'fiado')
          .reduce((acc: number, p: { amount_cents?: number }) => acc + Math.round(Number(p.amount_cents || 0)), 0);

        if (fiadoAmount > 0) {
          if (!customerId) throw new Error('Selecione um cliente cadastrado para vender no Fiado / Conta Corrente.');
          const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as {
            credit_limit_cents: number;
            debt_balance_cents: number;
          };
          if (cust.debt_balance_cents + fiadoAmount > cust.credit_limit_cents) {
            throw new Error(
              `Limite de crédito excedido. Disponível no fiado: R$ ${Math.max(0, (cust.credit_limit_cents - cust.debt_balance_cents) / 100).toFixed(2)}.`
            );
          }
          const overdueDaysRow = db.prepare("SELECT value_json FROM settings WHERE key = 'overdue_block_days'").get() as
            | { value_json: string }
            | undefined;
          const overdueDays = overdueDaysRow ? Number(JSON.parse(overdueDaysRow.value_json)) : 15;
          const cutoff = new Date(Date.now() - overdueDays * 86400000).toISOString().slice(0, 10);
          const overdue = db
            .prepare("SELECT id FROM financial_accounts WHERE customer_id = ? AND type = 'receber' AND status IN ('pendente','parcial','vencido') AND due_date < ?")
            .get(customerId, cutoff);
          if (overdue) {
            throw new Error(`Cliente possui títulos vencidos há mais de ${overdueDays} dias. Regularize antes de vender no fiado.`);
          }
          db.prepare('UPDATE customers SET debt_balance_cents = debt_balance_cents + ? WHERE id = ?').run(fiadoAmount, customerId);
        }
      }

      const maxNumRow = db.prepare('SELECT COALESCE(MAX(sale_number), 1000) as m FROM pdv_sales').get() as { m: number };
      const saleNumber = maxNumRow.m + 1;
      const nowIso = new Date().toISOString();
      const validUntil = status === 'orcamento' ? new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) : null;

      if (resumeId) {
        db.prepare("DELETE FROM pdv_sales WHERE id = ? AND status IN ('espera','orcamento')").run(resumeId);
      }
      if (quoteRequestId) {
        db.prepare("UPDATE quote_requests SET status = 'convertido', converted_ref = ?, updated_at = ? WHERE id = ?").run(
          `PDV-${saleNumber}`,
          nowIso,
          quoteRequestId
        );
      }

      const saleRes = db
        .prepare(
          `INSERT INTO pdv_sales (
            sale_number, register_id, operator_id, operator_name, customer_id, customer_name, customer_doc_note,
            status, subtotal_cents, discount_cents, total_cents, change_cents, payments_json, items_json,
            valid_until, authorized_by, fiscal_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          saleNumber,
          openReg?.id || null,
          req.user!.id,
          req.user!.name,
          customerId,
          customerName,
          customerDocNote,
          status,
          subtotalCents,
          discountCents,
          totalCents,
          changeCents,
          JSON.stringify(payments),
          JSON.stringify(resolvedItems),
          validUntil,
          authorizedBy,
          status === 'concluida' ? 'nao_fiscal' : 'orcamento',
          nowIso
        );
      const saleId = Number(saleRes.lastInsertRowid);

      if (status === 'concluida') {
        for (const it of resolvedItems) {
          const p = db.prepare('SELECT stock_qty FROM products WHERE id = ?').get(it.product_id) as { stock_qty: number };
          const newBal = Math.round((p.stock_qty - it.qty) * 100) / 100;
          db.prepare('UPDATE products SET stock_qty = ?, sales_count = sales_count + 1 WHERE id = ?').run(newBal, it.product_id);
          db.prepare(
            `INSERT INTO stock_movements (product_id, type, qty, prev_balance, new_balance, reason, user_id, user_name, origin, ref_id)
             VALUES (?, 'venda_pdv', ?, ?, ?, ?, ?, ?, 'pdv', ?)`
          ).run(it.product_id, -it.qty, p.stock_qty, newBal, `Venda PDV #${saleNumber}`, req.user!.id, req.user!.name, String(saleNumber));
        }

        const cashReceived = payments
          .filter((p: { method: string }) => p.method === 'dinheiro')
          .reduce((acc: number, p: { amount_cents?: number }) => acc + Math.round(Number(p.amount_cents || 0)), 0);
        const netCash = Math.max(0, cashReceived - changeCents);
        if (netCash > 0 && openReg) {
          db.prepare('UPDATE cash_registers SET expected_cents = expected_cents + ? WHERE id = ?').run(netCash, openReg.id);
          db.prepare('INSERT INTO cash_movements (register_id, type, amount_cents, reason, user_id) VALUES (?, ?, ?, ?, ?)').run(
            openReg.id,
            'venda',
            netCash,
            `Venda PDV #${saleNumber}`,
            req.user!.id
          );
        }

        for (const p of payments as Array<{ method: string; amount_cents: number }>) {
          const isFiado = p.method === 'fiado';
          const due = isFiado ? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) : nowIso.slice(0, 10);
          const amt = p.method === 'dinheiro' ? Math.max(0, p.amount_cents - changeCents) : p.amount_cents;
          if (amt <= 0) continue;
          db.prepare(
            `INSERT INTO financial_accounts (type, description, category, amount_cents, paid_cents, due_date, paid_at, status, customer_id, ref_type, ref_id, payment_method, created_at)
             VALUES ('receber', ?, 'Vendas PDV', ?, ?, ?, ?, ?, ?, 'pdv_sale', ?, ?, ?)`
          ).run(
            `Venda PDV #${saleNumber} (${p.method.toUpperCase()})`,
            amt,
            isFiado ? 0 : amt,
            due,
            isFiado ? null : nowIso,
            isFiado ? 'pendente' : 'pago',
            customerId,
            saleId,
            p.method,
            nowIso
          );
        }

        if (deliveryData?.enabled) {
          db.prepare(
            `INSERT INTO deliveries (pdv_sale_id, customer_name, phone, address_json, fee_cents, status, created_at)
             VALUES (?, ?, ?, ?, ?, 'aguardando', ?)`
          ).run(saleId, customerName, customerPhone || '(00) 00000-0000', JSON.stringify(deliveryData.address || {}), deliveryFee, nowIso);
        }
      }

      logAudit({
        userId: req.user!.id,
        userName: req.user!.name,
        action: status === 'concluida' ? 'VENDA_PDV' : status === 'orcamento' ? 'ORCAMENTO_PDV' : 'VENDA_ESPERA_PDV',
        entity: 'pdv_sale',
        entityId: saleNumber,
        after: { total_cents: totalCents, authorized_by: authorizedBy },
        ip: req.ip,
      });

      if (idempKey) db.prepare('INSERT INTO idempotency_keys (key,scope,response_json,status_code,request_hash) VALUES (?,?,?,409,?)').run(idempKey,'pdv:sales:create',JSON.stringify({error:'Venda registrada. Aguarde a emissão do comprovante e consulte o histórico antes de tentar novamente.'}),requestHash);
      return {
        saleId,
        saleNumber,
        customerName,
        customerDocNote,
        totalCents,
        resolvedItems,
      };
    })();

    let fiscalDoc: Record<string, unknown> | null = null;
    if (status === 'concluida') {
      const emitted = await emitFiscalDocument({
        refType: 'pdv_sale',
        refId: result.saleId,
        docType: fiscalDocType,
        customerName: result.customerName,
        customerDocument: result.customerDocNote,
        totalCents: result.totalCents,
        items: result.resolvedItems.map((i) => ({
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
      db.prepare('UPDATE pdv_sales SET fiscal_status = ? WHERE id = ?').run(emitted.status, result.saleId);
      fiscalDoc = emitted;
    }

    const created = db.prepare('SELECT * FROM pdv_sales WHERE id = ?').get(result.saleId) as Record<string, unknown>;
    const payload = {
      sale: {
        ...created,
        items: result.resolvedItems,
        payments,
        fiscal_document: fiscalDoc,
      },
    };

    if (idempKey) {
      db.prepare('UPDATE idempotency_keys SET response_json=?,status_code=201 WHERE key=?').run(JSON.stringify(payload),idempKey);
    }

    res.status(201).json(payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao registrar venda no PDV.';
    if (msg.startsWith('MANAGER_AUTH_REQUIRED:')) {
      res.status(403).json({ error: msg.replace('MANAGER_AUTH_REQUIRED:', ''), managerAuthRequired: true });
      return;
    }
    res.status(400).json({ error: msg });
  }
});

pdvRouter.post('/sales/:id/cancel', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const reason = String(req.body?.reason || '').trim();
  const managerAuth = req.body?.manager_auth as { email?: string; password?: string } | undefined;
  const isReturn = req.body?.is_return === true;

  if (reason.length < 3) {
    res.status(400).json({ error: 'Informe o motivo do cancelamento/devolução.' });
    return;
  }

  let mgrName = req.user!.name;
  if (!['proprietario', 'admin', 'gerente'].includes(req.user!.role)) {
    if (!managerAuth?.email || !managerAuth?.password) {
      res.status(403).json({ error: 'Autorização de gerente obrigatória para cancelar/devolver venda.', managerAuthRequired: true });
      return;
    }
    const mgr = verifyManagerCredentials(managerAuth.email, managerAuth.password);
    if (!mgr) {
      res.status(403).json({ error: 'Credenciais de gerente inválidas.' });
      return;
    }
    mgrName = mgr.name;
  }

  const sale = db.prepare('SELECT * FROM pdv_sales WHERE id = ?').get(id) as
    | {
        id: number;
        sale_number: number;
        status: string;
        customer_id: number | null;
        items_json: string;
        payments_json: string;
      }
    | undefined;
  if (!sale) {
    res.status(404).json({ error: 'Venda não encontrada.' });
    return;
  }
  if (['cancelada', 'devolvida'].includes(sale.status)) {
    res.status(400).json({ error: 'Esta venda já foi cancelada ou devolvida.' });
    return;
  }

  db.transaction(() => {
    const newStatus = isReturn ? 'devolvida' : 'cancelada';
    if (sale.status === 'concluida') {
      const items = JSON.parse(sale.items_json || '[]') as Array<{ product_id: number; qty: number }>;
      for (const it of items) {
        const p = db.prepare('SELECT stock_qty FROM products WHERE id = ?').get(it.product_id) as { stock_qty: number };
        db.prepare('UPDATE products SET stock_qty = ROUND(stock_qty + ?, 2) WHERE id = ?').run(it.qty, it.product_id);
        db.prepare(
          `INSERT INTO stock_movements (product_id, type, qty, prev_balance, new_balance, reason, user_id, user_name, origin, ref_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pdv', ?)`
        ).run(
          it.product_id,
          isReturn ? 'devolucao' : 'cancelamento',
          it.qty,
          p.stock_qty,
          p.stock_qty + it.qty,
          `${isReturn ? 'Devolução' : 'Cancelamento'} PDV #${sale.sale_number}: ${reason}`,
          req.user!.id,
          req.user!.name,
          String(sale.sale_number)
        );
      }

      if (sale.customer_id) {
        const pays = JSON.parse(sale.payments_json || '[]') as Array<{ method: string; amount_cents: number }>;
        const fiadoAmt = pays.filter((p) => p.method === 'fiado').reduce((a, b) => a + b.amount_cents, 0);
        if (fiadoAmt > 0) {
          db.prepare('UPDATE customers SET debt_balance_cents = MAX(0, debt_balance_cents - ?) WHERE id = ?').run(
            fiadoAmt,
            sale.customer_id
          );
        }
      }

      db.prepare("UPDATE financial_accounts SET status = 'cancelado' WHERE ref_type = 'pdv_sale' AND ref_id = ?").run(sale.id);
    }

    db.prepare('UPDATE pdv_sales SET status = ?, cancel_reason = ?, authorized_by = ? WHERE id = ?').run(
      newStatus,
      reason,
      mgrName,
      sale.id
    );

    logAudit({
      userId: req.user!.id,
      userName: req.user!.name,
      action: isReturn ? 'DEVOLUCAO_PDV' : 'CANCELAMENTO_PDV',
      entity: 'pdv_sale',
      entityId: sale.sale_number,
      after: { reason, authorized_by: mgrName },
      ip: req.ip,
    });
  })();

  res.json({ message: `Venda #${sale.sale_number} ${isReturn ? 'devolvida' : 'cancelada'} com sucesso.` });
});

pdvRouter.get('/customers/search', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const rows = q
    ? db
        .prepare('SELECT * FROM customers WHERE active = 1 AND (lower(name) LIKE ? OR document LIKE ? OR phone LIKE ?) LIMIT 15')
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM customers WHERE active = 1 ORDER BY name ASC LIMIT 20').all();
  res.json({ customers: rows });
});

pdvRouter.post('/customers/quick', (req: AuthRequest, res) => {
  const name = String(req.body?.name || '').trim();
  const document = String(req.body?.document || '').trim();
  const phone = String(req.body?.phone || '').trim();
  if (name.length < 3 || document.length < 11) {
    res.status(400).json({ error: 'Informe nome completo e CPF/CNPJ válido.' });
    return;
  }
  const type = document.replace(/\D/g, '').length > 11 ? 'PJ' : 'PF';
  const r = db
    .prepare('INSERT INTO customers (type, name, document, phone, email) VALUES (?, ?, ?, ?, ?)')
    .run(type, name, document, phone || '(00) 00000-0000', String(req.body?.email || ''));
  const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(r.lastInsertRowid));
  res.status(201).json({ customer: cust });
});

