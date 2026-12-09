import { db } from '../db.ts';

export interface NotificationStatus {
  emailConfigured: boolean;
  whatsappConfigured: boolean;
  providerEmail: string;
}

export function getNotificationConfigStatus(): NotificationStatus {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSmtp = Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim());
  const hasWhatsapp = Boolean(process.env.WHATSAPP_API_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());

  return {
    emailConfigured: hasResend || hasSmtp,
    whatsappConfigured: hasWhatsapp,
    providerEmail: hasResend ? 'resend' : hasSmtp ? 'smtp' : 'none',
  };
}

export async function dispatchNotification(params: {
  channel: 'email' | 'whatsapp';
  recipient: string;
  subject: string;
  body: string;
}): Promise<{ id: number; status: 'enviado' | 'pendente_configuracao' | 'erro'; detail: string }> {
  const statusInfo = getNotificationConfigStatus();
  let deliveryStatus: 'enviado' | 'pendente_configuracao' | 'erro' = 'pendente_configuracao';
  let detail = 'Canal não configurado no servidor. Mensagem registrada na fila de saída.';

  if (params.channel === 'email' && process.env.RESEND_API_KEY?.trim()) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
        },
        body: JSON.stringify({
          from: process.env.SMTP_FROM || 'Depósito Construir <no-reply@depositoconstruir.com.br>',
          to: [params.recipient],
          subject: params.subject,
          text: params.body,
        }),
      });
      if (res.ok) {
        deliveryStatus = 'enviado';
        detail = 'E-mail enviado via Resend.';
      } else {
        deliveryStatus = 'erro';
        detail = `Falha no envio via Resend (${res.status}).`;
      }
    } catch (err) {
      deliveryStatus = 'erro';
      detail = err instanceof Error ? err.message : 'Erro ao conectar com Resend.';
    }
  } else if (params.channel === 'whatsapp' && statusInfo.whatsappConfigured) {
    try {
      const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
      const digits = params.recipient.replace(/\D/g, '');
      const formattedPhone = digits.startsWith('55') ? digits : `55${digits}`;
      const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN?.trim()}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: formattedPhone,
          type: 'text',
          text: { body: `${params.subject}\n\n${params.body}` },
        }),
      });
      if (res.ok) {
        deliveryStatus = 'enviado';
        detail = 'Mensagem enviada via WhatsApp Cloud API.';
      } else {
        deliveryStatus = 'erro';
        detail = `Falha no envio WhatsApp (${res.status}).`;
      }
    } catch (err) {
      deliveryStatus = 'erro';
      detail = err instanceof Error ? err.message : 'Erro ao conectar com WhatsApp Cloud API.';
    }
  } else if (params.channel === 'email' && process.env.SMTP_HOST?.trim()) {
    // Registro explícito quando somente variáveis SMTP genéricas existem sem transporte SMTP externo instalado
    deliveryStatus = 'pendente_configuracao';
    detail = 'Variáveis SMTP detectadas. Configure RESEND_API_KEY ou transporte SMTP dedicado para disparo automático.';
  }

  const ins = db
    .prepare(
      `INSERT INTO notification_logs (channel, recipient, subject, body, status, provider_response)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(params.channel, params.recipient, params.subject, params.body, deliveryStatus, detail);

  return {
    id: Number(ins.lastInsertRowid),
    status: deliveryStatus,
    detail,
  };
}
