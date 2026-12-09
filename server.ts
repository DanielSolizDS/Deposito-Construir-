import 'dotenv/config';
import 'express-async-errors';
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
import { verifyMercadoPagoWebhook, getMercadoPagoPayment, getGatewayStatus } from './server/services/paymentGateway.ts';

export function createApp() {
  if(process.env.NODE_ENV==='production'){
    if(process.env.PRODUCTION_DATA_VERIFIED!=='true'||!process.env.DB_PATH?.trim()){
      throw new Error('Produção bloqueada: configure DB_PATH persistente e revise os dados comerciais e usuários antes de definir PRODUCTION_DATA_VERIFIED=true.');
    }
    initSchema();
    const owner=db.prepare("SELECT COUNT(*) AS n FROM users WHERE active=1 AND role IN ('proprietario','admin')").get() as {n:number};
    if(!owner.n)throw new Error('Produção bloqueada: inicialize uma base comercial revisada com administrador autorizado.');
  }else{initSchema();runSeeds();}

  const app = express();
  app.set('trust proxy', 1);
  const localOrigins=new Set((process.env.LOCAL_APP_ORIGINS||'').split(',').map(value=>value.trim()).filter(value=>/^https?:\/\//.test(value)));
  app.use('/api',(req,res,next)=>{
    const origin=req.get('Origin');
    if(origin&&localOrigins.has(origin)){
      res.setHeader('Access-Control-Allow-Origin',origin);res.vary('Origin');
      res.setHeader('Access-Control-Allow-Credentials','true');
      res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers','Content-Type,Authorization,X-Requested-With,Idempotency-Key');
      if(req.method==='OPTIONS'){res.sendStatus(204);return;}
    }else if(req.method==='OPTIONS'){res.sendStatus(403);return;}
    res.setHeader('Cache-Control','no-store');next();
  });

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

  // Mercado Pago: nunca confiar no status ou valor enviados pelo cliente/webhook.
  app.post('/api/webhooks/payments/mercadopago', async (req,res) => {
    if(getGatewayStatus().mode!=='production'){res.status(403).json({error:'Webhook real desativado em ambiente de teste.'});return;}
    const id=String(req.query['data.id']||'');
    if(!verifyMercadoPagoWebhook(String(req.headers['x-signature']||''),String(req.headers['x-request-id']||''),id)){res.status(401).json({error:'Assinatura inválida.'});return;}
    try {
      const payment=await getMercadoPagoPayment(id);
      if(String(payment.id)!==id||payment.live_mode!==true||payment.status!=='approved'){res.json({received:true});return;}
      const ord=db.prepare('SELECT * FROM orders WHERE order_number = ? AND gateway_provider = ?').get(String(payment.external_reference||''),'mercadopago') as {id:number;order_number:string;status:string;payment_status:string;payment_method:string;total_cents:number;gateway_tx_id:string;history_json:string}|undefined;
      if(!ord){res.status(404).json({error:'Pedido ainda não localizado.'});return;}
      const method=payment.payment_method_id==='pix'?'pix':payment.payment_type_id==='ticket'?'boleto':payment.payment_type_id==='credit_card'?'cartao':'';
      if(payment.currency_id!=='BRL'||Math.round(Number(payment.transaction_amount)*100)!==ord.total_cents||method!==ord.payment_method||(method!=='cartao'&&ord.gateway_tx_id&&String(ord.gateway_tx_id)!==id)){
        logAudit({userName:'Webhook:mercadopago',action:'PAGAMENTO_DIVERGENTE',entity:'pedido',entityId:ord.order_number,after:{payment_id:id},ip:req.ip});
        res.status(409).json({error:'Pagamento divergente; conciliação necessária.'});return;
      }
      const now=new Date().toISOString();
      db.transaction(()=>{
        const current=db.prepare('SELECT status,payment_status,history_json FROM orders WHERE id = ?').get(ord.id) as {status:string;payment_status:string;history_json:string};
        if(current.payment_status==='aprovado'){
          if(String(ord.gateway_tx_id)!==id)logAudit({userName:'Webhook:mercadopago',action:'PAGAMENTO_DUPLICADO_REQUER_CONCILIACAO',entity:'pedido',entityId:ord.order_number,after:{payment_id:id},ip:req.ip});
          return;
        }
        if(current.status==='cancelado'||current.payment_status!=='pendente'){
          logAudit({userName:'Webhook:mercadopago',action:'PAGAMENTO_PEDIDO_ENCERRADO',entity:'pedido',entityId:ord.order_number,after:{payment_id:id},ip:req.ip});return;
        }
        const history=JSON.parse(current.history_json||'[]');history.push({status:'pago',date:now,note:'Pagamento confirmado na API do Mercado Pago.'});
        db.prepare("UPDATE orders SET status='pago',payment_status='aprovado',gateway_tx_id=?,installments=?,history_json=? WHERE id=?").run(id,Math.max(1,Number(payment.installments)||1),JSON.stringify(history),ord.id);
        db.prepare("UPDATE financial_accounts SET paid_cents=amount_cents,paid_at=?,status='pago' WHERE ref_type='order' AND ref_id=?").run(now,ord.id);
        logAudit({userName:'Webhook:mercadopago',action:'PAGAMENTO_CONFIRMADO_WEBHOOK',entity:'pedido',entityId:ord.order_number,after:{payment_id:id},ip:req.ip});
      })();
      res.json({received:true});
    }catch(err){console.error('[Mercado Pago] Falha na conciliação',err instanceof Error?err.message:'erro');res.status(503).json({error:'Conciliação indisponível; tente novamente.'});}
  });

  app.get('/api/health', (_req,res) => { db.prepare('SELECT 1').get(); res.json({status:'ok'}); });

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
      `${baseUrl}/calculadoras`,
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

  app.use('/api', (_req, res) => { res.status(404).json({error:'Rota não encontrada.'}); });

  // Tratamento centralizado de erros em rotas /api
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err.type === 'entity.parse.failed' || err.type === 'entity.too.large')) { res.status(err.type === 'entity.too.large' ? 413 : 400).json({error:'Conteúdo da requisição inválido.'}); return; }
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

