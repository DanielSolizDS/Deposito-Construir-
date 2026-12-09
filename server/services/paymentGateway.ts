import crypto from 'crypto';

export type PaymentGatewayProvider = 'sandbox' | 'mercadopago' | 'asaas' | 'pagarme' | 'stripe';

export interface GatewayStatus {
  mode: 'sandbox' | 'production';
  activeProvider: PaymentGatewayProvider;
  providers: {
    mercadopago: boolean;
    asaas: boolean;
    pagarme: boolean;
    stripe: boolean;
  };
  webhookSecretConfigured: boolean;
}

export function getGatewayStatus(): GatewayStatus {
  const mode = process.env.NODE_ENV === 'production' || process.env.PAYMENT_GATEWAY_MODE === 'production' ? 'production' : 'sandbox';
  const providers = {
    mercadopago: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
    asaas: Boolean(process.env.ASAAS_API_KEY?.trim()),
    pagarme: Boolean(process.env.PAGARME_API_KEY?.trim()),
    stripe: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
  };

  let activeProvider: PaymentGatewayProvider = 'sandbox';
  if (providers.mercadopago) activeProvider = 'mercadopago';
  else if (providers.asaas) activeProvider = 'asaas';
  else if (providers.pagarme) activeProvider = 'pagarme';
  else if (providers.stripe) activeProvider = 'stripe';

  return {
    mode,
    activeProvider,
    providers,
    webhookSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET?.trim()),
  };
}

export interface CreateChargeInput {
  orderNumber: string;
  amountCents: number;
  method: 'pix' | 'cartao' | 'boleto' | 'retirada';
  customerName: string;
  customerEmail: string;
  customerDocument: string;
  installments?: number;
}

export interface CreateChargeResult {
  provider: PaymentGatewayProvider;
  txId: string;
  paymentCode: string;
  expiresAt: string | null;
  isSandbox: boolean;
  message: string;
}

function productionConfig(): { token: string; appUrl: string } {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  const appUrl = process.env.APP_URL?.trim()?.replace(/\/$/, '');
  if (!token || !secret || !appUrl || !appUrl.startsWith('https://')) {
    throw new Error('Pagamento online indisponível: configure Mercado Pago, segredo de webhook e APP_URL HTTPS.');
  }
  return { token, appUrl };
}
export function onlinePaymentAvailable(): boolean {
  if (getGatewayStatus().mode === 'sandbox') return true;
  try { productionConfig(); return true; } catch { return false; }
}
export async function createPaymentCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
  const status = getGatewayStatus();
  const localTxId = 'TESTE-' + crypto.randomUUID();
  const expiresAt = input.method === 'pix' || input.method === 'cartao' ? new Date(Date.now() + 30 * 60000).toISOString() : null;
  if (input.method === 'retirada') return { provider:'sandbox', txId:localTxId, paymentCode:'', expiresAt:null, isSandbox:false, message:'Pagamento presencial na retirada.' };
  if (status.mode === 'sandbox') return {
    provider:'sandbox',txId:localTxId,paymentCode:'TESTE-SEM-VALOR-FINANCEIRO',expiresAt,isSandbox:true,
    message:'Ambiente de teste: nenhuma cobrança real foi emitida.'
  };
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) throw new Error('Valor de pagamento inválido.');
  const { token, appUrl } = productionConfig();
  const notificationUrl = appUrl + '/api/webhooks/payments/mercadopago';
  const headers = { 'Content-Type':'application/json', Authorization:'Bearer '+token, 'X-Idempotency-Key':input.orderNumber };
  const amount = input.amountCents / 100;
  if (input.method === 'cartao') {
    const response = await fetch('https://api.mercadopago.com/checkout/preferences', {method:'POST',headers,signal:AbortSignal.timeout(15000),body:JSON.stringify({
      items:[{id:input.orderNumber,title:'Pedido '+input.orderNumber+' - Depósito Construir',quantity:1,currency_id:'BRL',unit_price:amount}],
      external_reference:input.orderNumber, notification_url:notificationUrl,
      payer:{email:input.customerEmail}, expires:true, expiration_date_to:expiresAt,
      payment_methods:{excluded_payment_types:[{id:'ticket'},{id:'bank_transfer'},{id:'atm'},{id:'debit_card'},{id:'prepaid_card'}],installments:Math.max(1,Math.min(12,input.installments||1))}
    })});
    if(!response.ok) throw new Error('Não foi possível abrir o pagamento por cartão. Nenhuma cobrança foi apresentada.');
    const data = await response.json() as {id?:string;init_point?:string};
    if(!data.id || !data.init_point || !isMercadoPagoCheckoutUrl(data.init_point)) throw new Error('Gateway não retornou um checkout válido.');
    return {provider:'mercadopago',txId:data.id,paymentCode:data.init_point,expiresAt,isSandbox:false,message:'Pedido aguardando pagamento no checkout seguro do Mercado Pago.'};
  }
  const document = input.customerDocument.replace(/\D/g,'');
  const names = input.customerName.trim().split(/\s+/);
  const response = await fetch('https://api.mercadopago.com/v1/payments', {method:'POST',headers,signal:AbortSignal.timeout(15000),body:JSON.stringify({
    transaction_amount:amount,description:'Pedido '+input.orderNumber+' - Depósito Construir',
    payment_method_id:input.method==='pix'?'pix':'bolbradesco',external_reference:input.orderNumber,notification_url:notificationUrl,
    ...(expiresAt?{date_of_expiration:expiresAt}:{}),
    payer:{email:input.customerEmail,first_name:names[0],last_name:names.slice(1).join(' '),identification:{type:document.length===14?'CNPJ':'CPF',number:document}}
  })});
  if(!response.ok) throw new Error('Gateway não conseguiu emitir a cobrança. Tente novamente.');
  const data = await response.json() as {id?:number|string;status?:string;live_mode?:boolean;point_of_interaction?:{transaction_data?:{qr_code?:string}};transaction_details?:{external_resource_url?:string}};
  const code = input.method==='pix'?data.point_of_interaction?.transaction_data?.qr_code:data.transaction_details?.external_resource_url;
  if(!data.id || data.live_mode!==true || !code || !['pending','in_process','approved'].includes(String(data.status)) || (input.method==='boleto'&&!isMercadoPagoCheckoutUrl(code))) throw new Error('Gateway não retornou uma cobrança válida. Nenhum código fictício será exibido.');
  return {provider:'mercadopago',txId:String(data.id),paymentCode:code,expiresAt,isSandbox:false,message:'Cobrança emitida pelo Mercado Pago; aguardando confirmação.'};
}
function isMercadoPagoCheckoutUrl(value:string):boolean {
  try {const u=new URL(value);return u.protocol==='https:' && ['mercadopago.com','mercadopago.com.br','mercadolibre.com','mercadolivre.com.br'].some(d=>u.hostname===d||u.hostname.endsWith('.'+d));}catch{return false}
}
export function verifyMercadoPagoWebhook(signature:string,requestId:string,dataId:string):boolean {
  const secret=process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if(!secret||!requestId||!/^\d+$/.test(dataId))return false;
  const parts=Object.fromEntries(signature.split(',').map(p=>p.trim().split('=')));
  if(!/^\d+$/.test(parts.ts||'')||! /^[a-f0-9]{64}$/i.test(parts.v1||''))return false;
  const expected=crypto.createHmac('sha256',secret).update('id:'+dataId+';request-id:'+requestId+';ts:'+parts.ts+';').digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(parts.v1,'hex'));
}
export async function getMercadoPagoPayment(id:string){
  const {token}=productionConfig();
  const res=await fetch('https://api.mercadopago.com/v1/payments/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw new Error('Não foi possível verificar pagamento no gateway.');
  return await res.json() as {id:number|string;external_reference?:string;status?:string;currency_id?:string;transaction_amount?:number;payment_method_id?:string;payment_type_id?:string;live_mode?:boolean;installments?:number};
}

export function verifyWebhookSignature(signatureHeader: string | undefined, rawBody: string): boolean {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return false;
  }
  if (!signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = signatureHeader.replace(/^sha256=/i, '').trim();
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}
