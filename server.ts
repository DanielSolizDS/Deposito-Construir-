import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { initSchema, db } from './server/db.ts';
import { runSeeds } from './server/seed.ts';
import { attachOptionalAuth, logAudit } from './server/auth.ts';
import { authRouter } from './server/routes/auth.ts';
import { publicRouter } from './server/routes/public.ts';
import { ordersRouter } from './server/routes/orders.ts';
import { pdvRouter } from './server/routes/pdv.ts';
import { adminRouter } from './server/routes/admin.ts';
import { verifyWebhookSignature } from './server/services/paymentGateway.ts';

export function createApp() {
  initSchema();
  runSeeds();

  const app = express();
  app.set('trust proxy', 1);

  // Headers de segurança compatíveis com iframe
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Capturar rawBody para validação criptográfica de webhooks
  app.use(
    express.json({
      limit: '8mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(attachOptionalAuth);

  // Webhook assinado para gateways de pagamento reais (Mercado Pago, Asaas, Pagar.me, Stripe)
  app.post('/api/webhooks/payments/:provider', (req, res) => {
    const provider = String(req.params.provider || '').toLowerCase();
    const sig = String(req.headers['x-webhook-signature'] || req.headers['x-signature'] || '');
    const rawBody = (req as express.Request & { rawBody?: string }).rawBody || JSON.stringify(req.body || {});

    if (!verifyWebhookSignature(sig, rawBody)) {
      res.status(401).json({ error: 'Assinatura de webhook inválida ou PAYMENT_WEBHOOK_SECRET não configurado.' });
      return;
    }

    const orderNumber = String(req.body?.order_number || req.body?.external_reference || '').trim();
    const paymentStatus = String(req.body?.status || '').toLowerCase();
    if (!orderNumber) {
      res.status(400).json({ error: 'Referência do pedido ausente no payload.' });
      return;
    }

    const ord = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as
      | { id: number; order_number: string; status: string; payment_status: string; history_json: string }
      | undefined;

    if (!ord) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }

    if (['approved', 'paid', 'pago', 'confirmed'].includes(paymentStatus) && ord.payment_status !== 'aprovado') {
      const nowIso = new Date().toISOString();
      const hist = JSON.parse(ord.history_json || '[]') as Array<Record<string, unknown>>;
      hist.push({ status: 'pago', date: nowIso, note: `Pagamento confirmado via webhook (${provider}).` });
      db.transaction(() => {
        db.prepare("UPDATE orders SET status = 'pago', payment_status = 'aprovado', gateway_provider = ?, history_json = ? WHERE id = ?").run(
          provider,
          JSON.stringify(hist),
          ord.id
        );
        db.prepare(
          "UPDATE financial_accounts SET paid_cents = amount_cents, paid_at = ?, status = 'pago' WHERE ref_type = 'order' AND ref_id = ?"
        ).run(nowIso, ord.id);
        logAudit({
          userName: `Webhook:${provider}`,
          action: 'PAGAMENTO_CONFIRMADO_WEBHOOK',
          entity: 'pedido',
          entityId: ord.order_number,
          after: { provider, paymentStatus },
          ip: req.ip,
        });
      })();
    }

    res.json({ received: true, order_number: ord.order_number });
  });

  // Rotas de API por módulo
  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/pdv', pdvRouter);
  app.use('/api/admin', adminRouter);

  // Robots.txt
  app.get('/robots.txt', (req, res) => {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const txt = [
      'User-agent: *',
      'Allow: /',
      'Allow: /catalogo',
      'Allow: /produto/',
      'Allow: /orcamento',
      'Allow: /sobre',
      'Allow: /contato',
      'Allow: /faq',
      'Disallow: /admin',
      'Disallow: /pdv',
      'Disallow: /api/',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ].join('\n');
    res.type('text/plain').send(txt);
  });

  // Sitemap XML dinâmico para SEO
  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const cats = db.prepare('SELECT slug FROM categories WHERE active = 1').all() as Array<{ slug: string }>;
    const prods = db.prepare('SELECT id FROM products WHERE active = 1 AND sell_online = 1 LIMIT 200').all() as Array<{ id: number }>;
    const urls = [
      `${baseUrl}/`,
      `${baseUrl}/catalogo`,
      `${baseUrl}/orcamento`,
      `${baseUrl}/sobre`,
      `${baseUrl}/contato`,
      `${baseUrl}/faq`,
      ...cats.map((c) => `${baseUrl}/catalogo?categoria=${c.slug}`),
      ...prods.map((p) => `${baseUrl}/produto/${p.id}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${u}</loc></url>`)
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  // Tratamento centralizado de erros em rotas /api
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err);
    res.status(500).json({ error: 'Ocorreu um erro interno no servidor. Tente novamente.' });
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Aplicação não compilada.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Depósito Construir em execução na porta ${port}`);
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]).endsWith('server.ts');
if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Falha ao iniciar servidor:', err);
    process.exit(1);
  });
}

