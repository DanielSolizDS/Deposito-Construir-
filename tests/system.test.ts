import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

const stamp = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const srcDb = path.resolve(process.cwd(), 'construir.db');
const tmpDb = path.resolve('/tmp', `test-construir-${stamp}.db`);
const quotesUploadDir = path.resolve(process.cwd(), 'server', 'uploads', 'quotes');
const backupsDir = path.resolve(process.cwd(), 'backups');

let baseUrl = '';
let server: Server;
let filesBeforeQuotes: Set<string> = new Set();
let createdBackupSnapshots: string[] = [];

async function api(
  pathname: string,
  options: {
    method?: string;
    token?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
): Promise<{ status: number; json: Record<string, unknown>; text: string; headers: Headers }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.cookie) headers['Cookie'] = options.cookie;
  if (options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = {};
  }
  return { status: res.status, json, text, headers: res.headers };
}

before(async () => {
  // Use a clean temporary database; createApp initializes the schema and seed data.
  if (fs.existsSync(quotesUploadDir)) {
    filesBeforeQuotes = new Set(fs.readdirSync(quotesUploadDir));
  }
  process.env.DB_PATH = tmpDb;
  process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
  process.env.LOCAL_APP_ORIGINS='https://local.example';
  delete process.env.FOCUS_NFE_TOKEN;
  delete process.env.RESEND_API_KEY;
  delete process.env.SMTP_HOST;

  const { createApp } = await import('../server.ts');
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  for (const suffix of ['', '-wal', '-shm']) {
    const f = `${tmpDb}${suffix}`;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  if (fs.existsSync(quotesUploadDir)) {
    for (const file of fs.readdirSync(quotesUploadDir)) {
      if (!filesBeforeQuotes.has(file)) {
        fs.unlinkSync(path.join(quotesUploadDir, file));
      }
    }
  }
  for (const snapName of createdBackupSnapshots) {
    const p = path.join(backupsDir, snapName);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
});

describe('Suite E2E — Depósito Construir', () => {
  let adminToken = '';
  let caixaToken = '';
  let vendedorToken = '';
  let estoquistaToken = '';
  let customerToken = '';
  let customerCookie = '';
  let sampleFractionProductId = 0;
  let sampleIntProductId = 0;
  let sampleIntProductStock = 0;

  it('1. Bootstrap público, SEO (robots.txt) e catálogo com produtos fracionados em m³', async () => {
    const boot = await api('/api/public/bootstrap');
    assert.equal(boot.status, 200);
    assert.ok(Array.isArray(boot.json.categories) && boot.json.categories.length >= 12);
    assert.ok(Array.isArray(boot.json.brands) && boot.json.brands.length >= 12);
    const settings = boot.json.settings as Record<string, unknown>;
    assert.equal(settings.discount_limits, undefined, 'Limites internos não devem vazar no bootstrap público');

    const robots = await api('/robots.txt');
    assert.equal(robots.status, 200);
    assert.match(robots.text, /Disallow: \/admin/);
    assert.match(robots.text, /Disallow: \/pdv/);
    assert.match(robots.text, /Sitemap:/);

    const prods = await api('/api/public/products?limit=100');
    assert.equal(prods.status, 200);
    const items = prods.json.items as Array<{
      id: number;
      unit: string;
      allow_fraction: boolean;
      available_stock: number;
      effective_price_cents: number;
    }>;
    assert.ok(items.length >= 50);

    const frac = items.find((p) => p.allow_fraction && p.unit === 'm³' && p.available_stock >= 5);
    const intProd = items.find((p) => !p.allow_fraction && p.available_stock >= 10);
    assert.ok(frac, 'Deve existir produto vendido por m³ fracionado');
    assert.ok(intProd, 'Deve existir produto vendido por unidade inteira');
    sampleFractionProductId = frac.id;
    sampleIntProductId = intProd.id;
    sampleIntProductStock = intProd.available_stock;
  });

  it('2. Autenticação, RBAC, CSRF em cookie e recuperação de senha por token', async () => {
    const unauth = await api('/api/admin/dashboard');
    assert.equal(unauth.status, 401);

    const loginAdmin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@depositoconstruir.com.br', password: 'Admin@123' },
    });
    assert.equal(loginAdmin.status, 200);
    adminToken = String(loginAdmin.json.token);

    const loginCaixa = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'caixa@depositoconstruir.com.br', password: 'Caixa@123' },
    });
    assert.equal(loginCaixa.status, 200);
    caixaToken = String(loginCaixa.json.token);

    const loginVend = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'vendedor@depositoconstruir.com.br', password: 'Vendedor@123' },
    });
    assert.equal(loginVend.status, 200);
    vendedorToken = String(loginVend.json.token);

    const loginEst = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'estoquista@depositoconstruir.com.br', password: 'Estoque@123' },
    });
    assert.equal(loginEst.status, 200);
    estoquistaToken = String(loginEst.json.token);

    // Cadastro de cliente
    const testEmail = `cliente.teste.${stamp}@exemplo.com.br`;
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Cliente Auditoria Teste',
        email: testEmail,
        password: 'Senha@123',
        document: '123.456.789-00',
        phone: '(11) 98888-7777',
      },
    });
    assert.equal(reg.status, 201);
    customerToken = String(reg.json.token);
    const setCookie = reg.headers.get('set-cookie') || '';
    const matchCookie = setCookie.match(/dc_session=[^;]+/);
    assert.ok(matchCookie, 'Cookie de sessão httpOnly deve ser emitido');
    customerCookie = matchCookie[0];

    // Bloqueio RBAC para cliente em Admin e PDV
    const custAdmin = await api('/api/admin/dashboard', { token: customerToken });
    assert.equal(custAdmin.status, 403);
    const custPdv = await api('/api/pdv/register/current', { token: customerToken });
    assert.equal(custPdv.status, 403);

    assert.equal((await api('/api/admin/reports', {token:vendedorToken})).status,403,'Vendedor não deve acessar relatório financeiro completo');

    // RBAC granular: estoquista acessa estoque mas não usuários
    const estInv = await api('/api/admin/inventory', { token: estoquistaToken });
    assert.equal(estInv.status, 200);
    const estUsers = await api('/api/admin/users', { token: estoquistaToken });
    assert.equal(estUsers.status, 403);

    // Proteção CSRF em mutações por cookie sem X-Requested-With / Origin
    const csrfBlocked = await api('/api/auth/profile', {
      method: 'PUT',
      cookie: customerCookie,
      body: { name: 'Cliente Sem CSRF', phone: '(11) 98888-7777', document: '123.456.789-00' },
    });
    assert.equal(csrfBlocked.status, 403);

    const csrfAllowed = await api('/api/auth/profile', {
      method: 'PUT',
      cookie: customerCookie,
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      body: { name: 'Cliente Com CSRF Valido', phone: '(11) 98888-7777', document: '123.456.789-00' },
    });
    assert.equal(csrfAllowed.status, 200);

    const trusted=await api('/api/auth/profile',{method:'PUT',cookie:customerCookie,headers:{Origin:'https://local.example','X-Requested-With':'XMLHttpRequest'},body:{name:'Cliente Local Autorizado',phone:'(11) 98888-7777',document:'123.456.789-00'}});
    assert.equal(trusted.status,200);
    const untrusted=await api('/api/auth/profile',{method:'PUT',cookie:customerCookie,headers:{Origin:'https://untrusted.example','X-Requested-With':'XMLHttpRequest'},body:{name:'Origem indevida'}});
    assert.equal(untrusted.status,403);
    const preflight=await api('/api/pdv/catalog',{method:'OPTIONS',headers:{Origin:'https://local.example'}});
    assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'https://local.example');

    // Fluxo de recuperação de senha
    const forgot = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: testEmail },
    });
    assert.equal(forgot.status, 200);
    const resetToken = String(forgot.json.sandbox_reset_token || '');
    assert.ok(resetToken.length >= 24);

    const reset = await api('/api/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, newPassword: 'NovaSenha@456' },
    });
    assert.equal(reset.status, 200);

    // Token reutilizado deve falhar
    const reuse = await api('/api/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, newPassword: 'OutraSenha@789' },
    });
    assert.equal(reuse.status, 400);

    // Login com nova senha deve funcionar
    const reLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: 'NovaSenha@456' },
    });
    assert.equal(reLogin.status, 200);
    customerToken = String(reLogin.json.token);
  });

  it('3. E-commerce: frete por peso/granel, idempotência no pedido, IDOR, webhook e cancelamento', async () => {
    const ship = await api('/api/public/shipping/calculate', {
      method: 'POST',
      body: {
        cep: '01310-100',
        subtotal_cents: 25000,
        items: [{ product_id: sampleFractionProductId, qty: 1.5 }],
      },
    });
    assert.equal(ship.status, 200);
    assert.ok(Number(ship.json.total_weight_kg) > 1000, 'Carga de 1.5 m³ deve contabilizar peso real');
    assert.ok(Number(ship.json.bulk_surcharge_cents) > 0, 'Carga a granel deve incluir taxa basculante');

    const idempKey = `order-test-${stamp}`;
    const orderBody = {
      items: [
        { product_id: sampleFractionProductId, qty: 1.5 },
        { product_id: sampleIntProductId, qty: 2 },
      ],
      customer_name: 'Cliente Auditoria Teste',
      customer_document: '123.456.789-00',
      customer_phone: '(11) 98888-7777',
      customer_email: `cliente.teste.${stamp}@exemplo.com.br`,
      delivery_type: 'entrega',
      payment_method: 'pix',
      address: {
        cep: '01310-100',
        street: 'Av. Paulista',
        number: '1000',
        neighborhood: 'Bela Vista',
        city: 'São Paulo',
        state: 'SP',
      },
    };

    const ord1 = await api('/api/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'Idempotency-Key': idempKey },
      body: orderBody,
    });
    assert.equal(ord1.status, 201);
    const createdOrder = ord1.json.order as { id: number; order_number: string; lookup_token: string; payment_status: string };

    // Reenvio idêntico deve retornar o mesmo pedido sem duplicar reserva
    const ord2 = await api('/api/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'Idempotency-Key': idempKey },
      body: orderBody,
    });
    assert.equal(ord2.status, 201);
    assert.equal((ord2.json.order as { order_number: string }).order_number, createdOrder.order_number);

    // IDOR: sem login ou token deve retornar 403
    const idorFail = await api(`/api/orders/${createdOrder.order_number}`);
    assert.equal(idorFail.status, 403);

    // Com lookup_token deve retornar 200
    const withToken = await api(`/api/orders/${createdOrder.order_number}?token=${createdOrder.lookup_token}`);
    assert.equal(withToken.status, 200);

    // Webhook real deve permanecer desativado em sandbox
    const badWebhook = await api('/api/webhooks/payments/mercadopago', {
      method: 'POST',
      headers: { 'x-webhook-signature': 'assinatura-falsa' },
      body: { order_number: createdOrder.order_number, status: 'approved' },
    });
    assert.equal(badWebhook.status, 403);

    // Confirmação sandbox com token
    const confirm = await api(`/api/orders/${createdOrder.id}/confirm-payment`, {
      method: 'POST',
      body: { token: createdOrder.lookup_token },
    });
    assert.equal(confirm.status, 200);
    assert.equal((confirm.json.order as { payment_status: string }).payment_status, 'aprovado');

    // Cancelamento pelo titular devolve estoque reservado
    const cancel = await api(`/api/orders/${createdOrder.id}/cancel`, {
      method: 'POST',
      token: customerToken,
      body: { reason: 'Teste automatizado de cancelamento' },
    });
    assert.equal(cancel.status, 200);

    const checkProd = await api(`/api/public/products/${sampleIntProductId}`);
    const afterStock = (checkProd.json.product as { available_stock: number }).available_stock;
    assert.equal(afterStock, sampleIntProductStock, 'Estoque disponível deve ser restaurado integralmente');
  });

  it('4. PDV: abertura, sangria/suprimento, venda combinada com troco, idempotência, autorização gerencial e fechamento', async () => {
    const cur = await api('/api/pdv/register/current', { token: caixaToken });
    assert.equal(cur.status, 200);
    if (cur.json.register) {
      const closeOld = await api('/api/pdv/register/close', {
        method: 'POST',
        token: caixaToken,
        body: { counted_cents: (cur.json.register as { expected_cents: number }).expected_cents, notes: 'Fechamento pré-teste' },
      });
      assert.equal(closeOld.status, 200);
    }

    const open = await api('/api/pdv/register/open', {
      method: 'POST',
      token: caixaToken,
      body: { initial_cents: 20000, notes: 'Turno teste' },
    });
    assert.equal(open.status, 201);

    // Suprimento e sangria validada
    const sup = await api('/api/pdv/register/movement', {
      method: 'POST',
      token: caixaToken,
      body: { type: 'suprimento', amount_cents: 5000, reason: 'Troco adicional' },
    });
    assert.equal(sup.status, 200);

    const badSangria = await api('/api/pdv/register/movement', {
      method: 'POST',
      token: caixaToken,
      body: { type: 'sangria', amount_cents: 9999999, reason: 'Tentativa acima do saldo' },
    });
    assert.equal(badSangria.status, 400);

    // Buscar preço unitário real do produto inteiro
    const pDet = await api(`/api/public/products/${sampleIntProductId}`);
    const unitPrice = (pDet.json.product as { effective_price_cents: number }).effective_price_cents;

    // Vendedor não pode finalizar venda concluída
    const vendBlocked = await api('/api/pdv/sales', {
      method: 'POST',
      token: vendedorToken,
      body: {
        status: 'concluida',
        items: [{ product_id: sampleIntProductId, qty: 1 }],
        payments: [{ method: 'dinheiro', amount_cents: unitPrice }],
      },
    });
    assert.equal(vendBlocked.status, 403);

    // Pagamento eletrônico excedente deve ser rejeitado
    const overPay = await api('/api/pdv/sales', {
      method: 'POST',
      token: caixaToken,
      body: {
        status: 'concluida',
        items: [{ product_id: sampleIntProductId, qty: 1 }],
        payments: [{ method: 'credito', amount_cents: unitPrice + 500 }],
      },
    });
    assert.equal(overPay.status, 400);

    // Desconto acima do limite exige autorização gerencial
    const discBlocked = await api('/api/pdv/sales', {
      method: 'POST',
      token: caixaToken,
      body: {
        status: 'concluida',
        items: [{ product_id: sampleIntProductId, qty: 1 }],
        discount_cents: Math.round(unitPrice * 0.4),
        payments: [{ method: 'dinheiro', amount_cents: unitPrice }],
      },
    });
    assert.equal(discBlocked.status, 403);
    assert.equal(discBlocked.json.managerAuthRequired, true);

    // Pagamento combinado (PIX Maquininha + Dinheiro com troco) + produto fracionado + Idempotency-Key
    const fracDet = await api(`/api/public/products/${sampleFractionProductId}`);
    const fracPrice = (fracDet.json.product as { effective_price_cents: number }).effective_price_cents;
    const combinedTotal = Math.round(fracPrice * 0.5) + unitPrice;
    const pixPart = Math.floor(combinedTotal / 2);
    const cashPart = combinedTotal - pixPart + 1000; // R$ 10,00 de troco

    const pdvKey = `pdv-test-${stamp}`;
    const saleBody = {
      status: 'concluida',
      fiscal_doc_type: 'CUPOM_NAO_FISCAL',
      items: [
        { product_id: sampleFractionProductId, qty: 0.5 },
        { product_id: sampleIntProductId, qty: 1 },
      ],
      payments: [
        { method: 'pix_maquininha', amount_cents: pixPart },
        { method: 'dinheiro', amount_cents: cashPart },
      ],
    };

    const sale1 = await api('/api/pdv/sales', {
      method: 'POST',
      token: caixaToken,
      headers: { 'Idempotency-Key': pdvKey },
      body: saleBody,
    });
    assert.equal(sale1.status, 201);
    const createdSale = sale1.json.sale as { id: number; sale_number: number; change_cents: number; fiscal_status: string };
    assert.equal(createdSale.change_cents, 1000);
    assert.equal(createdSale.fiscal_status, 'nao_fiscal');

    // Reenvio idêntico no PDV não duplica venda nem baixa estoque duas vezes
    const sale2 = await api('/api/pdv/sales', {
      method: 'POST',
      token: caixaToken,
      headers: { 'Idempotency-Key': pdvKey },
      body: saleBody,
    });
    assert.equal(sale2.status, 201);
    assert.equal((sale2.json.sale as { sale_number: number }).sale_number, createdSale.sale_number);

    // Cancelamento da venda PDV com credencial de gerente devolve estoque
    const cancelSale = await api(`/api/pdv/sales/${createdSale.id}/cancel`, {
      method: 'POST',
      token: caixaToken,
      body: {
        reason: 'Estorno teste automatizado',
        manager_auth: { email: 'gerente@depositoconstruir.com.br', password: 'Gerente@123' },
      },
    });
    assert.equal(cancelSale.status, 200);

    const checkStock = await api(`/api/public/products/${sampleIntProductId}`);
    assert.equal((checkStock.json.product as { available_stock: number }).available_stock, sampleIntProductStock);

    // Linhas duplicadas não podem exceder o estoque agregado.
    const duplicateLines = await api('/api/pdv/sales', {
      method:'POST',token:caixaToken,
      body:{status:'concluida',items:[{product_id:sampleIntProductId,qty:sampleIntProductStock},{product_id:sampleIntProductId,qty:sampleIntProductStock}],payments:[{method:'dinheiro',amount_cents:unitPrice*sampleIntProductStock*2}]},
    });
    assert.equal(duplicateLines.status,400);
    const invalidPayment = await api('/api/pdv/sales', {method:'POST',token:caixaToken,body:{status:'concluida',items:[{product_id:sampleIntProductId,qty:1}],payments:[{method:'pix',amount_cents:-1}]}});
    assert.equal(invalidPayment.status,400);

    // Fechamento do caixa
    const curAfter = await api('/api/pdv/register/current', { token: caixaToken });
    const exp = (curAfter.json.register as { expected_cents: number }).expected_cents;
    const closed = await api('/api/pdv/register/close', {
      method: 'POST',
      token: caixaToken,
      body: { counted_cents: exp, notes: 'Conferido no teste E2E' },
    });
    assert.equal(closed.status, 200);
    assert.equal((closed.json.register as { difference_cents: number }).difference_cents, 0);
  });

  it('5. Orçamento com anexo magic-bytes, contato, avise-me, frete, fiscal, integrações e backup/restore', async () => {
    // Rejeitar anexo malicioso / não permitido
    const badQuote = await api('/api/public/quotes', {
      method: 'POST',
      body: {
        customer_name: 'Construtora Teste',
        phone: '(11) 97777-6666',
        items_text: '10 sacos de cimento e 2m³ de areia',
        attachment_name: 'virus.exe',
        attachment_base64: Buffer.from('MZ_NOT_ALLOWED_BINARY').toString('base64'),
      },
    });
    assert.equal(badQuote.status, 400);

    // Aceitar PNG válido por magic bytes
    const tinyPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]).toString('base64');
    const okQuote = await api('/api/public/quotes', {
      method: 'POST',
      body: {
        customer_name: 'Construtora Teste',
        phone: '(11) 97777-6666',
        email: 'obra@construtorateste.com.br',
        items_text: '20 sacos de cimento CP II e 3m³ de brita 1',
        attachment_name: 'planta.png',
        attachment_base64: `data:image/png;base64,${tinyPng}`,
      },
    });
    assert.equal(okQuote.status, 201);
    const quoteId = Number(okQuote.json.id);

    const dlRes = await fetch(`${baseUrl}/api/admin/quotes/${quoteId}/attachment`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('content-type'), 'image/png');

    // Contato comercial e atualização no admin
    const contact = await api('/api/public/contact', {
      method: 'POST',
      body: {
        name: 'Eng. Roberto Lima',
        email: 'roberto@obra.com.br',
        phone: '(11) 96666-5555',
        subject: 'Entrega programada de blocos',
        message: 'Gostaria de agendar caminhão munck para segunda-feira.',
      },
    });
    assert.equal(contact.status, 201);
    const msgUpd = await api(`/api/admin/messages/${contact.json.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'respondido', admin_notes: 'Respondido via WhatsApp.' },
    });
    assert.equal(msgUpd.status, 200);

    // Alerta de reposição + movimentação de estoque
    const alertRes = await api(`/api/public/products/${sampleIntProductId}/notify`, {
      method: 'POST',
      body: { email: `aviso.${stamp}@obra.com.br`, phone: '(11) 95555-4444' },
    });
    assert.equal(alertRes.status, 201);

    // Regra de frete CRUD
    const fr = await api('/api/admin/freight-rules', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Zona Teste E2E',
        cep_start: '09900000',
        cep_end: '09999999',
        neighborhood: 'Diadema',
        fee_cents: 4500,
        estimated_days: 2,
        fee_per_kg_cents: 15,
        bulk_fee_cents: 3000,
      },
    });
    assert.equal(fr.status, 201);
    const delFr = await api(`/api/admin/freight-rules/${fr.json.id}`, { method: 'DELETE', token: adminToken });
    assert.equal(delFr.status, 200);

    // Status de integrações (sem tokens externos = sandbox/pendente honesto)
    const integ = await api('/api/admin/integrations/status', { token: adminToken });
    assert.equal(integ.status, 200);
    assert.equal((integ.json.gateway as { mode: string }).mode, 'sandbox');
    assert.equal((integ.json.fiscal as { configured: boolean }).configured, false);

    // Backup JSON e restauração segura
    const bkp = await api('/api/admin/backup', { token: adminToken });
    assert.equal(bkp.status, 200);
    assert.ok((bkp.json.data as { products: unknown[] }).products.length >= 50);

    const restore = await api('/api/admin/backup/restore', {
      method: 'POST',
      token: adminToken,
      body: bkp.json,
    });
    assert.equal(restore.status, 200);
    if (restore.json.preRestoreBackup) {
      createdBackupSnapshots.push(String(restore.json.preRestoreBackup));
    }
  });
});
