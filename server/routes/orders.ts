import { Router } from 'express';
import crypto from 'crypto';
import { db } from '../db.ts';
import { type AuthRequest, getEffectivePriceCents, logAudit, requireAuth, requireRole } from '../auth.ts';
import { calculateShippingDetails } from './public.ts';
import { createPaymentCharge, getGatewayStatus, onlinePaymentAvailable, type CreateChargeResult } from '../services/paymentGateway.ts';
import { dispatchNotification } from '../services/notificationService.ts';
import { emitFiscalDocument } from '../services/fiscalService.ts';

import { addQuantity, lineTotalCents, quantityHundredths, validateQuantity } from '../../shared/commerce.ts';
import { requestIdentity } from '../services/idempotency.ts';

export const ordersRouter = Router();

const STAFF_ROLES = ['proprietario', 'admin', 'gerente', 'financeiro', 'vendedor', 'caixa', 'estoquista', 'entregador'];

export function releaseExpiredOrders(): void {
  const nowIso = new Date().toISOString();
  const expired = db
    .prepare(
      "SELECT id, order_number, history_json FROM orders WHERE status = 'aguardando_pagamento' AND payment_status = 'pendente' AND expires_at IS NOT NULL AND expires_at < ? AND COALESCE(gateway_provider,'sandbox') = 'sandbox' AND payment_method != 'retirada'"
    )
    .all(nowIso) as Array<{ id: number; order_number: string; history_json: string }>;

  if (expired.length === 0) return;

  const tx = db.transaction(() => {
    for (const ord of expired) {
      const items = db.prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?').all(ord.id) as Array<{
        product_id: number;
        qty: number;
      }>;
      for (const it of items) {
        db.prepare('UPDATE products SET reserved_qty = MAX(0, ROUND(reserved_qty - ?, 2)) WHERE id = ?').run(it.qty, it.product_id);
      }
      const hist = JSON.parse(ord.history_json || '[]');
      hist.push({ status: 'cancelado', date: nowIso, note: 'Reserva expirada automaticamente por falta de pagamento.' });
      db.prepare("UPDATE orders SET status = 'cancelado', payment_status = 'expirado', history_json = ? WHERE id = ?").run(
        JSON.stringify(hist),
        ord.id
      );
      db.prepare("UPDATE financial_accounts SET status = 'cancelado' WHERE ref_type = 'order' AND ref_id = ?").run(ord.id);
    }
  });
  tx();
}

ordersRouter.post('/', async (req: AuthRequest, res) => {
  releaseExpiredOrders();

  let identity: ReturnType<typeof requestIdentity>;
  try { identity = requestIdentity(req, 'orders:create'); }
  catch (error) { res.status(400).json({ error: (error as Error).message }); return; }
  const { key: idempKey, hash: requestHash } = identity;
  if (idempKey) {
    const existing = db.prepare("SELECT response_json, status_code, request_hash FROM idempotency_keys WHERE key = ? AND scope = 'orders:create'").get(idempKey) as { response_json: string; status_code: number; request_hash: string } | undefined;
    if (existing) {
      if (existing.request_hash !== requestHash) { res.status(409).json({ error: 'Esta chave já foi usada em outro pedido. Revise o carrinho antes de iniciar uma nova compra.' }); return; }
      if (existing.status_code === 409) res.setHeader('Retry-After', '3');
      res.status(existing.status_code).json(JSON.parse(existing.response_json));
      return;
    }
  }

  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const totals = new Map<number,number>();
  for(const item of rawItems){const id=Number(item?.product_id),qty=Number(item?.qty);if(!Number.isSafeInteger(id)||id<=0||!Number.isFinite(qty)||qty<=0||qty>999999){res.status(400).json({error:'Item ou quantidade inválida.'});return;}try{quantityHundredths(qty);}catch{res.status(400).json({error:'Use até duas casas decimais nas quantidades.'});return;}totals.set(id,addQuantity(totals.get(id)||0,qty));}
  const items=Array.from(totals,([product_id,qty])=>({product_id,qty}));
  const customerName = String(req.body?.customer_name || '').trim();
  const customerDoc = String(req.body?.customer_document || '').trim();
  const customerPhone = String(req.body?.customer_phone || '').trim();
  const customerEmail = String(req.body?.customer_email || '').trim();
  const deliveryType = req.body?.delivery_type === 'retirada' ? 'retirada' : 'entrega';
  const paymentMethod = ['pix', 'cartao', 'boleto', 'retirada'].includes(req.body?.payment_method)
    ? (req.body.payment_method as 'pix' | 'cartao' | 'boleto' | 'retirada')
    : 'pix';
  const installments = Math.max(1, Math.min(12, Number(req.body?.installments || 1)));
  const couponCode = req.body?.coupon_code ? String(req.body.coupon_code).trim().toUpperCase() : null;
  const address = req.body?.address || {};
  const notes = String(req.body?.notes || '').trim();

  if (items.length > 200) { res.status(400).json({error:'Limite de 200 produtos por pedido.'}); return; }
  if (items.length === 0) {
    res.status(400).json({ error: 'Seu carrinho está vazio.' });
    return;
  }
  if (customerName.length < 3 || customerDoc.length < 11 || customerPhone.length < 8) {
    res.status(400).json({ error: 'Preencha corretamente nome, CPF/CNPJ e telefone.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || !Number.isInteger(installments)) { res.status(400).json({error:'E-mail ou parcelamento inválido.'}); return; }
  if (paymentMethod === 'retirada' && deliveryType !== 'retirada') { res.status(400).json({error:'Pagamento na retirada exige retirada na loja.'}); return; }
  if (paymentMethod !== 'retirada' && !onlinePaymentAvailable()) { res.status(503).json({error:'Pagamento online indisponível. Nenhuma cobrança foi emitida.'}); return; }
  if (getGatewayStatus().mode === 'production' && paymentMethod !== 'retirada' && !idempKey) { res.status(400).json({error:'Informe uma chave de idempotência para finalizar a compra.'}); return; }
  if (deliveryType === 'entrega' && (!address.cep || !address.street || !address.number)) {
    res.status(400).json({ error: 'Informe o endereço completo para entrega (CEP, rua e número).' });
    return;
  }

  let savedOrderId: number | null = null;
  try {
    const prepared = db.transaction(() => {
      let subtotalCents = 0;
      let totalWeightKg = 0;
      const resolvedItems: Array<{
        product_id: number;
        category_id: number;
        name: string;
        sku: string;
        unit: string;
        qty: number;
        unit_price_cents: number;
        total_cents: number;
        weight_kg: number;
      }> = [];

      for (const item of items) {
        const pid = Number(item.product_id);
        const qty = Number(item.qty || 0);
        if (!pid || !Number.isFinite(qty) || qty <= 0) {
          throw new Error('Quantidade inválida no carrinho.');
        }

        const prod = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1 AND sell_online = 1').get(pid) as
          | {
              id: number;
              category_id: number;
              name: string;
              sku: string;
              unit: string;
              weight_kg: number;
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

        if (!prod) {
          throw new Error('Um dos produtos selecionados não está mais disponível.');
        }
        validateQuantity(prod, qty);

        const available = Math.round((prod.stock_qty - prod.reserved_qty) * 100) / 100;
        if (!prod.allow_negative_stock && available < qty) {
          throw new Error(
            `Estoque insuficiente para "${prod.name}". Disponível no momento: ${Math.max(0, available)} ${prod.unit}.`
          );
        }

        const unitPrice = getEffectivePriceCents(prod);
        const lineTotal = lineTotalCents(unitPrice, qty);
        subtotalCents += lineTotal;
        totalWeightKg += (prod.weight_kg || 1) * qty;
        resolvedItems.push({
          product_id: prod.id,
          category_id: prod.category_id,
          name: prod.name,
          sku: prod.sku,
          unit: prod.unit,
          qty,
          unit_price_cents: unitPrice,
          total_cents: lineTotal,
          weight_kg: prod.weight_kg || 1,
        });
      }

      totalWeightKg = Math.round(totalWeightKg * 100) / 100;

      // Validação e cálculo do cupom no servidor
      let discountCents = 0;
      let appliedCoupon: string | null = null;
      if (couponCode) {
        const coupon = db.prepare('SELECT * FROM coupons WHERE upper(code) = ? AND active = 1').get(couponCode) as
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
        if (!coupon) throw new Error('Cupom inválido.');
        const nowMs = Date.now();
        if (Date.parse(coupon.valid_from) > nowMs || Date.parse(coupon.valid_until) < nowMs) {
          throw new Error('Cupom expirado.');
        }
        if (coupon.used_count >= coupon.max_uses) throw new Error('Cupom esgotado.');
        if (subtotalCents < coupon.min_order_cents) throw new Error('Valor mínimo não atingido para o cupom.');

        const cats: number[] = JSON.parse(coupon.category_ids_json || '[]');
        const eligible = resolvedItems
          .filter((it) => cats.length === 0 || cats.includes(it.category_id))
          .reduce((acc, it) => acc + it.total_cents, 0);

        if (eligible > 0) {
          discountCents =
            coupon.type === 'percent'
              ? Math.round((eligible * coupon.value) / 100)
              : Math.min(eligible, Math.round(coupon.value));
          appliedCoupon = coupon.code;
          // Consumo do cupom é confirmado somente na transação que grava o pedido.
        }
      }

      // Desconto PIX automático (5% configurado)
      if (paymentMethod === 'pix') {
        const pixSetting = db.prepare("SELECT value_json FROM settings WHERE key = 'pix_discount_percent'").get() as
          | { value_json: string }
          | undefined;
        const pixPct = pixSetting ? Number(JSON.parse(pixSetting.value_json)) : 5;
        if (pixPct > 0) {
          discountCents += Math.round(((subtotalCents - discountCents) * pixPct) / 100);
        }
      }

      // Frete calculado no servidor considerando peso total e volume m³
      let shippingCents = 0;
      if (deliveryType === 'entrega') {
        const shippingCalc = calculateShippingDetails({
          cep: String(address.cep || ''),
          subtotalCents,
          items: resolvedItems,
        });
        shippingCents = shippingCalc.feeCents;
      }

      const totalCents = Math.max(0, subtotalCents - discountCents + shippingCents);

      if (req.body?.expected_total_cents !== undefined && req.body.expected_total_cents !== totalCents) throw new Error('O preço, desconto ou frete mudou. Atualize o carrinho e revise o total antes de pagar.');
      if (!Number.isSafeInteger(totalCents) || totalCents < 0) throw new Error('Total do pedido inválido.');

      // Vincular ou localizar cliente
      let customerId: number | null = null;
      if (req.user) {
        const c = db.prepare('SELECT id FROM customers WHERE user_id = ?').get(req.user.id) as { id: number } | undefined;
        if (c) customerId = c.id;
      }
      if (!customerId) {
        const byDoc = db.prepare('SELECT id FROM customers WHERE document = ?').get(customerDoc) as
          | { id: number }
          | undefined;
        if (byDoc) {
          customerId = byDoc.id;
        } else {
          const cRes = db
            .prepare(
              'INSERT INTO customers (user_id, type, name, document, phone, email, addresses_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
            )
            .run(
              req.user?.id || null,
              customerDoc.replace(/\D/g, '').length > 11 ? 'PJ' : 'PF',
              customerName,
              customerDoc,
              customerPhone,
              customerEmail,
              deliveryType === 'entrega' ? JSON.stringify([address]) : '[]'
            );
          customerId = Number(cRes.lastInsertRowid);
        }
      }

      const orderNumber = 'DC-' + crypto.randomBytes(8).toString('hex').toUpperCase();
      const lookupToken = crypto.randomBytes(16).toString('hex');

      return {
        resolvedItems,
        subtotalCents,
        discountCents,
        appliedCoupon,
        shippingCents,
        totalCents,
        totalWeightKg,
        customerId,
        orderNumber,
        lookupToken,
      };
    })();

    const gwStatus = getGatewayStatus();
    // Persist the order and its stock reservation before contacting any external service.
    const charge: CreateChargeResult = {
      provider: gwStatus.mode === 'production' && paymentMethod !== 'retirada' ? 'mercadopago' : 'sandbox',
      txId: '', paymentCode: '', expiresAt: null, isSandbox: gwStatus.mode === 'sandbox',
      message: 'Pedido reservado. Preparando pagamento.',
    };
    // Em produção jamais auto-aprova cartão sem retorno de webhook/gateway
    const autoApproveCard = gwStatus.mode === 'sandbox' && paymentMethod === 'cartao' && req.body?.sandbox_auto_approve !== false;
    const status = 'aguardando_pagamento';
    const paymentStatus: string = 'pendente';
    const nowIso = new Date().toISOString();
    const expiryMinutesSetting = db.prepare("SELECT value_json FROM settings WHERE key = 'order_expiry_minutes'").get() as
      | { value_json: string }
      | undefined;
    const expMins = expiryMinutesSetting ? Number(JSON.parse(expiryMinutesSetting.value_json)) : 60;
    const expiresAt =
      paymentStatus === 'pendente' && paymentMethod !== 'retirada' ? charge.expiresAt || (charge.isSandbox ? new Date(Date.now() + expMins * 60000).toISOString() : null) : null;

    const history = [
      {
        status,
        date: nowIso,
        note: autoApproveCard
          ? 'Pagamento aprovado no cartão (Ambiente Sandbox)'
          : charge.message,
      },
    ];

    const reservedResult = db.transaction(() => {
      // Revalidar estoque dentro da transação final para evitar condição de corrida após chamada externa do gateway
      for (const it of prepared.resolvedItems) {
        const prod = db
          .prepare('SELECT name, unit, stock_qty, reserved_qty, allow_negative_stock FROM products WHERE id = ?')
          .get(it.product_id) as { name: string; unit: string; stock_qty: number; reserved_qty: number; allow_negative_stock: number };
        const available = Math.round((prod.stock_qty - prod.reserved_qty) * 100) / 100;
        if (!prod.allow_negative_stock && available < it.qty) {
          throw new Error(`Estoque insuficiente para "${prod.name}". Disponível no momento: ${Math.max(0, available)} ${prod.unit}.`);
        }
      }

      if(prepared.appliedCoupon){const used=db.prepare('UPDATE coupons SET used_count=used_count+1 WHERE upper(code)=upper(?) AND used_count<max_uses AND active=1').run(prepared.appliedCoupon);if(used.changes!==1)throw new Error('Cupom esgotado. Revise o pedido.');}
      const ordRes = db
        .prepare(
          `INSERT INTO orders (
            order_number, customer_id, user_id, customer_name, customer_document, customer_phone, customer_email,
            status, payment_method, payment_status, delivery_type, address_json,
            subtotal_cents, discount_cents, coupon_code, shipping_cents, total_cents, installments,
            payment_code, expires_at, stock_deducted, history_json, notes,
            lookup_token, gateway_provider, gateway_tx_id, shipping_weight_kg, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          prepared.orderNumber,
          prepared.customerId,
          req.user?.id || null,
          customerName,
          customerDoc,
          customerPhone,
          customerEmail,
          status,
          paymentMethod,
          paymentStatus,
          deliveryType,
          JSON.stringify(address),
          prepared.subtotalCents,
          prepared.discountCents,
          prepared.appliedCoupon,
          prepared.shippingCents,
          prepared.totalCents,
          installments,
          charge.paymentCode,
          expiresAt,
          JSON.stringify(history),
          notes,
          prepared.lookupToken,
          charge.provider,
          charge.txId,
          prepared.totalWeightKg,
          nowIso
        );
      const orderId = Number(ordRes.lastInsertRowid);

      const insItem = db.prepare(
        'INSERT INTO order_items (order_id, product_id, product_name, sku, unit, qty, unit_price_cents, total_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const it of prepared.resolvedItems) {
        insItem.run(orderId, it.product_id, it.name, it.sku, it.unit, it.qty, it.unit_price_cents, it.total_cents);
        db.prepare('UPDATE products SET reserved_qty = ROUND(reserved_qty + ?, 2), sales_count = sales_count + 1 WHERE id = ?').run(
          it.qty,
          it.product_id
        );
      }

      db.prepare(
        `INSERT INTO financial_accounts (type, description, category, amount_cents, paid_cents, due_date, paid_at, status, customer_id, ref_type, ref_id, payment_method, created_at)
         VALUES ('receber', ?, 'E-commerce', ?, ?, ?, ?, ?, ?, 'order', ?, ?, ?)`
      ).run(
        `Pedido Online ${prepared.orderNumber}`,
        prepared.totalCents,
        paymentStatus === 'aprovado' ? prepared.totalCents : 0,
        nowIso.slice(0, 10),
        paymentStatus === 'aprovado' ? nowIso : null,
        paymentStatus === 'aprovado' ? 'pago' : 'pendente',
        prepared.customerId,
        orderId,
        paymentMethod,
        nowIso
      );

      if (deliveryType === 'entrega') {
        db.prepare(
          `INSERT INTO deliveries (order_id, customer_name, phone, address_json, fee_cents, status, created_at)
           VALUES (?, ?, ?, ?, ?, 'aguardando', ?)`
        ).run(orderId, customerName, customerPhone, JSON.stringify(address), prepared.shippingCents, nowIso);
      }

      logAudit({
        userId: req.user?.id || null,
        userName: customerName,
        action: 'PEDIDO_ONLINE_CRIADO',
        entity: 'pedido',
        entityId: prepared.orderNumber,
        after: { total_cents: prepared.totalCents, payment_method: paymentMethod, delivery_type: deliveryType, provider: charge.provider },
        ip: req.ip,
      });

      const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      const createdItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      const payload = { order: createdOrder, items: createdItems, gateway: { mode: gwStatus.mode, provider: charge.provider, isSandbox: charge.isSandbox } };

      if (idempKey) {
        db.prepare('INSERT INTO idempotency_keys (key, scope, response_json, status_code, request_hash) VALUES (?, ?, ?, 409, ?)').run(idempKey, 'orders:create', JSON.stringify({error: 'Pedido ' + prepared.orderNumber + ' em processamento. Aguarde e tente novamente com a mesma chave.'}), requestHash);
      }
      return payload;
    })();

    savedOrderId = (reservedResult.order as {id: number}).id;
    const issued = await createPaymentCharge({
      orderNumber: prepared.orderNumber, amountCents: prepared.totalCents, method: paymentMethod,
      customerName, customerEmail, customerDocument: customerDoc, installments,
    });
    const finalResult = db.transaction(() => {
      const current = db.prepare('SELECT * FROM orders WHERE id = ?').get(savedOrderId) as {payment_status: string; history_json: string};
      const approved = current.payment_status === 'aprovado' || autoApproveCard;
      const hist = JSON.parse(current.history_json || '[]');
      hist.push({status: approved ? 'pago' : status, date: new Date().toISOString(), note: issued.message});
      db.prepare('UPDATE orders SET gateway_provider=?,gateway_tx_id=?,payment_code=?,expires_at=?,history_json=? WHERE id=?').run(issued.provider, issued.txId, issued.paymentCode, issued.expiresAt, JSON.stringify(hist), savedOrderId);
      if (autoApproveCard && current.payment_status !== 'aprovado') {
        db.prepare("UPDATE orders SET status='pago',payment_status='aprovado' WHERE id=?").run(savedOrderId);
        db.prepare("UPDATE financial_accounts SET paid_cents=amount_cents,paid_at=?,status='pago' WHERE ref_type='order' AND ref_id=?").run(new Date().toISOString(), savedOrderId);
      }
      const payload = {order: db.prepare('SELECT * FROM orders WHERE id=?').get(savedOrderId), items: reservedResult.items, gateway: {mode: gwStatus.mode, provider: issued.provider, isSandbox: issued.isSandbox}};
      if (idempKey) db.prepare('UPDATE idempotency_keys SET response_json=?,status_code=201 WHERE key=?').run(JSON.stringify(payload), idempKey);
      return payload;
    })();

    if (customerEmail) {
      await dispatchNotification({
        channel: 'email',
        recipient: customerEmail,
        subject: `Pedido ${prepared.orderNumber} confirmado — Depósito Construir`,
        body: `Olá ${customerName}, recebemos seu pedido ${prepared.orderNumber} no valor total de R$ ${(
          prepared.totalCents / 100
        )
          .toFixed(2)
          .replace('.', ',')}.`,
      });
    }

    res.status(201).json(finalResult);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao finalizar pedido.';
    if (savedOrderId) {
      const order = db.prepare('SELECT order_number FROM orders WHERE id=?').get(savedOrderId) as {order_number: string};
      const error = {error: `Pedido ${order.order_number} registrado; o pagamento requer verificação. Não refaça a compra. Consulte o atendimento com esse número.`};
      if (idempKey) db.prepare('UPDATE idempotency_keys SET response_json=?,status_code=503 WHERE key=?').run(JSON.stringify(error), idempKey);
      logAudit({userId:req.user?.id, userName:'Checkout', action:'COBRANCA_REQUER_CONCILIACAO',entity:'pedido',entityId:order.order_number,after:{error:msg},ip:req.ip});
      res.status(503).json(error);
      return;
    }
    res.status(400).json({ error: msg });
  }
});

ordersRouter.get('/my', requireAuth, (req: AuthRequest, res) => {
  releaseExpiredOrders();
  const orders = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const enriched = orders.map((o) => ({
    ...o,
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id),
    address: JSON.parse(String(o.address_json || '{}')),
    history: JSON.parse(String(o.history_json || '[]')),
  }));
  res.json({ orders: enriched });
});

ordersRouter.get('/:orderNumber', (req: AuthRequest, res) => {
  releaseExpiredOrders();
  const orderNumber = String(req.params.orderNumber);
  const lookupToken = String(req.query.token || req.headers['x-order-token'] || '').trim();
  const ord = db.prepare('SELECT * FROM orders WHERE order_number = ? OR id = ?').get(orderNumber, Number(orderNumber) || 0) as
    | (Record<string, unknown> & { id: number; user_id: number | null; customer_email: string; lookup_token: string | null })
    | undefined;
  if (!ord) {
    res.status(404).json({ error: 'Pedido não encontrado.' });
    return;
  }

  const isStaff = Boolean(req.user && STAFF_ROLES.includes(req.user.role));
  const isOwner = Boolean(
    req.user &&
      (ord.user_id && ord.user_id === req.user.id)
  );
  const hasValidToken = Boolean(lookupToken && ord.lookup_token && lookupToken === ord.lookup_token);

  if (!isStaff && !isOwner && !hasValidToken) {
    res.status(403).json({
      error: 'Acesso restrito ao titular do pedido. Faça login ou informe o link seguro do pedido.',
    });
    return;
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(ord.id);
  res.json({
    order: {
      ...ord,
      items,
      address: JSON.parse(String(ord.address_json || '{}')),
      history: JSON.parse(String(ord.history_json || '[]')),
    },
  });
});

// Confirmação manual de pagamento somente em ambiente sandbox com token válido, titular ou equipe autorizada
ordersRouter.post('/:id/confirm-payment', (req: AuthRequest, res) => {
  const gwStatus = getGatewayStatus();
  if (gwStatus.mode === 'production') {
    res.status(403).json({
      error: 'Em modo de produção, pagamentos são confirmados exclusivamente via webhook criptografado do gateway.',
    });
    return;
  }

  const id = Number(req.params.id);
  const tokenParam = String(req.body?.token || req.query.token || '').trim();
  const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        customer_email: string;
        lookup_token: string | null;
        status: string;
        payment_status: string;
        total_cents: number;
        history_json: string;
      }
    | undefined;
  if (!ord) {
    res.status(404).json({ error: 'Pedido não encontrado.' });
    return;
  }

  const isStaff = Boolean(req.user && ['proprietario', 'admin', 'gerente', 'financeiro', 'caixa'].includes(req.user.role));
  const isOwner = Boolean(
    req.user && ord.user_id && ord.user_id === req.user.id
  );
  const hasValidToken = Boolean(tokenParam && ord.lookup_token && tokenParam === ord.lookup_token);
  if (!isStaff && !isOwner && !hasValidToken) {
    res.status(403).json({ error: 'Token do pedido ou autenticação necessária para confirmar pagamento sandbox.' });
    return;
  }

  if (ord.status === 'cancelado') {
    res.status(400).json({ error: 'Este pedido já foi cancelado.' });
    return;
  }
  if (ord.payment_status === 'aprovado') {
    res.json({ message: 'Pagamento já estava confirmado.', order: ord });
    return;
  }

  const nowIso = new Date().toISOString();
  const hist = JSON.parse(ord.history_json || '[]');
  hist.push({ status: 'pago', date: nowIso, note: 'Pagamento confirmado (Ambiente Sandbox)' });

  db.transaction(() => {
    db.prepare("UPDATE orders SET status = 'pago', payment_status = 'aprovado', history_json = ? WHERE id = ?").run(
      JSON.stringify(hist),
      ord.id
    );
    db.prepare(
      "UPDATE financial_accounts SET paid_cents = amount_cents, paid_at = ?, status = 'pago' WHERE ref_type = 'order' AND ref_id = ?"
    ).run(nowIso, ord.id);
    logAudit({
      userId: req.user?.id || null,
      userName: req.user?.name || 'Cliente (Token)',
      action: 'PAGAMENTO_CONFIRMADO_SANDBOX',
      entity: 'pedido',
      entityId: ord.order_number,
      ip: req.ip,
    });
  })();

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(ord.id);
  res.json({ message: 'Pagamento confirmado com sucesso (Sandbox)!', order: updated });
});

// Cancelamento com devolução de estoque e estorno financeiro
ordersRouter.post('/:id/cancel', requireAuth, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const reason = String(req.body?.reason || 'Cancelado pelo usuário').trim();
  const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        status: string;
        gateway_provider: string;
        stock_deducted: number;
        history_json: string;
      }
    | undefined;

  if (!ord) {
    res.status(404).json({ error: 'Pedido não encontrado.' });
    return;
  }

  const isStaff = ['proprietario', 'admin', 'gerente'].includes(req.user!.role);
  if (!isStaff && ord.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Você não tem permissão para cancelar este pedido.' });
    return;
  }
  if (ord.status === 'cancelado') {
    res.status(400).json({ error: 'Pedido já está cancelado.' });
    return;
  }
  if(ord.gateway_provider==='mercadopago'){
    res.status(409).json({error:'Cancelamento de cobrança real exige conciliação e estorno confirmado no Mercado Pago. Contate o responsável financeiro.'});return;
  }
  if (!isStaff && ['enviado', 'entregue'].includes(ord.status)) {
    res.status(400).json({ error: 'Pedidos já enviados ou entregues só podem ser cancelados pelo gerente/administrador.' });
    return;
  }

  db.transaction(() => {
    const items = db.prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?').all(ord.id) as Array<{
      product_id: number;
      qty: number;
    }>;

    for (const it of items) {
      const p = db.prepare('SELECT stock_qty FROM products WHERE id = ?').get(it.product_id) as { stock_qty: number };
      if (ord.stock_deducted) {
        db.prepare('UPDATE products SET stock_qty = ROUND(stock_qty + ?, 2) WHERE id = ?').run(it.qty, it.product_id);
        db.prepare(
          `INSERT INTO stock_movements (product_id, type, qty, prev_balance, new_balance, reason, user_id, user_name, origin, ref_id)
           VALUES (?, 'cancelamento', ?, ?, ?, ?, ?, ?, 'ecommerce', ?)`
        ).run(it.product_id, it.qty, p.stock_qty, p.stock_qty + it.qty, reason, req.user!.id, req.user!.name, ord.order_number);
      } else {
        db.prepare('UPDATE products SET reserved_qty = MAX(0, ROUND(reserved_qty - ?, 2)) WHERE id = ?').run(it.qty, it.product_id);
      }
    }

    const nowIso = new Date().toISOString();
    const hist = JSON.parse(ord.history_json || '[]');
    hist.push({ status: 'cancelado', date: nowIso, note: `Cancelado por ${req.user!.name}: ${reason}` });

    db.prepare("UPDATE orders SET status = 'cancelado', payment_status = 'estornado', history_json = ? WHERE id = ?").run(
      JSON.stringify(hist),
      ord.id
    );
    db.prepare("UPDATE financial_accounts SET status = 'cancelado' WHERE ref_type = 'order' AND ref_id = ?").run(ord.id);
    db.prepare("UPDATE deliveries SET status = 'problema', proof_note = 'Pedido cancelado' WHERE order_id = ?").run(ord.id);

    logAudit({
      userId: req.user!.id,
      userName: req.user!.name,
      action: 'CANCELAMENTO_PEDIDO',
      entity: 'pedido',
      entityId: ord.order_number,
      after: { reason },
      ip: req.ip,
    });
  })();

  res.json({ message: 'Pedido cancelado e estoque devolvido com sucesso.' });
});

// Atualização de status no painel administrativo
ordersRouter.patch(
  '/:id/status',
  requireAuth,
  requireRole('proprietario', 'admin', 'gerente', 'estoquista', 'vendedor', 'entregador'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const newStatus = String(req.body?.status || '');
    const note = String(req.body?.note || '').trim();
    const allowed = ['aguardando_pagamento', 'pago', 'em_separacao', 'enviado', 'pronto_retirada', 'entregue'];
    if (!allowed.includes(newStatus)) {
      res.status(400).json({ error: 'Status inválido.' });
      return;
    }

    const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | {
          id: number;
          order_number: string;
          customer_name: string;
          customer_document: string;
          customer_email: string;
          total_cents: number;
          status: string;
          payment_status: string;
          payment_method: string;
          stock_deducted: number;
          history_json: string;
        }
      | undefined;
    if (!ord) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    if (ord.status === 'cancelado') {
      res.status(400).json({ error: 'Pedido cancelado não pode mudar de status.' });
      return;
    }

    if(getGatewayStatus().mode==='production' && ord.payment_method!=='retirada' && ord.payment_status!=='aprovado' && newStatus!=='aguardando_pagamento'){
      res.status(409).json({error:'Aguarde a confirmação do pagamento pelo gateway antes de avançar o pedido.'});return;
    }
    if(ord.payment_status==='aprovado' && newStatus==='aguardando_pagamento'){res.status(409).json({error:'Pedido pago não pode voltar a aguardando pagamento.'});return;}
    db.transaction(() => {
      let deducted = ord.stock_deducted;
      // Ao sair para entrega, ficar pronto para retirada ou ser entregue, baixa física definitiva do estoque
      if (!deducted && ['enviado', 'pronto_retirada', 'entregue'].includes(newStatus)) {
        const items = db.prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?').all(ord.id) as Array<{
          product_id: number;
          qty: number;
        }>;
        for (const it of items) {
          const p = db.prepare('SELECT stock_qty FROM products WHERE id = ?').get(it.product_id) as { stock_qty: number };
          const newBal = Math.max(0, p.stock_qty - it.qty);
          db.prepare('UPDATE products SET stock_qty = ?, reserved_qty = MAX(0, ROUND(reserved_qty - ?, 2)) WHERE id = ?').run(
            newBal,
            it.qty,
            it.product_id
          );
          db.prepare(
            `INSERT INTO stock_movements (product_id, type, qty, prev_balance, new_balance, reason, user_id, user_name, origin, ref_id)
             VALUES (?, 'venda_online', ?, ?, ?, ?, ?, ?, 'ecommerce', ?)`
          ).run(it.product_id, -it.qty, p.stock_qty, newBal, `Saída pedido ${ord.order_number}`, req.user!.id, req.user!.name, ord.order_number);
        }
        deducted = 1;
      }

      const nowIso = new Date().toISOString();
      const hist = JSON.parse(ord.history_json || '[]');
      hist.push({ status: newStatus, date: nowIso, note: note || `Atualizado por ${req.user!.name}` });

      db.prepare('UPDATE orders SET status = ?, stock_deducted = ?, history_json = ? WHERE id = ?').run(
        newStatus,
        deducted,
        JSON.stringify(hist),
        ord.id
      );

      if (newStatus === 'pago') {
        db.prepare("UPDATE orders SET payment_status = 'aprovado' WHERE id = ?").run(ord.id);
        db.prepare("UPDATE financial_accounts SET paid_cents = amount_cents, paid_at = ?, status = 'pago' WHERE ref_type = 'order' AND ref_id = ?").run(
          nowIso,
          ord.id
        );
      }

      if (newStatus === 'entregue') {
        db.prepare("UPDATE deliveries SET status = 'entregue', delivered_at = ? WHERE order_id = ?").run(nowIso, ord.id);
      } else if (newStatus === 'enviado') {
        db.prepare("UPDATE deliveries SET status = 'em_rota' WHERE order_id = ? AND status = 'aguardando'").run(ord.id);
      }

      logAudit({
        userId: req.user!.id,
        userName: req.user!.name,
        action: 'STATUS_PEDIDO_ALTERADO',
        entity: 'pedido',
        entityId: ord.order_number,
        before: { status: ord.status },
        after: { status: newStatus },
        ip: req.ip,
      });
    })();

    if (req.body?.emit_fiscal === true) {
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
        docType: 'NF-e',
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
    }

    if (ord.customer_email) {
      await dispatchNotification({
        channel: 'email',
        recipient: ord.customer_email,
        subject: `Atualização do pedido ${ord.order_number} — Depósito Construir`,
        body: `Olá ${ord.customer_name}, o status do seu pedido ${ord.order_number} foi atualizado para: ${newStatus.replace('_', ' ')}.`,
      });
    }

    res.json({ message: 'Status atualizado com sucesso.' });
  }
);

