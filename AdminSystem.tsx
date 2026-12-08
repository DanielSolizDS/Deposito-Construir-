import React, { useEffect, useState } from 'react';
import { Download, Paperclip, Plus, Printer, Shield, Trash2, Upload } from 'lucide-react';
import type { Banner, ContactMessage, FiscalDocument } from '../../types.ts';
import { apiFetch, getAuthToken } from '../../utils/api.ts';
import { exportToCSV, formatBRL, formatDateBR, formatDateTimeBR } from '../../utils/format.ts';
import { triggerPrint, type PrintableDoc } from '../../utils/print.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { Modal, SkeletonTable } from '../../components/UI.tsx';

export function AdminMarketingView() {
  const [data, setData] = useState<{
    coupons: Array<{ id: number; code: string; type: string; value: number; min_order_cents: number; used_count: number; max_uses: number; active: number }>;
    banners?: Banner[];
    quotes: Array<{ id: number; customer_name: string; phone: string; items_text: string; message: string; attachment_name?: string | null; status: string; created_at: string }>;
    messages?: ContactMessage[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [couponModal, setCouponModal] = useState(false);
  const [bannerModal, setBannerModal] = useState(false);

  const [code, setCode] = useState('');
  const [cType, setCType] = useState<'percent' | 'fixed'>('percent');
  const [cVal, setCVal] = useState('10');
  const [cMin, setCMin] = useState('100');

  const [bTitle, setBTitle] = useState('');
  const [bSub, setBSub] = useState('');
  const [bCta, setBCta] = useState('Ver Ofertas');
  const [bLink, setBLink] = useState('/catalogo');
  const [bImg, setBImg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<NonNullable<typeof data>>('/api/admin/marketing');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code,
        type: cType,
        value: cType === 'fixed' ? Number(cVal) * 100 : Number(cVal),
        min_order_cents: Number(cMin) * 100,
      }),
    });
    setCouponModal(false);
    setCode('');
    load();
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/banners', {
      method: 'POST',
      body: JSON.stringify({
        title: bTitle,
        subtitle: bSub,
        cta_text: bCta,
        cta_link: bLink,
        image_url: bImg,
      }),
    });
    setBannerModal(false);
    setBTitle('');
    setBSub('');
    setBImg('');
    load();
  };

  const handleDownloadQuoteAttachment = async (quoteId: number, filename: string) => {
    const token = getAuthToken();
    const res = await fetch(`/api/admin/quotes/${quoteId}/attachment`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `anexo-orcamento-${quoteId}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  if (loading || !data) return <SkeletonTable />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Marketing, Banners, Cupons, Orçamentos e Mensagens</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Gerencie banners promocionais, cupons, orçamentos com anexo e mensagens de contato</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setBannerModal(true)} className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
            <Plus className="w-4 h-4" /> Novo Banner
          </button>
          <button type="button" onClick={() => setCouponModal(true)} className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
            <Plus className="w-4 h-4" /> Novo Cupom
          </button>
        </div>
      </div>

      {/* Banners */}
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-4 sm:p-5">
        <h2 className="text-sm font-bold mb-3">Banners da Loja ({(data.banners || []).length})</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {(data.banners || []).map((b) => (
            <div key={b.id} className="p-3 rounded-[8px] border border-[var(--cor-borda)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold truncate">{b.title}</div>
                <div className="text-[var(--cor-texto-suave)] truncate">{b.subtitle}</div>
                <div className="text-[11px] font-mono-num text-[var(--cor-primaria)]">{b.cta_text} → {b.cta_link}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/banners/${b.id}/toggle`, { method: 'PATCH' });
                    load();
                  }}
                  className={`px-2 py-1 rounded font-semibold cursor-pointer ${b.active ? 'bg-[var(--cor-sucesso)]/15 text-[var(--cor-sucesso)]' : 'bg-[var(--cor-fundo)] border border-[var(--cor-borda)]'}`}
                >
                  {b.active ? 'Ativo' : 'Oculto'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/banners/${b.id}`, { method: 'DELETE' });
                    load();
                  }}
                  className="p-1.5 text-[var(--cor-erro)] cursor-pointer"
                  title="Excluir banner"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-4 sm:p-5">
        <h2 className="text-sm font-bold mb-3">Cupons de Desconto</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {data.coupons.map((c) => (
            <div key={c.id} className="p-3 rounded-[8px] border border-[var(--cor-borda)] flex items-center justify-between">
              <div>
                <div className="font-mono-num font-bold text-sm text-[var(--cor-primaria)]">{c.code}</div>
                <div>{c.type === 'percent' ? `${c.value}% OFF` : `${formatBRL(c.value)} OFF`} · Mín. {formatBRL(c.min_order_cents)}</div>
                <div className="text-[var(--cor-texto-suave)]">Usos: {c.used_count}/{c.max_uses}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/admin/coupons/${c.id}/toggle`, { method: 'PATCH' });
                  load();
                }}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${c.active ? 'bg-[var(--cor-sucesso)]/15 text-[var(--cor-sucesso)]' : 'bg-[var(--cor-fundo)] border border-[var(--cor-borda)] text-[var(--cor-texto)]'}`}
              >
                {c.active ? 'Ativo' : 'Pausado'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
        <h2 className="text-sm font-bold mb-3">Orçamentos Solicitados na Loja ({data.quotes.length})</h2>
        {data.quotes.length === 0 ? (
          <p className="text-xs text-[var(--cor-texto-suave)]">Nenhuma solicitação de orçamento recebida ainda.</p>
        ) : (
          <div className="divide-y divide-[var(--cor-borda)] text-xs">
            {data.quotes.map((q) => (
              <div key={q.id} className="py-3 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="font-bold">{q.customer_name} · {q.phone}</div>
                  <div className="text-[var(--cor-texto)] mt-1">{q.items_text}</div>
                  <div className="text-[var(--cor-texto-suave)]">{formatDateTimeBR(q.created_at)}</div>
                  {q.attachment_name && (
                    <button
                      type="button"
                      onClick={() => handleDownloadQuoteAttachment(q.id, q.attachment_name || 'anexo')}
                      className="mt-1 inline-flex items-center gap-1 text-[var(--cor-primaria)] font-semibold hover:underline cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5" /> Baixar anexo: {q.attachment_name}
                    </button>
                  )}
                </div>
                <select
                  value={q.status}
                  onChange={async (e) => {
                    await apiFetch(`/api/admin/quotes/${q.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
                    load();
                  }}
                  className="h-9 px-2 rounded border border-[var(--cor-borda)] font-semibold"
                >
                  <option value="novo">Novo</option>
                  <option value="em_atendimento">Em atendimento</option>
                  <option value="enviado">Orçamento enviado</option>
                  <option value="convertido">Convertido em venda</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Caixa de Mensagens de Contato */}
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
        <h2 className="text-sm font-bold mb-3">Mensagens de Contato Comercial ({(data.messages || []).length})</h2>
        {(data.messages || []).length === 0 ? (
          <p className="text-xs text-[var(--cor-texto-suave)]">Nenhuma mensagem enviada pelo formulário de contato.</p>
        ) : (
          <div className="divide-y divide-[var(--cor-borda)] text-xs">
            {(data.messages || []).map((m) => (
              <div key={m.id} className="py-3 flex flex-wrap justify-between items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{m.subject} · {m.name}</div>
                  <div className="text-[var(--cor-texto-suave)]">{m.email} · {m.phone} · {formatDateTimeBR(m.created_at)}</div>
                  <p className="mt-1 text-[var(--cor-texto)]">{m.message}</p>
                </div>
                <select
                  value={m.status}
                  onChange={async (e) => {
                    await apiFetch(`/api/admin/messages/${m.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: e.target.value }),
                    });
                    load();
                  }}
                  className="h-9 px-2 rounded border border-[var(--cor-borda)] font-semibold"
                >
                  <option value="novo">Novo</option>
                  <option value="em_atendimento">Em atendimento</option>
                  <option value="respondido">Respondido</option>
                  <option value="arquivado">Arquivado</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={couponModal} onClose={() => setCouponModal(false)} title="Criar Cupom Promocional">
        <form onSubmit={handleCreateCoupon} className="space-y-3 text-xs">
          <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Código (ex.: OBRA15)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm uppercase font-mono-num" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={cType} onChange={(e) => setCType(e.target.value as any)} className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
              <option value="percent">Percentual (%)</option>
              <option value="fixed">Valor Fixo (R$)</option>
            </select>
            <input required value={cVal} onChange={(e) => setCVal(e.target.value)} placeholder="Valor" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Pedido Mínimo (R$)</label>
            <input value={cMin} onChange={(e) => setCMin(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
          </div>
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Criar Cupom</button>
        </form>
      </Modal>

      <Modal open={bannerModal} onClose={() => setBannerModal(false)} title="Criar Banner Promocional">
        <form onSubmit={handleCreateBanner} className="space-y-3 text-xs">
          <input required value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Título do banner" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <input required value={bSub} onChange={(e) => setBSub(e.target.value)} placeholder="Subtítulo / chamada" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input required value={bCta} onChange={(e) => setBCta(e.target.value)} placeholder="Texto botão" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
            <input required value={bLink} onChange={(e) => setBLink(e.target.value)} placeholder="Link (ex: /catalogo)" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          </div>
          <input value={bImg} onChange={(e) => setBImg(e.target.value)} placeholder="URL da imagem (opcional)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Publicar Banner</button>
        </form>
      </Modal>
    </div>
  );
}

export function AdminReportsView() {
  const [start, setStart] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [end, setEnd] = useState(new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<{
    onlineOrders: Array<{ order_number: string; customer_name: string; status: string; total_cents: number; created_at: string }>;
    pdvSales: Array<{ sale_number: number; operator_name: string; customer_name: string; status: string; total_cents: number; created_at: string }>;
    cashRegisters: Array<{ id: number; operator_name: string; opened_at: string; closed_at: string | null; expected_cents: number; counted_cents: number | null; difference_cents: number | null; status: string }>;
    productMargins: Array<{ sku: string; name: string; category_name: string; cost_cents: number; effective_cents: number; stock_qty: number; sales_count: number }>;
    debtors: Array<{ name: string; document: string; phone: string; credit_limit_cents: number; debt_balance_cents: number }>;
  } | null>(null);
  const [tab, setTab] = useState<'vendas' | 'caixa' | 'margem' | 'inadimplencia'>('vendas');
  const [printNotice, setPrintNotice] = useState('');

  const load = async () => {
    const res = await apiFetch<NonNullable<typeof report>>(`/api/admin/reports?start=${start}&end=${end}`);
    setReport(res);
  };

  useEffect(() => {
    load();
  }, [start, end]);

  if (!report) return <SkeletonTable />;

  const buildReportDoc = (): PrintableDoc => {
    const period = `Período: ${start.split('-').reverse().join('/')} até ${end.split('-').reverse().join('/')}`;
    const baseHeader = [
      { kind: 'title' as const, text: 'DEPÓSITO CONSTRUIR — RELATÓRIO GERENCIAL' },
      { kind: 'subtitle' as const, text: period, muted: true },
      { kind: 'divider' as const },
    ];
    if (tab === 'vendas') {
      return {
        filename: `relatorio-vendas-${start}-${end}.pdf`,
        title: 'Relatório de Vendas (Loja + PDV)',
        pageSize: 'a4',
        lines: [
          ...baseHeader,
          { kind: 'heading', text: 'VENDAS (LOJA ONLINE E PDV)' },
          { kind: 'row4', left: 'Canal / Nº', mid: 'Cliente', mid2: 'Data', right: 'Total', bold: true, muted: true },
          ...report.onlineOrders.map((o) => ({
            kind: 'row4' as const,
            left: `Loja · ${o.order_number}`,
            mid: o.customer_name,
            mid2: formatDateBR(o.created_at),
            right: formatBRL(o.total_cents),
          })),
          ...report.pdvSales.map((s) => ({
            kind: 'row4' as const,
            left: `PDV · #${s.sale_number}`,
            mid: s.customer_name,
            mid2: formatDateBR(s.created_at),
            right: formatBRL(s.total_cents),
          })),
        ],
      };
    }
    if (tab === 'caixa') {
      return {
        filename: `relatorio-caixas-${start}-${end}.pdf`,
        title: 'Relatório de Caixas',
        pageSize: 'a4',
        lines: [
          ...baseHeader,
          { kind: 'heading', text: 'HISTÓRICO DE CAIXAS' },
          { kind: 'row4', left: 'Caixa / Operador', mid: 'Abertura', mid2: 'Esperado', right: 'Diferença', bold: true, muted: true },
          ...report.cashRegisters.map((c) => ({
            kind: 'row4' as const,
            left: `#${c.id} (${c.status}) - ${c.operator_name}`,
            mid: formatDateTimeBR(c.opened_at),
            mid2: formatBRL(c.expected_cents),
            right: c.difference_cents != null ? formatBRL(c.difference_cents) : '-',
          })),
        ],
      };
    }
    if (tab === 'margem') {
      return {
        filename: `relatorio-margem-${start}-${end}.pdf`,
        title: 'Relatório de Margem e Giro',
        pageSize: 'a4',
        lines: [
          ...baseHeader,
          { kind: 'heading', text: 'MARGEM E GIRO DE PRODUTOS' },
          { kind: 'row4', left: 'Produto', mid: 'Custo', mid2: 'Venda', right: 'Margem', bold: true, muted: true },
          ...report.productMargins.map((p) => {
            const m = p.effective_cents > 0 ? (((p.effective_cents - p.cost_cents) / p.effective_cents) * 100).toFixed(1) : '0';
            return {
              kind: 'row4' as const,
              left: p.name,
              mid: formatBRL(p.cost_cents),
              mid2: formatBRL(p.effective_cents),
              right: `${m}% (${p.sales_count})`,
            };
          }),
        ],
      };
    }
    return {
      filename: `relatorio-inadimplencia-${start}-${end}.pdf`,
      title: 'Relatório de Devedores / Fiado',
      pageSize: 'a4',
      lines: [
        ...baseHeader,
        { kind: 'heading', text: 'CLIENTES COM SALDO DEVEDOR (FIADO)' },
        { kind: 'row4', left: 'Cliente', mid: 'Telefone', mid2: 'Limite', right: 'Saldo Devedor', bold: true, muted: true },
        ...report.debtors.map((d) => ({
          kind: 'row4' as const,
          left: d.name,
          mid: d.phone,
          mid2: formatBRL(d.credit_limit_cents),
          right: formatBRL(d.debt_balance_cents),
        })),
      ],
    };
  };

  const handlePrintReport = () => {
    const res = triggerPrint(buildReportDoc());
    setPrintNotice(
      res.method === 'pdf_fallback'
        ? `Impressão direta bloqueada neste painel incorporado — baixamos "${res.filename}" pronto para imprimir.`
        : ''
    );
  };

  const handleExportCurrent = () => {
    if (tab === 'vendas') {
      exportToCSV(
        'relatorio-vendas-consolidado',
        ['Origem', 'Numero', 'Cliente/Operador', 'Status', 'Data', 'Total'],
        [
          ...report.onlineOrders.map((o) => ['Loja Online', o.order_number, o.customer_name, o.status, formatDateBR(o.created_at), (o.total_cents / 100).toFixed(2)]),
          ...report.pdvSales.map((s) => ['PDV', `#${s.sale_number}`, s.customer_name, s.status, formatDateBR(s.created_at), (s.total_cents / 100).toFixed(2)]),
        ]
      );
    } else if (tab === 'margem') {
      exportToCSV(
        'relatorio-margem-estoque',
        ['SKU', 'Produto', 'Categoria', 'Custo', 'Venda', 'Margem %', 'Estoque', 'Vendas'],
        report.productMargins.map((p) => {
          const m = p.effective_cents > 0 ? (((p.effective_cents - p.cost_cents) / p.effective_cents) * 100).toFixed(1) : '0';
          return [p.sku, p.name, p.category_name, (p.cost_cents / 100).toFixed(2), (p.effective_cents / 100).toFixed(2), m, p.stock_qty, p.sales_count];
        })
      );
    } else if (tab === 'inadimplencia') {
      exportToCSV(
        'relatorio-inadimplencia',
        ['Cliente', 'Documento', 'Telefone', 'Limite', 'Saldo Devedor'],
        report.debtors.map((d) => [d.name, d.document, d.phone, (d.credit_limit_cents / 100).toFixed(2), (d.debt_balance_cents / 100).toFixed(2)])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-bold">Relatórios Gerenciais</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Exportação para Excel (CSV) e impressão direta em PDF</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-9 px-2.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs" />
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="h-9 px-2.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs" />
          <button type="button" onClick={handleExportCurrent} className="h-9 px-3.5 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Exportar Excel/CSV
          </button>
          <button type="button" onClick={handlePrintReport} className="h-9 px-3.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> Imprimir / PDF
          </button>
        </div>
      </div>

      {printNotice && (
        <div className="p-3 rounded-[8px] bg-[var(--cor-primaria-suave)] border border-[var(--cor-primaria)]/30 text-xs font-medium text-[var(--cor-texto)] no-print">
          {printNotice}
        </div>
      )}

      <div className="flex gap-2 border-b border-[var(--cor-borda)] overflow-x-auto no-print">
        {[
          { id: 'vendas', label: 'Vendas (Loja + PDV)' },
          { id: 'caixa', label: 'Caixas' },
          { id: 'margem', label: 'Margem e Giro' },
          { id: 'inadimplencia', label: 'Devedores / Fiado' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`h-10 px-4 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              tab === t.id ? 'border-[var(--cor-primaria)] text-[var(--cor-primaria)]' : 'border-transparent text-[var(--cor-texto-suave)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'vendas' && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] uppercase text-[var(--cor-texto-suave)]">
                <th className="py-3 px-4">Canal</th>
                <th className="py-3 px-3">Nº</th>
                <th className="py-3 px-3">Cliente</th>
                <th className="py-3 px-3">Data</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {report.onlineOrders.map((o) => (
                <tr key={`o-${o.order_number}`}>
                  <td className="py-2.5 px-4 font-semibold text-[var(--cor-primaria)]">Loja Online</td>
                  <td className="py-2.5 px-3 font-mono-num">{o.order_number}</td>
                  <td className="py-2.5 px-3">{o.customer_name}</td>
                  <td className="py-2.5 px-3 tabular-nums">{formatDateBR(o.created_at)}</td>
                  <td className="py-2.5 px-3 uppercase">{o.status}</td>
                  <td className="py-2.5 px-4 text-right font-bold tabular-nums">{formatBRL(o.total_cents)}</td>
                </tr>
              ))}
              {report.pdvSales.map((s) => (
                <tr key={`s-${s.sale_number}`}>
                  <td className="py-2.5 px-4 font-semibold text-[var(--cor-grafite)]">PDV Balcão</td>
                  <td className="py-2.5 px-3 font-mono-num">#{s.sale_number}</td>
                  <td className="py-2.5 px-3">{s.customer_name}</td>
                  <td className="py-2.5 px-3 tabular-nums">{formatDateBR(s.created_at)}</td>
                  <td className="py-2.5 px-3 uppercase">{s.status}</td>
                  <td className="py-2.5 px-4 text-right font-bold tabular-nums">{formatBRL(s.total_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'caixa' && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] uppercase text-[var(--cor-texto-suave)]">
                <th className="py-3 px-4">Caixa</th>
                <th className="py-3 px-3">Operador</th>
                <th className="py-3 px-3">Abertura</th>
                <th className="py-3 px-3 text-right">Esperado</th>
                <th className="py-3 px-3 text-right">Contado</th>
                <th className="py-3 px-4 text-right">Diferença</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {report.cashRegisters.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4 font-mono-num">#{c.id} ({c.status})</td>
                  <td className="py-2.5 px-3">{c.operator_name}</td>
                  <td className="py-2.5 px-3 tabular-nums">{formatDateTimeBR(c.opened_at)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatBRL(c.expected_cents)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{c.counted_cents != null ? formatBRL(c.counted_cents) : '-'}</td>
                  <td className="py-2.5 px-4 text-right font-bold tabular-nums">{c.difference_cents != null ? formatBRL(c.difference_cents) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'margem' && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] uppercase text-[var(--cor-texto-suave)]">
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-3 text-right">Custo</th>
                <th className="py-3 px-3 text-right">Venda</th>
                <th className="py-3 px-3 text-right">Margem</th>
                <th className="py-3 px-4 text-right">Vendas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {report.productMargins.map((p) => {
                const margin = p.effective_cents > 0 ? (((p.effective_cents - p.cost_cents) / p.effective_cents) * 100).toFixed(1) : '0';
                return (
                  <tr key={p.sku}>
                    <td className="py-2.5 px-4 font-medium">{p.name}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatBRL(p.cost_cents)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatBRL(p.effective_cents)}</td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums">{margin}%</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{p.sales_count}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'inadimplencia' && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] uppercase text-[var(--cor-texto-suave)]">
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-3">Telefone</th>
                <th className="py-3 px-3 text-right">Limite</th>
                <th className="py-3 px-4 text-right">Saldo Devedor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {report.debtors.map((d) => (
                <tr key={d.document}>
                  <td className="py-2.5 px-4 font-semibold">{d.name}</td>
                  <td className="py-2.5 px-3">{d.phone}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatBRL(d.credit_limit_cents)}</td>
                  <td className="py-2.5 px-4 text-right font-bold text-[var(--cor-erro)] tabular-nums">{formatBRL(d.debt_balance_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminSettingsView({ onRefreshBootstrap }: { onRefreshBootstrap: () => void }) {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('proprietario', 'admin');
  const [settings, setSettings] = useState<Record<string, any> | null>(null);
  const [users, setUsers] = useState<Array<{ id: number; name: string; email: string; role: string; active: number }>>([]);
  const [integrations, setIntegrations] = useState<{
    gateway: { mode: string; provider: string; activeProviders: string[] };
    fiscal: { mode: string; provider: string; configured: boolean; note: string };
    notificationsConfig: { emailMode: string; whatsappMode: string };
    fiscalDocs: FiscalDocument[];
    notifications: Array<{ id: number; channel: string; recipient: string; subject: string; status: string; created_at: string }>;
  } | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPass, setUPass] = useState('');
  const [uRole, setURole] = useState('vendedor');

  const load = async () => {
    const sRes = await apiFetch<{ settings: Record<string, any> }>('/api/admin/settings');
    setSettings(sRes.settings);
    try {
      const iRes = await apiFetch<NonNullable<typeof integrations>>('/api/admin/integrations/status');
      setIntegrations(iRes);
    } catch {
      // ok
    }
    if (isAdmin) {
      const uRes = await apiFetch<{ users: typeof users }>('/api/admin/users');
      setUsers(uRes.users);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setErr('');
    await apiFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(settings) });
    setMsg('Configurações salvas com sucesso.');
    onRefreshBootstrap();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ name: uName, email: uEmail, password: uPass, role: uRole }),
      });
      setUName('');
      setUEmail('');
      setUPass('');
      load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Erro ao criar usuário.');
    }
  };

  const handleDownloadBackup = async () => {
    const token = getAuthToken();
    const res = await fetch('/api/admin/backup', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      setErr('Erro ao baixar backup.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-deposito-construir-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleRestoreBackup = async (file: File) => {
    setErr('');
    setMsg('');
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await apiFetch<{ message: string }>('/api/admin/backup/restore', {
        method: 'POST',
        body: JSON.stringify(json),
      });
      setMsg(res.message || 'Backup restaurado com sucesso!');
      load();
      onRefreshBootstrap();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Arquivo de backup inválido.');
    }
  };

  if (!settings) return <SkeletonTable />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Configurações, Integrações, Fiscal e Backup</h1>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="h-10 px-4 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Baixar Backup (JSON)
            </button>
            <label className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4" /> Restaurar Backup
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleRestoreBackup(file);
                  e.currentTarget.value = '';
                }}
              />
            </label>
          </div>
        )}
      </div>

      {msg && <div className="p-3 rounded-[8px] bg-[var(--cor-sucesso)]/10 text-xs text-[var(--cor-sucesso)] font-semibold">{msg}</div>}
      {err && <div className="p-3 rounded-[8px] bg-[var(--cor-erro)]/10 text-xs text-[var(--cor-erro)] font-semibold">{err}</div>}

      <form onSubmit={handleSaveSettings} className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5 space-y-4 text-xs">
        <h2 className="text-sm font-bold">Dados da Loja, Pagamentos, Frete Grátis e Barra Superior</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold mb-1">Nome Fantasia</label>
            <input
              disabled={!isAdmin}
              value={settings.company?.name || ''}
              onChange={(e) => setSettings({ ...settings, company: { ...settings.company, name: e.target.value } })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">CNPJ</label>
            <input
              disabled={!isAdmin}
              value={settings.company?.cnpj || ''}
              onChange={(e) => setSettings({ ...settings, company: { ...settings.company, cnpj: e.target.value } })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">WhatsApp Comercial (55...)</label>
            <input
              disabled={!isAdmin}
              value={settings.company?.whatsapp || ''}
              onChange={(e) => setSettings({ ...settings, company: { ...settings.company, whatsapp: e.target.value } })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Telefone Exibição</label>
            <input
              disabled={!isAdmin}
              value={settings.company?.phone || ''}
              onChange={(e) => setSettings({ ...settings, company: { ...settings.company, phone: e.target.value } })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">E-mail Comercial</label>
            <input
              disabled={!isAdmin}
              value={settings.company?.email || ''}
              onChange={(e) => setSettings({ ...settings, company: { ...settings.company, email: e.target.value } })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Desconto PIX (%)</label>
            <input
              type="number"
              disabled={!isAdmin}
              value={settings.pix_discount_percent ?? 5}
              onChange={(e) => setSettings({ ...settings, pix_discount_percent: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Parcelamento Máximo (x)</label>
            <input
              type="number"
              disabled={!isAdmin}
              value={settings.max_installments ?? 10}
              onChange={(e) => setSettings({ ...settings, max_installments: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Frete Grátis Acima de (R$)</label>
            <input
              type="number"
              disabled={!isAdmin}
              value={Math.round((settings.free_shipping_min_cents ?? 59900) / 100)}
              onChange={(e) => setSettings({ ...settings, free_shipping_min_cents: Math.round(Number(e.target.value) * 100) })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Perda Padrão Calculadora (%)</label>
            <input
              type="number"
              disabled={!isAdmin}
              value={settings.default_waste_percent ?? 10}
              onChange={(e) => setSettings({ ...settings, default_waste_percent: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block font-semibold mb-1">Aviso da Barra Superior Laranja</label>
            <input
              disabled={!isAdmin}
              value={settings.topbar_notice || ''}
              onChange={(e) => setSettings({ ...settings, topbar_notice: e.target.value })}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
          </div>
        </div>
        {isAdmin && (
          <button type="submit" className="h-10 px-6 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">
            Salvar Configurações
          </button>
        )}
      </form>

      {/* Central de Integrações, Fiscal e Notificações */}
      {integrations && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5 space-y-4 text-xs">
          <h2 className="text-sm font-bold">Status das Integrações Externas, Fiscal (NF-e/NFC-e) e Mensageria</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-fundo)]">
              <div className="font-bold">Gateway de Pagamento</div>
              <div className="mt-1">Provedor: <strong className="uppercase">{integrations.gateway.provider}</strong></div>
              <div className="text-[var(--cor-texto-suave)]">
                Modo: <strong>{integrations.gateway.mode === 'production' ? 'Produção' : 'Sandbox (Aguardando Token)'}</strong>
              </div>
            </div>
            <div className="p-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-fundo)]">
              <div className="font-bold">Emissão Fiscal (NF-e / NFC-e)</div>
              <div className="mt-1">Provedor: <strong className="uppercase">{integrations.fiscal.provider}</strong></div>
              <div className="text-[var(--cor-texto-suave)]">{integrations.fiscal.note}</div>
            </div>
            <div className="p-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-fundo)]">
              <div className="font-bold">E-mail & WhatsApp</div>
              <div className="mt-1">E-mail: <strong>{integrations.notificationsConfig.emailMode}</strong></div>
              <div className="text-[var(--cor-texto-suave)]">WhatsApp Cloud: <strong>{integrations.notificationsConfig.whatsappMode}</strong></div>
            </div>
          </div>

          {integrations.fiscalDocs.length > 0 && (
            <div>
              <div className="font-bold mb-2">Últimos Documentos Fiscais / Cupons Registrados ({integrations.fiscalDocs.length})</div>
              <div className="max-h-40 overflow-y-auto divide-y divide-[var(--cor-borda)] border border-[var(--cor-borda)] rounded-[8px]">
                {integrations.fiscalDocs.slice(0, 10).map((d) => (
                  <div key={d.id} className="px-3 py-2 flex flex-wrap justify-between gap-2">
                    <span><strong>{d.doc_type}</strong> #{d.number} ({d.ref_type} #{d.ref_id})</span>
                    <span className="uppercase font-semibold text-[var(--cor-primaria)]">{d.status.replace('_', ' ')} · {formatBRL(d.total_cents)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {isAdmin && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5 space-y-4 text-xs">
          <h2 className="text-sm font-bold">Usuários e Perfis de Acesso (RBAC)</h2>
          <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input required value={uName} onChange={(e) => setUName(e.target.value)} placeholder="Nome" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)]" />
            <input required type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} placeholder="E-mail" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)]" />
            <input required type="password" value={uPass} onChange={(e) => setUPass(e.target.value)} placeholder="Senha (mín. 6)" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)]" />
            <select value={uRole} onChange={(e) => setURole(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white">
              <option value="vendedor">Vendedor</option>
              <option value="caixa">Caixa</option>
              <option value="estoquista">Estoquista</option>
              <option value="entregador">Entregador</option>
              <option value="financeiro">Financeiro</option>
              <option value="gerente">Gerente</option>
              <option value="admin">Administrador</option>
              <option value="proprietario">Proprietário</option>
            </select>
            <button type="submit" className="h-10 px-4 rounded-[8px] bg-[var(--cor-grafite)] text-white font-semibold cursor-pointer">Adicionar</button>
          </form>

          <div className="divide-y divide-[var(--cor-borda)]">
            {users.map((u) => (
              <div key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 break-words">
                  <span className="font-bold">{u.name}</span> · <span className="text-[var(--cor-texto-suave)] break-all">{u.email}</span> ·{' '}
                  <span className="uppercase font-semibold text-[var(--cor-primaria)]">{u.role}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/users/${u.id}/toggle`, { method: 'PATCH' });
                    load();
                  }}
                  className={`font-semibold cursor-pointer shrink-0 ${u.active ? 'text-[var(--cor-sucesso)]' : 'text-[var(--cor-erro)]'}`}
                >
                  {u.active ? 'Ativo' : 'Desativado'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminAuditView() {
  const [logs, setLogs] = useState<Array<{ id: number; user_name: string; action: string; entity: string; entity_id: string | null; after_json: string | null; ip: string; created_at: string }>>([]);
  const [entityFilter, setEntityFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ logs: typeof logs }>(`/api/admin/audit${entityFilter ? `?entity=${entityFilter}` : ''}`)
      .then((r) => setLogs(r.logs))
      .finally(() => setLoading(false));
  }, [entityFilter]);

  if (loading) return <SkeletonTable />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[var(--cor-primaria)]" />
          <h1 className="text-xl font-bold">Auditoria de Ações Sensíveis</h1>
        </div>
        <select value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs">
          <option value="">Todas as Entidades</option>
          <option value="pdv_sale">Vendas PDV</option>
          <option value="pedido">Pedidos Online</option>
          <option value="produto">Produtos / Estoque</option>
          <option value="caixa">Caixa</option>
          <option value="usuario">Autenticação</option>
        </select>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] uppercase text-[var(--cor-texto-suave)]">
              <th className="py-3 px-4">Data/Hora</th>
              <th className="py-3 px-3">Usuário</th>
              <th className="py-3 px-3">Ação</th>
              <th className="py-3 px-3">Entidade</th>
              <th className="py-3 px-4">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cor-borda)]">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">{formatDateTimeBR(l.created_at)}</td>
                <td className="py-2.5 px-3 font-semibold">{l.user_name}</td>
                <td className="py-2.5 px-3 font-mono-num text-[var(--cor-primaria)]">{l.action}</td>
                <td className="py-2.5 px-3">{l.entity} {l.entity_id ? `#${l.entity_id}` : ''}</td>
                <td className="py-2.5 px-4 font-mono-num text-[11px] text-[var(--cor-texto-suave)] max-w-xs truncate">{l.after_json || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
