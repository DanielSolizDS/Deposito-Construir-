import { db } from '../db.ts';

export type FiscalDocType = 'NFC-e' | 'NF-e' | 'CUPOM_NAO_FISCAL';
export type FiscalDocStatus =
  | 'nao_fiscal'
  | 'rascunho'
  | 'pendente_integracao'
  | 'autorizada'
  | 'rejeitada'
  | 'cancelada'
  | 'contingencia';

export interface FiscalConfigStatus {
  configured: boolean;
  provider: 'focus_nfe' | 'manual_nao_fiscal';
  environment: 'homologacao' | 'producao';
  cnpjConfigured: boolean;
}

export function getFiscalConfigStatus(): FiscalConfigStatus {
  const token = process.env.FOCUS_NFE_TOKEN?.trim();
  const env = process.env.FOCUS_NFE_ENV === 'producao' ? 'producao' : 'homologacao';
  const settingsRow = db.prepare("SELECT value_json FROM settings WHERE key = 'company'").get() as
    | { value_json: string }
    | undefined;
  let cnpjConfigured = false;
  if (settingsRow) {
    try {
      const parsed = JSON.parse(settingsRow.value_json) as { cnpj?: string };
      cnpjConfigured = Boolean(parsed.cnpj && parsed.cnpj.replace(/\D/g, '').length === 14);
    } catch {
      cnpjConfigured = false;
    }
  }

  return {
    configured: Boolean(token),
    provider: token ? 'focus_nfe' : 'manual_nao_fiscal',
    environment: env,
    cnpjConfigured,
  };
}

export interface EmitFiscalInput {
  refType: 'order' | 'pdv_sale';
  refId: number;
  docType: FiscalDocType;
  customerName: string;
  customerDocument?: string;
  totalCents: number;
  items: Array<{
    sku: string;
    name: string;
    ncm?: string;
    cfop?: string;
    csosn?: string;
    unit: string;
    qty: number;
    unitPriceCents: number;
    totalCents: number;
  }>;
}

function buildXmlPreview(input: EmitFiscalInput, docNumber: string, series: string, environment: string, isOfficial: boolean): string {
  const escapedCustomer = input.customerName.replace(/[<>&"]/g, '');
  const itemsXml = input.items
    .map(
      (it, idx) =>
        `    <det nItem="${idx + 1}"><prod><cProd>${it.sku}</cProd><xProd>${it.name.replace(/[<>&"]/g, '')}</xProd><NCM>${
          it.ncm || '68109900'
        }</NCM><CFOP>${it.cfop || '5102'}</CFOP><uCom>${it.unit}</uCom><qCom>${it.qty.toFixed(2)}</qCom><vUnCom>${(
          it.unitPriceCents / 100
        ).toFixed(2)}</vUnCom><vProd>${(it.totalCents / 100).toFixed(2)}</vProd></prod></det>`
    )
    .join('\n');

  return [
    `<!-- ${isOfficial ? 'PRÉVIA ESTRUTURAL FISCAL' : 'DOCUMENTO SEM VALIDADE FISCAL SEFAZ - CREDENCIAL FOCUS_NFE_TOKEN AUSENTE'} -->`,
    `<NFeEnv ambiente="${environment}" tipo="${input.docType}" serie="${series}" numero="${docNumber}">`,
    `  <dest><xNome>${escapedCustomer}</xNome><doc>${input.customerDocument || 'NAO_INFORMADO'}</doc></dest>`,
    `  <itens>`,
    itemsXml,
    `  </itens>`,
    `  <total><vNF>${(input.totalCents / 100).toFixed(2)}</vNF></total>`,
    `</NFeEnv>`,
  ].join('\n');
}

export async function emitFiscalDocument(input: EmitFiscalInput): Promise<{
  id: number;
  docType: FiscalDocType;
  status: FiscalDocStatus;
  number: string;
  series: string;
  accessKey: string;
  errorMessage: string;
}> {
  const cfg = getFiscalConfigStatus();
  const nextSeqRow = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM fiscal_documents').get() as { next_id: number };
  const docNumber = String(nextSeqRow.next_id).padStart(6, '0');
  const series = input.docType === 'NFC-e' ? '001' : input.docType === 'NF-e' ? '002' : '000';

  if (input.docType === 'CUPOM_NAO_FISCAL') {
    const res = db
      .prepare(
        `INSERT INTO fiscal_documents (ref_type, ref_id, doc_type, series, number, access_key, status, provider, total_cents, xml_preview, error_message)
         VALUES (?, ?, ?, ?, ?, '', 'nao_fiscal', 'manual_nao_fiscal', ?, '', 'Comprovante interno sem validade fiscal.')`
      )
      .run(input.refType, input.refId, input.docType, series, docNumber, input.totalCents);
    return {
      id: Number(res.lastInsertRowid),
      docType: input.docType,
      status: 'nao_fiscal',
      number: docNumber,
      series,
      accessKey: '',
      errorMessage: 'Comprovante interno sem validade fiscal.',
    };
  }

  const xmlPreview = buildXmlPreview(input, docNumber, series, cfg.environment, cfg.configured);
  const token = process.env.FOCUS_NFE_TOKEN?.trim();

  if (token) {
    const baseUrl =
      cfg.environment === 'producao' ? 'https://api.focusnfe.com.br/v2' : 'https://homologacao.focusnfe.com.br/v2';
    const endpoint = input.docType === 'NFC-e' ? 'nfce' : 'nfe';
    const refCode = `${input.refType}-${input.refId}-${docNumber}`;

    try {
      const response = await fetch(`${baseUrl}/${endpoint}?ref=${encodeURIComponent(refCode)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${Buffer.from(`${token}:`).toString('base64')}`,
        },
        body: JSON.stringify({
          natureza_operacao: 'Venda de mercadoria adquirida ou recebida de terceiros',
          forma_pagamento: '0',
          tipo_documento: '1',
          finalidade_emissao: '1',
          consumidor_final: '1',
          presenca_comprador: input.docType === 'NFC-e' ? '1' : '2',
          nome_destinatario: input.customerName,
          cpf_destinatario:
            input.customerDocument && input.customerDocument.replace(/\D/g, '').length === 11
              ? input.customerDocument.replace(/\D/g, '')
              : undefined,
          cnpj_destinatario:
            input.customerDocument && input.customerDocument.replace(/\D/g, '').length === 14
              ? input.customerDocument.replace(/\D/g, '')
              : undefined,
          items: input.items.map((it, idx) => ({
            numero_item: idx + 1,
            codigo_produto: it.sku,
            descricao: it.name,
            cfop: it.cfop || '5102',
            codigo_ncm: it.ncm || '68109900',
            icms_origem: '0',
            icms_situacao_tributaria: it.csosn || '102',
            unidade_comercial: it.unit,
            quantidade_comercial: it.qty,
            valor_unitario_comercial: (it.unitPriceCents / 100).toFixed(2),
            valor_bruto: (it.totalCents / 100).toFixed(2),
          })),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        status?: string;
        chave_nfe?: string;
        mensagem_sefaz?: string;
        mensagem?: string;
      };
      const mappedStatus: FiscalDocStatus =
        payload.status === 'autorizado'
          ? 'autorizada'
          : payload.status === 'erro_autorizacao' || !response.ok
            ? 'rejeitada'
            : 'pendente_integracao';
      const msg = payload.mensagem_sefaz || payload.mensagem || (response.ok ? 'Transmitida ao provedor fiscal.' : 'Erro na transmissão fiscal.');

      const ins = db
        .prepare(
          `INSERT INTO fiscal_documents (ref_type, ref_id, doc_type, series, number, access_key, status, provider, total_cents, xml_preview, error_message)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'focus_nfe', ?, ?, ?)`
        )
        .run(input.refType, input.refId, input.docType, series, docNumber, payload.chave_nfe || '', mappedStatus, input.totalCents, xmlPreview, msg);

      return {
        id: Number(ins.lastInsertRowid),
        docType: input.docType,
        status: mappedStatus,
        number: docNumber,
        series,
        accessKey: payload.chave_nfe || '',
        errorMessage: msg,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha de comunicação com SEFAZ/Focus NFe.';
      const ins = db
        .prepare(
          `INSERT INTO fiscal_documents (ref_type, ref_id, doc_type, series, number, access_key, status, provider, total_cents, xml_preview, error_message)
           VALUES (?, ?, ?, ?, ?, '', 'contingencia', 'focus_nfe', ?, ?, ?)`
        )
        .run(input.refType, input.refId, input.docType, series, docNumber, input.totalCents, xmlPreview, msg);
      return {
        id: Number(ins.lastInsertRowid),
        docType: input.docType,
        status: 'contingencia',
        number: docNumber,
        series,
        accessKey: '',
        errorMessage: msg,
      };
    }
  }

  const pendingMsg =
    'Pré-emissão registrada sem validade fiscal SEFAZ. Configure FOCUS_NFE_TOKEN e certificado digital A1 para autorização real.';
  const ins = db
    .prepare(
      `INSERT INTO fiscal_documents (ref_type, ref_id, doc_type, series, number, access_key, status, provider, total_cents, xml_preview, error_message)
       VALUES (?, ?, ?, ?, ?, '', 'pendente_integracao', 'manual_nao_fiscal', ?, ?, ?)`
    )
    .run(input.refType, input.refId, input.docType, series, docNumber, input.totalCents, xmlPreview, pendingMsg);

  return {
    id: Number(ins.lastInsertRowid),
    docType: input.docType,
    status: 'pendente_integracao',
    number: docNumber,
    series,
    accessKey: '',
    errorMessage: pendingMsg,
  };
}
