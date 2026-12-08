import React, { useEffect, useState } from 'react';
import { Check, DollarSign, Download, MessageCircle, Plus, Printer, XCircle } from 'lucide-react';
import type { Customer, Order } from '../../types.ts';
import { apiFetch } from '../../utils/api.ts';
import { buildWhatsAppLink, formatBRL, formatDateBR, formatDateTimeBR, formatQtyBR, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '../../utils/format.ts';
import { downloadPrintPdf, triggerPrint, type PrintableDoc } from '../../utils/print.ts';
import { formatCpfCnpjInput, formatPhoneInput } from '../../utils/validators.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { EmptyState, ErrorState, Modal, SkeletonTable } from '../../components/UI.tsx';

export function AdminOrdersView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [printNotice, setPrintNotice] = useState('');
  const [fiscalFeedback, setFiscalFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const buildOrderRomaneioDoc = (ord: Order): PrintableDoc => ({
    filename: `romaneio-${ord.order_number}.pdf`,
    title: `Romaneio Pedido ${ord.order_number}`,
    pageSize: 'a4',
    lines: [
      { kind: 'title', text: 'DEPÓSITO CONSTRUIR — ROMANEIO DE PEDIDO' },
      { kind: 'subtitle', text: 'Da fundação ao acabamento · Av. Brasil, 1450 - São Paulo/SP', muted: true },
      { kind: 'divider' },
      { kind: 'kv', left: `Pedido: ${ord.order_number}`, right: `Data: ${formatDateTimeBR(ord.created_at)}`, bold: true },
      { kind: 'kv', left: `Status: ${ORDER_STATUS_LABELS[ord.status] || ord.status}`, right: `Pagamento: ${PAYMENT_METHOD_LABELS[ord.payment_method] || ord.payment_method}` },
      { kind: 'divider' },
      { kind: 'heading', text: 'DADOS DO CLIENTE E ENTREGA' },
      { kind: 'text', text: `Cliente: ${ord.customer_name} · Doc: ${ord.customer_document} · Tel: ${ord.customer_phone}` },
      {
        kind: 'text',
        text:
          ord.delivery_type === 'retirada'
            ? 'Modalidade: Retirada na Loja'
            : `Entrega: ${ord.address?.street || ''}, ${ord.address?.number || ''} ${ord.address?.complement ? `- ${ord.address.complement}` : ''} - ${ord.address?.neighborhood || ''}, ${ord.address?.city || ''}/${ord.address?.state || ''} (CEP ${ord.address?.cep || ''})`,
      },
      { kind: 'divider' },
      { kind: 'heading', text: 'ITENS PARA SEPARAÇÃO' },
      { kind: 'row3', left: 'Produto / SKU', mid: 'Quantidade', right: 'Valor', bold: true, muted: true },
      ...ord.items.map((it) => ({
        kind: 'row3' as const,
        left: `${it.product_name} (${it.sku})`,
        mid: `${formatQtyBR(it.qty)} ${it.unit}`,
        right: formatBRL(it.total_cents),
      })),
      { kind: 'divider' },
      { kind: 'kv', left: 'Subtotal:', right: formatBRL(ord.subtotal_cents) },
      ...(ord.discount_cents > 0 ? [{ kind: 'kv' as const, left: 'Desconto:', right: `- ${formatBRL(ord.discount_cents)}` }] : []),
      { kind: 'kv', left: 'Frete:', right: formatBRL(ord.shipping_cents) },
      { kind: 'total', left: 'TOTAL DO PEDIDO:', right: formatBRL(ord.total_cents), accent: 'primary' },
      { kind: 'spacer' },
      { kind: 'spacer' },
      { kind: 'divider' },
      { kind: 'subtitle', text: 'Conferido por: ___________________________     Recebido em ___/___/_____ por: ___________________________', muted: true },
    ],
  });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ orders: Order[] }>(`/api/admin/orders${statusFilter ? `?status=${statusFilter}` : ''}`);
      setOrders(res.orders);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar pedidos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const updateStatus = async (id: number, status: string) => {
    await apiFetch(`/api/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setSelected(null);
    setFiscalFeedback('');
    load();
  };

  const emitOrderFiscal = async (ord: Order) => {
    try {
      const res = await apiFetch<{ document: { number: string; status: string; provider: string; error_message?: string } }>('/api/admin/fiscal/emit', {
        method: 'POST',
        body: JSON.stringify({ ref_type: 'order', ref_id: ord.id, doc_type: 'NF-e' }),
      });
      setFiscalFeedback(
        `NF-e #${res.document.number} (${res.document.status}): ${res.document.error_message || 'Documento registrado com sucesso.'}`
      );
      load();
    } catch (e) {
      setFiscalFeedback(e instanceof Error ? e.message : 'Erro ao solicitar NF-e.');
    }
  };

  const cancelOrder = async (id: number) => {
    await apiFetch(`/api/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: 'Cancelado pelo painel administrativo' }) });
    setSelected(null);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Pedidos da Loja Virtual</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Separação, romaneio, atualização de status e estorno automático de estoque</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs font-medium"
        >
          <option value="">Todos os Status</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <SkeletonTable />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : orders.length === 0 ? (
        <EmptyState title="Nenhum pedido nesta fila" description="Altere o filtro para visualizar outros pedidos." />
      ) : (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
                <th className="py-3 px-4">Pedido</th>
                <th className="py-3 px-3">Cliente</th>
                <th className="py-3 px-3">Entrega</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-[var(--cor-fundo)]/60">
                  <td className="py-3 px-4">
                    <div className="font-mono-num font-bold text-[var(--cor-primaria)]">{o.order_number}</div>
                    <div className="text-[11px] text-[var(--cor-texto-suave)]">{formatDateTimeBR(o.created_at)}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold">{o.customer_name}</div>
                    <div className="text-[11px] text-[var(--cor-texto-suave)]">{o.customer_phone}</div>
                  </td>
                  <td className="py-3 px-3 capitalize">{o.delivery_type}</td>
                  <td className="py-3 px-3 font-semibold">
                    <div>{ORDER_STATUS_LABELS[o.status] || o.status}</div>
                    {o.fiscal_status && o.fiscal_status !== 'nao_emitida' && (
                      <div className="text-[10px] text-[var(--cor-texto-suave)] uppercase">Fiscal: {o.fiscal_status.replace('_', ' ')}</div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums">{formatBRL(o.total_cents)}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setFiscalFeedback('');
                        setPrintNotice('');
                        setSelected(o);
                      }}
                      className="h-8 px-3 rounded-[6px] bg-[var(--cor-grafite)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Gerenciar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          setPrintNotice('');
          setFiscalFeedback('');
        }}
        title={selected ? `Pedido ${selected.order_number}` : ''}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-[8px] bg-[var(--cor-fundo)]">
              <div>
                <div className="font-bold">{selected.customer_name}</div>
                <div>{selected.customer_document} · {selected.customer_phone}</div>
                <div className="text-[11px] text-[var(--cor-texto-suave)] mt-0.5">
                  Fiscal: <strong className="uppercase">{(selected.fiscal_status || 'nao_emitida').replace('_', ' ')}</strong>
                </div>
              </div>
              <div className="sm:text-right">
                <div className="font-bold text-[var(--cor-primaria)]">{ORDER_STATUS_LABELS[selected.status]}</div>
                <div>{selected.delivery_type === 'retirada' ? 'Retirar na Loja' : `${selected.address?.street || ''}, ${selected.address?.number || ''} - ${selected.address?.city || ''}`}</div>
              </div>
            </div>

            <div className="border border-[var(--cor-borda)] rounded-[8px] divide-y divide-[var(--cor-borda)]">
              {selected.items.map((it) => (
                <div key={it.id} className="p-2.5 flex justify-between">
                  <span>{formatQtyBR(it.qty)} {it.unit} × {it.product_name} (SKU {it.sku})</span>
                  <span className="font-bold tabular-nums">{formatBRL(it.total_cents)}</span>
                </div>
              ))}
            </div>

            {printNotice && (
              <div className="p-2.5 rounded-[8px] bg-[var(--cor-primaria-suave)] border border-[var(--cor-primaria)]/30 text-[11px] font-medium text-[var(--cor-texto)] no-print">
                {printNotice}
              </div>
            )}
            {fiscalFeedback && (
              <div className="p-2.5 rounded-[8px] bg-[var(--cor-fundo)] border border-[var(--cor-borda)] text-[11px] font-medium text-[var(--cor-texto)] no-print">
                {fiscalFeedback}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 no-print">
              {selected.status === 'aguardando_pagamento' && (
                <button type="button" onClick={() => updateStatus(selected.id, 'pago')} className="h-9 px-3 rounded bg-[var(--cor-sucesso)] text-white font-semibold cursor-pointer">
                  Confirmar Pagamento Manual
                </button>
              )}
              {selected.status !== 'cancelado' && selected.status !== 'entregue' && (
                <>
                  <button type="button" onClick={() => updateStatus(selected.id, 'em_separacao')} className="h-9 px-3 rounded bg-[var(--cor-grafite)] text-white font-semibold cursor-pointer">
                    Em Separação
                  </button>
                  <button type="button" onClick={() => updateStatus(selected.id, selected.delivery_type === 'retirada' ? 'pronto_retirada' : 'enviado')} className="h-9 px-3 rounded bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">
                    {selected.delivery_type === 'retirada' ? 'Pronto p/ Retirada' : 'Enviar p/ Entrega'}
                  </button>
                  <button type="button" onClick={() => updateStatus(selected.id, 'entregue')} className="h-9 px-3 rounded bg-[var(--cor-sucesso)] text-white font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <Check className="w-3.5 h-3.5" /> Marcar Entregue
                  </button>
                  <button type="button" onClick={() => cancelOrder(selected.id)} className="h-9 px-3 rounded border border-[var(--cor-erro)] text-[var(--cor-erro)] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <XCircle className="w-3.5 h-3.5" /> Cancelar e Estornar
                  </button>
                </>
              )}
              {selected.status !== 'cancelado' && (
                <button type="button" onClick={() => emitOrderFiscal(selected)} className="h-9 px-3 rounded border border-[var(--cor-primaria)] bg-white text-[var(--cor-primaria)] font-semibold cursor-pointer">
                  Emitir NF-e
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const res = triggerPrint(buildOrderRomaneioDoc(selected));
                  setPrintNotice(
                    res.method === 'pdf_fallback'
                      ? `Impressão direta bloqueada neste painel — baixamos o romaneio "${res.filename}" em PDF.`
                      : ''
                  );
                }}
                className="h-9 px-3 rounded border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Imprimir Romaneio
              </button>
              <button
                type="button"
                onClick={() => {
                  const fname = downloadPrintPdf(buildOrderRomaneioDoc(selected));
                  setPrintNotice(`Romaneio "${fname}" baixado em PDF.`);
                }}
                className="h-9 px-3 rounded border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> PDF
              </button>
              <a
                href={buildWhatsAppLink(
                  selected.customer_phone,
                  `Olá ${selected.customer_name}! Seu pedido ${selected.order_number} no Depósito Construir está com o status: ${ORDER_STATUS_LABELS[selected.status]}.`
                )}
                target="_blank"
                rel="noreferrer"
                className="h-9 px-3 rounded bg-[#22A559] text-white font-semibold inline-flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Notificar Cliente
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminCustomersView({ globalSearch }: { globalSearch: string }) {
  const { hasRole } = useAuth();
  const canReceive = hasRole('proprietario', 'admin', 'gerente', 'financeiro', 'caixa');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [payModal, setPayModal] = useState<Customer | null>(null);
  const [payReais, setPayReais] = useState('');
  const [payMethod, setPayMethod] = useState('dinheiro');

  // Form cliente
  const [type, setType] = useState<'PF' | 'PJ'>('PF');
  const [name, setName] = useState('');
  const [doc, setDoc] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [limitReais, setLimitReais] = useState('1500.00');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ customers: Customer[] }>('/api/admin/customers');
      setCustomers(res.customers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = customers.filter((c) => {
    const q = globalSearch.toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.document.includes(q);
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/customers', {
      method: 'POST',
      body: JSON.stringify({
        type,
        name,
        document: doc,
        phone,
        email,
        credit_limit_cents: Math.round((Number(limitReais.replace(',', '.')) || 0) * 100),
      }),
    });
    setModalOpen(false);
    load();
  };

  const handlePayDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    await apiFetch(`/api/admin/customers/${payModal.id}/pay-debt`, {
      method: 'POST',
      body: JSON.stringify({
        amount_cents: Math.round((Number(payReais.replace(',', '.')) || 0) * 100),
        payment_method: payMethod,
      }),
    });
    setPayModal(null);
    load();
  };

  if (loading) return <SkeletonTable />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Clientes e Conta Corrente (Fiado)</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Controle de limite de crédito, recebimento de débitos e cadastro PF/PJ</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Novo Cliente
        </button>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
              <th className="py-3 px-4">Nome / Documento</th>
              <th className="py-3 px-3">Contato</th>
              <th className="py-3 px-3">Nascimento</th>
              <th className="py-3 px-3 text-right">Limite Fiado</th>
              <th className="py-3 px-3 text-right">Saldo Devedor</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cor-borda)]">
            {filtered.map((c) => (
              <tr key={c.id} className="hover:bg-[var(--cor-fundo)]/60">
                <td className="py-3 px-4">
                  <div className="font-semibold">{c.name} <span className="text-[var(--cor-texto-suave)]">({c.type})</span></div>
                  <div className="text-[11px] font-mono-num text-[var(--cor-texto-suave)]">{c.document}</div>
                </td>
                <td className="py-3 px-3">
                  <div>{c.phone}</div>
                  <div className="text-[11px] text-[var(--cor-texto-suave)]">{c.email}</div>
                </td>
                <td className="py-3 px-3 tabular-nums">{formatDateBR(c.birth_date)}</td>
                <td className="py-3 px-3 text-right tabular-nums">{formatBRL(c.credit_limit_cents)}</td>
                <td className={`py-3 px-3 text-right tabular-nums font-bold ${c.debt_balance_cents > 0 ? 'text-[var(--cor-erro)]' : 'text-[var(--cor-sucesso)]'}`}>
                  {formatBRL(c.debt_balance_cents)}
                </td>
                <td className="py-3 px-4 text-right">
                  {canReceive && c.debt_balance_cents > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayModal(c);
                        setPayReais((c.debt_balance_cents / 100).toFixed(2));
                      }}
                      className="h-8 px-3 rounded-[6px] bg-[var(--cor-sucesso)] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <DollarSign className="w-3.5 h-3.5" /> Receber
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Cadastrar Cliente">
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="flex gap-2">
            <button type="button" onClick={() => setType('PF')} className={`flex-1 h-9 rounded border font-semibold ${type === 'PF' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-texto)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>Pessoa Física</button>
            <button type="button" onClick={() => setType('PJ')} className={`flex-1 h-9 rounded border font-semibold ${type === 'PJ' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-texto)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>Empresa (PJ)</button>
          </div>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome / Razão Social" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <input required value={doc} onChange={(e) => setDoc(formatCpfCnpjInput(e.target.value))} placeholder="CPF ou CNPJ" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
          <input required value={phone} onChange={(e) => setPhone(formatPhoneInput(e.target.value))} placeholder="Telefone / WhatsApp" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <div>
            <label className="block font-semibold mb-1">Limite de Crédito Fiado (R$)</label>
            <input value={limitReais} onChange={(e) => setLimitReais(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold cursor-pointer">Cancelar</button>
            <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Salvar</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title={`Receber Débito — ${payModal?.name || ''}`}>
        {payModal && (
          <form onSubmit={handlePayDebt} className="space-y-3 text-xs">
            <div className="p-3 rounded bg-[var(--cor-fundo)]">
              Saldo devedor atual: <strong className="text-[var(--cor-erro)] tabular-nums">{formatBRL(payModal.debt_balance_cents)}</strong>
            </div>
            <div>
              <label className="block font-semibold mb-1">Valor a Receber (R$)</label>
              <input required value={payReais} onChange={(e) => setPayReais(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Forma de Recebimento</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
                <option value="dinheiro">Dinheiro (entra no caixa aberto)</option>
                <option value="pix">PIX</option>
                <option value="debito">Cartão de Débito</option>
                <option value="credito">Cartão de Crédito</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayModal(null)} className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold cursor-pointer">Cancelar</button>
              <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-sucesso)] text-white font-semibold cursor-pointer">Confirmar Baixa</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
