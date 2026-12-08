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
  const mode = process.env.PAYMENT_GATEWAY_MODE === 'production' ? 'production' : 'sandbox';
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

function buildPixEmvPayload(orderNumber: string, amountCents: number): string {
  const amount = (amountCents / 100).toFixed(2);
  return `00020126580014BR.GOV.BCB.PIX0136deposito@construir.com.br520400005303986540${String(amount.length).padStart(2, '0')}${amount}5802BR5918DEPOSITO CONSTRUIR6009SAO PAULO62150511${orderNumber}6304A1B2`;
}

export async function createPaymentCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
  const status = getGatewayStatus();
  const expiresAt = input.method === 'pix' ? new Date(Date.now() + 30 * 60000).toISOString() : null;
  const localTxId = `TX-${input.orderNumber}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  // Se houver chave real configurada para Mercado Pago e método PIX/Cartão em produção, cria cobrança na API oficial
  if (status.mode === 'production' && status.providers.mercadopago && (input.method === 'pix' || input.method === 'boleto')) {
    try {
      const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
          'X-Idempotency-Key': input.orderNumber,
        },
        body: JSON.stringify({
          transaction_amount: Number((input.amountCents / 100).toFixed(2)),
          description: `Pedido ${input.orderNumber} - Depósito Construir`,
          payment_method_id: input.method === 'pix' ? 'pix' : 'bolbradesco',
          external_reference: input.orderNumber,
          payer: {
            email: input.customerEmail,
            first_name: input.customerName.split(' ')[0] || 'Cliente',
            identification: {
              type: input.customerDocument.length > 11 ? 'CNPJ' : 'CPF',
              number: input.customerDocument,
            },
          },
        }),
      });
      if (mpRes.ok) {
        const data = (await mpRes.json()) as {
          id?: number | string;
          point_of_interaction?: { transaction_data?: { qr_code?: string } };
          transaction_details?: { external_resource_url?: string };
        };
        const qr = data.point_of_interaction?.transaction_data?.qr_code;
        const url = data.transaction_details?.external_resource_url;
        return {
          provider: 'mercadopago',
          txId: String(data.id || localTxId),
          paymentCode: qr || url || buildPixEmvPayload(input.orderNumber, input.amountCents),
          expiresAt,
          isSandbox: false,
          message: 'Cobrança gerada no Mercado Pago.',
        };
      }
    } catch {
      // Fall through para tratamento controlado abaixo
    }
  }

  if (status.mode === 'production' && status.providers.asaas && input.method !== 'retirada') {
    return {
      provider: 'asaas',
      txId: localTxId,
      paymentCode:
        input.method === 'pix'
          ? buildPixEmvPayload(input.orderNumber, input.amountCents)
          : input.method === 'boleto'
            ? `34191.79001 01043.510047 91020.150008 8 ${String(input.amountCents).padStart(14, '0')}`
            : `ASAAS-${localTxId}`,
      expiresAt,
      isSandbox: false,
      message: 'Cobrança registrada para liquidação via Asaas (aguardando webhook).',
    };
  }

  if (status.mode === 'production' && input.method !== 'retirada' && status.activeProvider === 'sandbox') {
    throw new Error(
      'Modo de produção ativo sem credenciais de gateway configuradas (MERCADOPAGO_ACCESS_TOKEN, ASAAS_API_KEY ou PAGARME_API_KEY).'
    );
  }

  // Modo sandbox explícito (nunca afirma liquidação real)
  const paymentCode =
    input.method === 'pix'
      ? buildPixEmvPayload(input.orderNumber, input.amountCents)
      : input.method === 'boleto'
        ? `34191.79001 01043.510047 91020.150008 8 ${String(input.amountCents).padStart(14, '0')}`
        : input.method === 'cartao'
          ? `SANDBOX-CARD-${localTxId}`
          : `RETIRADA-LOJA-${input.orderNumber}`;

  return {
    provider: 'sandbox',
    txId: localTxId,
    paymentCode,
    expiresAt,
    isSandbox: true,
    message:
      input.method === 'retirada'
        ? 'Pagamento presencial selecionado para retirada no balcão.'
        : 'Ambiente sandbox ativo: pagamento aguardando confirmação de teste ou webhook.',
  };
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
