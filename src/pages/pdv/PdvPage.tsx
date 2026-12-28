import { lineTotalCents } from '../../../shared/commerce.ts';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  DollarSign,
  Download,
  HelpCircle,
  Lock,
  Maximize2,
  MessageCircle,
  PauseCircle,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  Trash2,
  Truck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import type { Customer, PdvProduct } from '../../types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';
import { buildWhatsAppLink, formatBRL, formatDateTimeBR, formatQtyBR, PAYMENT_METHOD_LABELS } from '../../utils/format.ts';
import { downloadPrintPdf, triggerPrint, type PrintableDoc } from '../../utils/print.ts';
import { formatCpfCnpjInput, formatPhoneInput } from '../../utils/validators.ts';
import { ConstruirLogo } from '../../components/BrandMark.tsx';
import { Modal } from '../../components/UI.tsx';
import { onInstallPrompt, type InstallPrompt } from '../../utils/pdvInstall.ts';

interface PdvCartLine {
  product: PdvProduct;
  qty: number;
  discount_cents: number;
}

interface PaymentEntry {
  method: 'dinheiro' | 'pix' | 'pix_maquininha' | 'debito' | 'credito' | 'fiado' | 'vale';
  amount_cents: number;
  installments?: number;
}

function playBeep(freq = 880, duration = 0.08, type: OscillatorType = 'sine'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Ignore audio blocked by browser policy
  }
}

export function PdvPage({ onNavigate, standalone = false }: { onNavigate: (path: string) => void; standalone?: boolean }) {
  const { user, logout } = useAuth();
  const [company,setCompany]=useState<Record<string,string>>({name:'Depósito Construir'});
  useEffect(()=>{apiFetch<{settings:{company?:Record<string,string>}}>('/api/public/bootstrap').then(r=>setCompany(r.settings.company||{name:'Depósito Construir'})).catch(()=>{});},[]);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Instalação do caixa no computador
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [installHelp, setInstallHelp] = useState(false);
  useEffect(() => onInstallPrompt(setInstallPrompt), []);
  const installed = window.matchMedia('(display-mode: standalone)').matches;
  const [installPassword, setInstallPassword] = useState('');
  const [installAllowed, setInstallAllowed] = useState(false);
  const [installError, setInstallError] = useState('');
  const openInstall = () => {
    setInstallPassword('');
    setInstallAllowed(false);
    setInstallError('');
    setInstallHelp(true);
  };
  const confirmInstallPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setInstallError('');
    try {
      await apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: user?.email, password: installPassword }) });
      setInstallAllowed(true);
      setInstallPassword('');
    } catch (err) {
      setInstallError(err instanceof Error ? err.message : 'Senha incorreta.');
    }
  };
  const installPdv = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
    setInstallHelp(false);
  };

  // Estado do Caixa
  const [register, setRegister] = useState<{
    id: number;
    operator_name: string;
    opened_at: string;
    initial_cents: number;
    expected_cents: number;
    status: string;
  } | null>(null);
  const [salesSummary, setSalesSummary] = useState<{
    count: number;
    total_cents: number;
    by_method: Record<string, number>;
    by_operator?: Array<{ name: string; count: number; total_cents: number }>;
  } | null>(null);
  const [recentRegisters, setRecentRegisters] = useState<Array<{ id: number; operator_name: string; opened_at: string; closed_at: string | null; difference_cents: number | null; status: string }>>([]);
  const [openRegModal, setOpenRegModal] = useState(false);
  const [initialReais, setInitialReais] = useState('200.00');
  const [closeRegModal, setCloseRegModal] = useState(false);
  const [countedReais, setCountedReais] = useState('');
  const [closedReport, setClosedReport] = useState<any>(null);

  // Carrinho PDV
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<PdvProduct[]>([]);
  const [cart, setCart] = useState<PdvCartLine[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number>(-1);
  const [resumeSaleId, setResumeSaleId] = useState<number | null>(null);
  const [quoteRequestId, setQuoteRequestId] = useState<number | null>(null);
  const [siteQuotesModal, setSiteQuotesModal] = useState(false);
  const [siteQuotes, setSiteQuotes] = useState<Array<{ id: number; customer_name: string; phone: string; items_text: string; message: string; created_at: string }>>([]);
  const [pdvError, setPdvError] = useState('');

  // Cliente e Entrega
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [cpfNota, setCpfNota] = useState('');
  const [customerModal, setCustomerModal] = useState(false);
  const [custQuery, setCustQuery] = useState('');
  const [custResults, setCustResults] = useState<Customer[]>([]);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustDoc, setQuickCustDoc] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');

  // Entrega opcional no PDV
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryFeeReais, setDeliveryFeeReais] = useState('25.00');

  // Desconto
  const [discountModal, setDiscountModal] = useState(false);
  const [saleDiscountType, setSaleDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [saleDiscountVal, setSaleDiscountVal] = useState('0');
  const [saleDiscountCents, setSaleDiscountCents] = useState(0);

  // Autorização Gerencial
  const [mgrModalOpen, setMgrModalOpen] = useState(false);
  const [mgrEmail, setMgrEmail] = useState('');
  const [mgrPass, setMgrPass] = useState('');
  const [mgrAction, setMgrAction] = useState<{ type: 'discount' | 'cancel_sale'; saleId?: number; reason?: string } | null>(null);

  // Pagamento (Múltiplas Formas)
  const [payModal, setPayModal] = useState(false);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [payMethod, setPayMethod] = useState<PaymentEntry['method']>('dinheiro');
  const [payValReais, setPayValReais] = useState('');
  const [payInstallments, setPayInstallments] = useState(1);
  const [fiscalDocType, setFiscalDocType] = useState<'CUPOM_NAO_FISCAL' | 'NFC-e'>('CUPOM_NAO_FISCAL');
  const saleIdempKeyRef = useRef<string>('');

  // Modais extras: Espera/Orçamento, Sangria/Suprimento, Cancelamento, Ajuda, Cupom
  const [heldModal, setHeldModal] = useState<'espera' | 'orcamento' | 'concluida' | null>(null);
  const [savedSales, setSavedSales] = useState<any[]>([]);
  const [cashMovModal, setCashMovModal] = useState(false);
  const [cashMovType, setCashMovType] = useState<'sangria' | 'suprimento'>('sangria');
  const [cashMovVal, setCashMovVal] = useState('');
  const [cashMovReason, setCashMovReason] = useState('');
  const [helpModal, setHelpModal] = useState(false);
  const [receiptSale, setReceiptSale] = useState<any>(null);
  const [receiptMode, setReceiptMode] = useState<'80mm' | 'a4'>('80mm');
  const [printNotice, setPrintNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [mobilePdvTab, setMobilePdvTab] = useState<'produtos' | 'cupom'>('produtos');

  const buildClosedReportDoc = (rep: any): PrintableDoc => ({
    filename: `fechamento-caixa-${rep.id || 'pdv'}.pdf`,
    title: 'Conferência de Fechamento de Caixa',
    pageSize: '80mm',
    lines: [
      { kind: 'title', text: 'DEPÓSITO CONSTRUIR', align: 'center' },
      { kind: 'subtitle', text: 'Conferência de Fechamento de Caixa', align: 'center', muted: true },
      { kind: 'divider' },
      { kind: 'kv', left: 'Caixa:', right: `#${rep.id || '-'}`, bold: true },
      { kind: 'kv', left: 'Operador:', right: rep.operator_name || '-' },
      { kind: 'kv', left: 'Data/Hora:', right: formatDateTimeBR(rep.closed_at || new Date().toISOString()) },
      { kind: 'divider' },
      { kind: 'kv', left: 'Esperado (dinheiro):', right: formatBRL(rep.expected_cents || 0) },
      { kind: 'kv', left: 'Valor contado:', right: formatBRL(rep.counted_cents || 0) },
      {
        kind: 'total',
        left: 'Diferença:',
        right: formatBRL(rep.difference_cents || 0),
        accent: (rep.difference_cents || 0) === 0 ? 'success' : 'error',
      },
      { kind: 'spacer' },
      { kind: 'subtitle', text: 'Assinatura do Operador / Conferente', align: 'center', muted: true },
    ],
  });

  const buildReceiptDoc = (sale: any, mode: '80mm' | 'a4'): PrintableDoc => ({
    filename: `cupom-venda-${sale.sale_number}.pdf`,
    title: `Comprovante de Venda #${sale.sale_number}`,
    pageSize: mode,
    lines: [
      { kind: 'title', text: 'DEPÓSITO CONSTRUIR', align: mode === '80mm' ? 'center' : 'left' },
      { kind: 'subtitle', text: company.cnpj ? `CNPJ ${company.cnpj}` : 'Comprovante não fiscal', align: mode === '80mm' ? 'center' : 'left', muted: true },
      { kind: 'subtitle', text: company.address || 'Endereço não cadastrado', align: mode === '80mm' ? 'center' : 'left', muted: true },
      { kind: 'divider' },
      { kind: 'text', text: `VENDA #${sale.sale_number} · ${String(sale.status || '').toUpperCase()}`, bold: true, align: mode === '80mm' ? 'center' : 'left' },
      { kind: 'subtitle', text: formatDateTimeBR(sale.created_at), align: mode === '80mm' ? 'center' : 'left', muted: true },
      { kind: 'divider' },
      { kind: 'text', text: `Cliente: ${sale.customer_name || 'Consumidor Final'}` },
      ...(sale.customer_doc_note ? [{ kind: 'text' as const, text: `CPF/CNPJ Nota: ${sale.customer_doc_note}` }] : []),
      { kind: 'text', text: `Operador: ${sale.operator_name || '-'}` },
      { kind: 'divider' },
      { kind: 'heading', text: 'ITENS DA VENDA' },
      ...(sale.items || []).map((it: any) => ({
        kind: 'kv' as const,
        left: `${formatQtyBR(it.qty)} ${it.unit} x ${it.name}`,
        right: formatBRL(it.total_cents),
      })),
      { kind: 'divider' },
      ...(sale.discount_cents > 0 ? [{ kind: 'kv' as const, left: 'Desconto:', right: `- ${formatBRL(sale.discount_cents)}` }] : []),
      { kind: 'total', left: 'TOTAL:', right: formatBRL(sale.total_cents) },
      ...(sale.payments || []).map((p: any) => ({
        kind: 'kv' as const,
        left: `${PAYMENT_METHOD_LABELS[p.method] || p.method}${p.method === 'credito' && p.installments > 1 ? ` (${p.installments}x)` : ''}:`,
        right: formatBRL(p.amount_cents),
      })),
      ...(sale.change_cents > 0 ? [{ kind: 'kv' as const, left: 'TROCO:', right: formatBRL(sale.change_cents), bold: true, accent: 'success' as const }] : []),
      { kind: 'spacer' },
      { kind: 'subtitle', text: 'DOCUMENTO SEM VALOR FISCAL · Obrigado pela preferência!', align: mode === '80mm' ? 'center' : 'left', muted: true },
    ],
  });

  const handlePrintAction = (doc: PrintableDoc) => {
    const res = triggerPrint(doc);
    if (res.method === 'pdf_fallback') {
      setPrintNotice(`Impressão direta bloqueada neste navegador incorporado — baixamos o arquivo "${res.filename}" pronto para imprimir.`);
    } else {
      setPrintNotice('');
    }
  };

  const loadRegister = async () => {
    try {
      const res = await apiFetch<{
        register: typeof register;
        salesSummary: typeof salesSummary;
        recentRegisters?: typeof recentRegisters;
      }>('/api/pdv/register/current');
      setRegister(res.register);
      setSalesSummary(res.salesSummary);
      setRecentRegisters(res.recentRegisters || []);
      if (!res.register && user?.role !== 'vendedor') {
        setOpenRegModal(true);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRegister();
    searchInputRef.current?.focus();
  }, []);

  // Depois de cada venda a lista é recarregada para mostrar o estoque atual
  const [receiptSaleId, setReceiptSaleId] = useState(0);

  // Busca em tempo real de produtos
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ items: PdvProduct[] }>(`/api/pdv/products/search?q=${encodeURIComponent(searchTerm)}`);
        setSuggestions(res.items);
      } catch {
        setSuggestions([]);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [searchTerm, receiptSaleId]);

  // Busca de clientes
  useEffect(() => {
    if (!customerModal) return;
    apiFetch<{ customers: Customer[] }>(`/api/pdv/customers/search?q=${encodeURIComponent(custQuery)}`)
      .then((r) => setCustResults(r.customers))
      .catch(() => {});
  }, [customerModal, custQuery]);

  const subtotalCents = cart.reduce(
    (acc, line) => acc + Math.max(0, lineTotalCents(line.product.effective_price_cents, line.qty) - line.discount_cents),
    0
  );
  const deliveryFeeCents = deliveryEnabled ? Math.round((Number(deliveryFeeReais.replace(',', '.')) || 0) * 100) : 0;
  const totalCents = Math.max(0, subtotalCents - saleDiscountCents + deliveryFeeCents);

  const addProductToCart = (prod: PdvProduct, qty = 1) => {
    setPdvError('');
    if (!prod.allow_fraction && !Number.isInteger(qty)) {
      setPdvError(`"${prod.name}" é vendido apenas em quantidades inteiras.`);
      return;
    }
    const existingQty = cart.find((c) => c.product.id === prod.id)?.qty || 0;
    if (!prod.allow_negative_stock && existingQty + qty > prod.available_stock) {
      setPdvError(`Estoque insuficiente para "${prod.name}". Disponível: ${prod.available_stock} ${prod.unit}.`);
      playBeep(240, 0.15, 'sawtooth');
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Number((next[idx].qty + qty).toFixed(2)) };
        setSelectedIdx(idx);
        return next;
      }
      setSelectedIdx(prev.length);
      return [...prev, { product: prod, qty, discount_cents: 0 }];
    });
    playBeep(920, 0.07);
    setSearchTerm('');
    searchInputRef.current?.focus();
  };

  const handleSearchKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchTerm.trim()) {
      e.preventDefault();
      const res = await apiFetch<{ items: PdvProduct[]; parsedQty: number | null }>(
        `/api/pdv/products/search?q=${encodeURIComponent(searchTerm.trim())}`
      );
      const term = searchTerm.trim().replace(/^\d+(?:[.,]\d+)?\*/, '').trim().toLowerCase();
      const exact = res.items.find((p) => p.barcode?.toLowerCase() === term || p.sku.toLowerCase() === term);
      const match = exact || (res.items.length === 1 ? res.items[0] : null);
      if (match) {
        addProductToCart(match, res.parsedQty || 1);
      } else if (res.items.length > 1) {
        setSuggestions(res.items);
        setPdvError(`${res.items.length} produtos combinam com "${term}". Toque no produto certo na lista.`);
        playBeep(440, 0.12);
      } else {
        setPdvError(`Nenhum produto encontrado para "${searchTerm}".`);
        playBeep(220, 0.15, 'sawtooth');
      }
    }
  };

  const openPaymentModal = () => {
    if (cart.length === 0) {
      setPdvError('Adicione itens antes de ir para o pagamento.');
      return;
    }
    if (!register) {
      setOpenRegModal(true);
      return;
    }
    saleIdempKeyRef.current = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pdv-${Date.now()}-${Math.random()}`;
    setPayments([]);
    setPayMethod('dinheiro');
    setPayValReais((totalCents / 100).toFixed(2));
    setPayModal(true);
  };

  const openSavedList = async (st: 'espera' | 'orcamento' | 'concluida') => {
    const res = await apiFetch<{ sales: any[] }>(`/api/pdv/sales?status=${st}`);
    setSavedSales(res.sales);
    setHeldModal(st);
  };

  const openSiteQuotes = async () => {
    const res = await apiFetch<{ quotes: typeof siteQuotes }>('/api/pdv/quotes-pending');
    setSiteQuotes(res.quotes || []);
    setSiteQuotesModal(true);
  };

  // Atalhos de Teclado Globais (F1..F11, ESC)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setHelpModal(true);
      } else if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F3') {
        e.preventDefault();
        setCustomerModal(true);
      } else if (e.key === 'F4') {
        e.preventDefault();
        setDiscountModal(true);
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (cart.length > 0) submitSale('espera');
        else openSavedList('espera');
      } else if (e.key === 'F6') {
        e.preventDefault();
        if (cart.length > 0) submitSale('orcamento');
        else openSavedList('orcamento');
      } else if (e.key === 'F7') {
        e.preventDefault();
        setCashMovModal(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (selectedIdx >= 0 && cart[selectedIdx]) {
          setCart((prev) => prev.filter((_, idx) => idx !== selectedIdx));
          setSelectedIdx(-1);
        }
      } else if (e.key === 'F9') {
        e.preventDefault();
        openSavedList('concluida');
      } else if (e.key === 'F10') {
        e.preventDefault();
        openPaymentModal();
      } else if (e.key === 'F11') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      } else if (e.key === 'Escape') {
        setPayModal(false);
        setCustomerModal(false);
        setDiscountModal(false);
        setHeldModal(null);
        setCashMovModal(false);
        setHelpModal(false);
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const paidCents = payments.reduce((a, b) => a + b.amount_cents, 0);
  const remainingCents = Math.max(0, totalCents - paidCents);
  const pendingInputCents = Math.max(0, Math.round((Number(payValReais.replace(',', '.')) || 0) * 100));
  const projectedAddedCents = remainingCents > 0 ? pendingInputCents : 0;
  const projectedPaidCents = paidCents + projectedAddedCents;
  const projectedRemainingCents = Math.max(0, totalCents - projectedPaidCents);
  const hasCashInvolved = payMethod === 'dinheiro' || payments.some((p) => p.method === 'dinheiro');
  const invalidElectronicOverpay = payMethod !== 'dinheiro' && remainingCents > 0 && pendingInputCents > remainingCents;
  const projectedChangeCents = hasCashInvolved ? Math.max(0, projectedPaidCents - totalCents) : 0;
  const changeCents = Math.max(0, paidCents - totalCents);

  const addPaymentEntry = () => {
    setPdvError('');
    if (pendingInputCents <= 0) return;
    if (payMethod === 'fiado' && !selectedCustomer) {
      setPdvError('Vincule um cliente cadastrado (F3) antes de usar pagamento no Fiado.');
      return;
    }
    if (payMethod !== 'dinheiro' && remainingCents > 0 && pendingInputCents > remainingCents) {
      setPdvError(`Pagamentos em ${PAYMENT_METHOD_LABELS[payMethod] || payMethod} não podem exceder o saldo restante (${formatBRL(remainingCents)}).`);
      return;
    }
    const next = [
      ...payments,
      { method: payMethod, amount_cents: pendingInputCents, installments: payMethod === 'credito' ? payInstallments : 1 },
    ];
    setPayments(next);
    const newPaid = next.reduce((a, b) => a + b.amount_cents, 0);
    const newRem = Math.max(0, totalCents - newPaid);
    setPayValReais(newRem > 0 ? (newRem / 100).toFixed(2) : '');
  };

  const submitSale = async (
    targetStatus: 'concluida' | 'espera' | 'orcamento',
    managerCredentials?: { email: string; password: string }
  ) => {
    setPdvError('');
    let finalPayments: PaymentEntry[] = [...payments];

    if (targetStatus === 'concluida') {
      if (remainingCents > 0 && pendingInputCents > 0) {
        if (payMethod === 'fiado' && !selectedCustomer) {
          setPdvError('Vincule um cliente cadastrado (F3) antes de usar pagamento no Fiado.');
          return;
        }
        if (payMethod !== 'dinheiro' && pendingInputCents > remainingCents) {
          setPdvError(`O valor em ${PAYMENT_METHOD_LABELS[payMethod] || payMethod} não pode exceder ${formatBRL(remainingCents)}.`);
          return;
        }
        finalPayments.push({
          method: payMethod,
          amount_cents: pendingInputCents,
          installments: payMethod === 'credito' ? payInstallments : 1,
        });
      }
      const totalSubmitted = finalPayments.reduce((a, b) => a + b.amount_cents, 0);
      if (totalSubmitted < totalCents) {
        setPdvError(`Valor informado (${formatBRL(totalSubmitted)}) é menor que o total da venda (${formatBRL(totalCents)}).`);
        return;
      }
    } else {
      finalPayments = [];
    }

    setSubmitting(true);
    if (!saleIdempKeyRef.current) {
      saleIdempKeyRef.current = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pdv-${Date.now()}-${Math.random()}`;
    }
    try {
      const res = await apiFetch<{ sale: any }>('/api/pdv/sales', {
        method: 'POST',
        headers: targetStatus === 'concluida' ? { 'Idempotency-Key': saleIdempKeyRef.current } : undefined,
        body: JSON.stringify({
          status: targetStatus,
          items: cart.map((c) => ({ product_id: c.product.id, qty: c.qty, discount_cents: c.discount_cents })),
          customer_id: selectedCustomer?.id || null,
          customer_doc_note: cpfNota,
          discount_cents: saleDiscountCents,
          payments: finalPayments,
          manager_auth: managerCredentials,
          resume_sale_id: resumeSaleId,
          quote_request_id: quoteRequestId,
          fiscal_doc_type: fiscalDocType,
          delivery: deliveryEnabled
            ? { enabled: true, address: { street: deliveryAddress || 'Endereço a combinar' }, fee_cents: deliveryFeeCents }
            : { enabled: false },
        }),
      });

      saleIdempKeyRef.current = '';
      playBeep(1180, 0.14);
      setCart([]);
      setSaleDiscountCents(0);
      setSelectedCustomer(null);
      setCpfNota('');
      setDeliveryEnabled(false);
      setResumeSaleId(null);
      setQuoteRequestId(null);
      setPayModal(false);
      setMgrModalOpen(false);
      setReceiptSale(res.sale);
      setReceiptSaleId(res.sale?.id || 0);
      loadRegister();
    } catch (err: any) {
      if (err?.payload?.managerAuthRequired) {
        setMgrAction({ type: 'discount' });
        setMgrModalOpen(true);
      } else {
        setPdvError(err instanceof Error ? err.message : 'Erro ao gravar operação.');
        playBeep(220, 0.18, 'sawtooth');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/pdv/register/open', {
        method: 'POST',
        body: JSON.stringify({ initial_cents: Math.round((Number(initialReais.replace(',', '.')) || 0) * 100) }),
      });
      setOpenRegModal(false);
      loadRegister();
    } catch (err) {
      setPdvError(err instanceof Error ? err.message : 'Não foi possível abrir o caixa.');
    }
  };

  const handleCloseRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ register: any }>('/api/pdv/register/close', {
        method: 'POST',
        body: JSON.stringify({ counted_cents: Math.round((Number(countedReais.replace(',', '.')) || 0) * 100) }),
      });
      setCloseRegModal(false);
      setClosedReport(res.register);
      setRegister(null);
    } catch (err) {
      setPdvError(err instanceof Error ? err.message : 'Não foi possível fechar o caixa.');
    }
  };

  const handleApplyDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(saleDiscountVal.replace(',', '.')) || 0;
    const cents = saleDiscountType === 'percent' ? Math.round((subtotalCents * val) / 100) : Math.round(val * 100);
    setSaleDiscountCents(Math.min(subtotalCents, Math.max(0, cents)));
    setDiscountModal(false);
  };

  const handleManagerConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mgrAction) return;
    if (mgrAction.type === 'discount') {
      await submitSale('concluida', { email: mgrEmail, password: mgrPass });
    } else if (mgrAction.type === 'cancel_sale' && mgrAction.saleId) {
      try {
        await apiFetch(`/api/pdv/sales/${mgrAction.saleId}/cancel`, {
          method: 'POST',
          body: JSON.stringify({
            reason: mgrAction.reason || 'Cancelamento autorizado no PDV',
            manager_auth: { email: mgrEmail, password: mgrPass },
          }),
        });
        setMgrModalOpen(false);
        openSavedList('concluida');
        loadRegister();
      } catch (err) {
        setPdvError(err instanceof Error ? err.message : 'Senha de gerente inválida.');
      }
    }
    setMgrPass('');
  };

  return (
    <div className="pdv-shell min-h-screen bg-[var(--cor-grafite)] text-[var(--cor-branco)] flex flex-col">
      {/* Topbar PDV */}
      <header className="min-h-16 py-2 bg-[var(--cor-grafite-escuro)] border-b border-white/10 px-3 sm:px-4 flex flex-wrap items-center justify-between gap-2 sm:gap-4 no-print">
        <div className="flex items-center gap-2 sm:gap-4">
          {!standalone && <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="h-10 px-2.5 sm:px-3 rounded-[8px] bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">Painel</span>
          </button>}
          <ConstruirLogo compact />
          <div className="hidden md:block text-xs text-[#D0D5D9]">
            Operador: <strong>{user?.name}</strong> ·{' '}
            {register ? (
              <span className="text-[var(--cor-sucesso)] font-semibold">Caixa #{register.id} Aberto</span>
            ) : (
              <span className="text-[var(--cor-amarelo)] font-semibold">Caixa Fechado</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {register ? (
            <>
              <button
                type="button"
                onClick={() => setCashMovModal(true)}
                className="h-10 px-2.5 sm:px-3 rounded-[8px] bg-white/10 hover:bg-white/15 text-[11px] sm:text-xs font-semibold cursor-pointer"
              >
                Sangria<span className="hidden sm:inline">/Suprimento (F7)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCountedReais('');
                  setCloseRegModal(true);
                }}
                className="h-10 px-2.5 sm:px-3 rounded-[8px] bg-[var(--cor-erro)]/80 hover:bg-[var(--cor-erro)] text-[11px] sm:text-xs font-semibold cursor-pointer"
              >
                Fechar Caixa
              </button>
            </>
          ) : (
            user?.role !== 'vendedor' && (
              <button
                type="button"
                onClick={() => setOpenRegModal(true)}
                className="h-10 px-3 sm:px-4 rounded-[8px] bg-[var(--cor-sucesso)] text-white text-xs font-bold cursor-pointer"
              >
                Abrir Caixa
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setHelpModal(true)}
            aria-label="Ajuda e Atalhos"
            className="w-10 h-10 rounded-[8px] bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          {standalone && !installed && (
            <button type="button" onClick={openInstall} className="h-10 px-3 rounded-[8px] bg-[var(--cor-primaria)] text-[#1c2024] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Download className="w-4 h-4" /> Baixar caixa
            </button>
          )}
          {standalone && (
            <button type="button" onClick={() => logout()} className="h-10 px-3 rounded-[8px] bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer">
              Sair
            </button>
          )}
        </div>
      </header>

      {/* Alternador Mobile / Tablet (< lg) */}
      <div className="lg:hidden px-3 sm:px-4 pt-3 no-print">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[8px] bg-[var(--cor-grafite-escuro)] border border-white/10">
          <button
            type="button"
            onClick={() => setMobilePdvTab('produtos')}
            className={`h-10 rounded-[6px] text-xs font-bold cursor-pointer transicao-padrao ${
              mobilePdvTab === 'produtos' ? 'bg-[var(--cor-primaria)] text-white' : 'text-[#D0D5D9]'
            }`}
          >
            Buscar Produtos
          </button>
          <button
            type="button"
            onClick={() => setMobilePdvTab('cupom')}
            className={`h-10 rounded-[6px] text-xs font-bold cursor-pointer transicao-padrao tabular-nums ${
              mobilePdvTab === 'cupom' ? 'bg-[var(--cor-primaria)] text-white' : 'text-[#D0D5D9]'
            }`}
          >
            Cupom ({cart.length}) · {formatBRL(totalCents)}
          </button>
        </div>
      </div>

      {pdvError && (
        <div role="alert" className="fixed top-3 inset-x-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[32rem] z-[100] shadow-lg p-3 rounded-[8px] bg-[var(--cor-erro)] text-white text-sm font-semibold flex items-center justify-between gap-2 no-print">
          <span>{pdvError}</span>
          <button type="button" onClick={() => setPdvError('')} className="underline text-xs cursor-pointer shrink-0">
            Fechar
          </button>
        </div>
      )}

      {/* Corpo Principal PDV */}
      <div className="flex-1 p-3 sm:p-4 pb-24 lg:pb-4 grid grid-cols-1 lg:grid-cols-12 gap-4 no-print">
        {/* Esquerda: Busca + Sugestões rápidas */}
        <div className={`lg:col-span-5 flex-col gap-4 ${mobilePdvTab === 'produtos' ? 'flex' : 'hidden lg:flex'}`}>
          <div className="bg-[var(--cor-grafite-escuro)] border border-white/10 rounded-[8px] p-4 space-y-3">
            <label className="block text-xs font-semibold text-[#D0D5D9]">
              Leitor de Código de Barras / SKU / Nome (use <span className="text-[var(--cor-amarelo)]">5*SKU</span> para multiplicar)
            </label>
            <div className="relative">
              <Search className="w-5 h-5 text-[var(--cor-primaria)] absolute left-3.5 top-3.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Bipe o código ou digite o produto (F2)..."
                className="w-full h-12 pl-11 pr-4 rounded-[8px] bg-white text-[var(--cor-texto)] font-medium text-sm focus:outline-none"
              />
            </div>

            {/* Lista de produtos encontrados */}
            <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1">
              {suggestions.map((p) => {
                const noStock = !p.allow_negative_stock && p.available_stock <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={noStock}
                    onClick={() => addProductToCart(p, 1)}
                    className={`w-full p-3 rounded-[8px] border text-left flex items-center justify-between gap-3 transicao-padrao cursor-pointer ${
                      noStock
                        ? 'border-white/5 bg-white/5 opacity-45 cursor-not-allowed'
                        : 'border-white/10 bg-[var(--cor-grafite)] hover:border-[var(--cor-primaria)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-[#D0D5D9] font-mono-num">
                        {p.sku} · Estoque: <strong className={p.available_stock <= 5 ? 'text-[var(--cor-amarelo)]' : 'text-[var(--cor-sucesso)]'}>{formatQtyBR(p.available_stock)} {p.unit}</strong>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-[var(--cor-amarelo)] tabular-nums">
                        {formatBRL(p.effective_price_cents)}
                      </div>
                      <div className="text-[10px] text-[#D0D5D9]">/{p.unit}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ações Rápidas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setCustomerModal(true)}
              className="h-12 px-3 rounded-[8px] bg-[var(--cor-grafite-escuro)] border border-white/15 hover:border-[var(--cor-primaria)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" />
              <span className="truncate">{selectedCustomer ? selectedCustomer.name : 'Cliente / Fiado (F3)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDiscountModal(true)}
              className="h-12 px-3 rounded-[8px] bg-[var(--cor-grafite-escuro)] border border-white/15 hover:border-[var(--cor-primaria)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" /> Desconto (F4)
            </button>
            <button
              type="button"
              onClick={() => (cart.length > 0 ? submitSale('espera') : openSavedList('espera'))}
              className="h-12 px-3 rounded-[8px] bg-[var(--cor-grafite-escuro)] border border-white/15 hover:border-[var(--cor-primaria)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <PauseCircle className="w-4 h-4 text-[var(--cor-amarelo)] shrink-0" /> {cart.length > 0 ? 'Pausar Venda (F5)' : 'Retomar Espera (F5)'}
            </button>
            <button
              type="button"
              onClick={() => (cart.length > 0 ? submitSale('orcamento') : openSavedList('orcamento'))}
              className="h-12 px-3 rounded-[8px] bg-[var(--cor-grafite-escuro)] border border-white/15 hover:border-[var(--cor-primaria)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-[var(--cor-amarelo)] shrink-0" /> {cart.length > 0 ? 'Salvar Orçamento (F6)' : 'Ver Orçamentos (F6)'}
            </button>
            <button
              type="button"
              onClick={openSiteQuotes}
              className="sm:col-span-4 lg:col-span-2 h-10 px-3 rounded-[8px] bg-[var(--cor-grafite-escuro)] border border-white/15 hover:border-[var(--cor-primaria)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-[var(--cor-sucesso)] shrink-0" />
              {quoteRequestId ? `Convertendo Orçamento do Site #${quoteRequestId}` : 'Importar Orçamento do Site'}
            </button>
          </div>
        </div>

        {/* Direita: Cupom em Aberto + Total Gigante Amarelo */}
        <div className={`lg:col-span-7 flex-col justify-between bg-[var(--cor-grafite-escuro)] border border-white/10 rounded-[8px] overflow-hidden ${mobilePdvTab === 'cupom' ? 'flex' : 'hidden lg:flex'}`}>
          {/* Cliente & Entrega info */}
          <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              Cliente: <strong className="text-[var(--cor-amarelo)]">{selectedCustomer ? selectedCustomer.name : 'Consumidor Final'}</strong>
              {selectedCustomer && (
                <span className="ml-2 text-[#D0D5D9] tabular-nums">
                  (Disp. Fiado: {formatBRL(Math.max(0, selectedCustomer.credit_limit_cents - selectedCustomer.debt_balance_cents))})
                </span>
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={deliveryEnabled}
                onChange={(e) => setDeliveryEnabled(e.target.checked)}
                className="accent-[var(--cor-primaria)]"
              />
              <Truck className="w-3.5 h-3.5 text-[var(--cor-primaria)]" /> Gerar Entrega
            </label>
          </div>

          {deliveryEnabled && (
            <div className="px-4 py-2 bg-white/5 border-b border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Endereço da entrega..."
                className="sm:col-span-2 h-9 px-3 rounded bg-white text-[var(--cor-texto)]"
              />
              <input
                value={deliveryFeeReais}
                onChange={(e) => setDeliveryFeeReais(e.target.value)}
                placeholder="Taxa entrega (R$)"
                className="h-9 px-3 rounded bg-white text-[var(--cor-texto)] tabular-nums"
              />
            </div>
          )}

          {/* Lista de Itens */}
          <div className="flex-1 overflow-y-auto min-h-[260px] max-h-[380px] divide-y divide-white/10">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center text-[#C7CDD1]">
                <Search className="w-10 h-10 mb-2 opacity-70" />
                <p className="text-sm font-medium">Caixa livre — Bipe ou selecione produtos ao lado</p>
              </div>
            ) : (
              cart.map((line, idx) => (
                <div
                  key={line.product.id}
                  onClick={() => setSelectedIdx(idx)}
                  className={`px-3 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 cursor-pointer ${
                    selectedIdx === idx ? 'bg-[var(--cor-primaria)]/20' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white truncate">
                      {idx + 1}. {line.product.name}
                    </div>
                    <div className="text-xs text-[#D0D5D9] font-mono-num">
                      {formatBRL(line.product.effective_price_cents)} / {line.product.unit}
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <div className="inline-flex items-center bg-white rounded overflow-hidden">
                      <input
                        type="number"
                        step={line.product.allow_fraction ? '0.1' : '1'}
                        min={line.product.allow_fraction ? '0.1' : '1'}
                        value={line.qty}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          const minQ = line.product.allow_fraction ? 0.1 : 1;
                          const q = line.product.allow_fraction
                            ? Math.max(minQ, Math.round((raw || minQ) * 100) / 100)
                            : Math.max(1, Math.round(raw || 1));
                          setCart((prev) => prev.map((c, i) => (i === idx ? { ...c, qty: q } : c)));
                        }}
                        className="w-16 h-9 px-2 bg-white text-[var(--cor-texto)] text-center font-bold text-sm tabular-nums focus:outline-none"
                      />
                      <span className="pr-2 text-[11px] font-semibold text-[var(--cor-texto-suave)]">{line.product.unit}</span>
                    </div>
                    <span className="sm:w-24 text-right font-bold text-sm font-mono-num text-[var(--cor-amarelo)] ml-auto sm:ml-0">
                      {formatBRL(lineTotalCents(line.product.effective_price_cents, line.qty) - line.discount_cents)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCart((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      aria-label="Remover item"
                      className="p-2 text-[#FCA5A5] hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Rodapé Totais + Botão Finalizar Laranja */}
          <div className="p-5 bg-[#1B1E21] border-t border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 text-xs text-[#D0D5D9]">
                <div>Subtotal: <strong className="tabular-nums">{formatBRL(subtotalCents)}</strong></div>
                {saleDiscountCents > 0 && (
                  <div className="text-[var(--cor-sucesso)]">Desconto: <strong className="tabular-nums">- {formatBRL(saleDiscountCents)}</strong></div>
                )}
                {deliveryFeeCents > 0 && (
                  <div>Frete entrega: <strong className="tabular-nums">+ {formatBRL(deliveryFeeCents)}</strong></div>
                )}
              </div>

              <div className="text-right">
                <div className="text-xs uppercase tracking-wider text-[#D0D5D9]">TOTAL A PAGAR</div>
                <div className="text-4xl sm:text-5xl font-bold font-mono-num text-[var(--cor-amarelo)] leading-none mt-1">
                  {formatBRL(totalCents)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => openSavedList('concluida')}
                className="h-14 rounded-[8px] bg-white/10 hover:bg-white/15 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <XCircle className="w-4 h-4 text-[#FCA5A5]" /> Cancelar / Reimprimir (F9)
              </button>
              <button
                type="button"
                onClick={openPaymentModal}
                disabled={cart.length === 0}
                className="sm:col-span-2 h-14 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] disabled:opacity-40 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer transicao-padrao"
              >
                <DollarSign className="w-5 h-5" /> Finalizar Pagamento (F10)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Barra Fixa Mobile/Tablet (< lg) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#1B1E21] border-t border-white/15 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 no-print">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#D0D5D9]">Total ({cart.length} {cart.length === 1 ? 'item' : 'itens'})</div>
          <div className="text-xl font-bold font-mono-num text-[var(--cor-amarelo)] leading-tight tabular-nums">
            {formatBRL(totalCents)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {mobilePdvTab === 'produtos' && (
            <button
              type="button"
              onClick={() => setMobilePdvTab('cupom')}
              className="h-11 px-3.5 rounded-[8px] bg-white/10 text-white text-xs font-semibold cursor-pointer"
            >
              Ver Cupom
            </button>
          )}
          <button
            type="button"
            onClick={openPaymentModal}
            disabled={cart.length === 0}
            className="h-11 px-4 sm:px-5 rounded-[8px] bg-[var(--cor-primaria)] disabled:opacity-40 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <DollarSign className="w-4 h-4" /> Pagar
          </button>
        </div>
      </div>

      {/* Barra Inferior de Atalhos (Desktop/Tablet com teclado) */}
      <footer className="hidden md:flex bg-[#1B1E21] border-t border-white/10 px-4 py-2 text-[11px] text-[#D0D5D9] flex-wrap items-center justify-center gap-x-4 gap-y-1 no-print">
        <span><strong>F1</strong> Ajuda</span>
        <span><strong>F2</strong> Buscar</span>
        <span><strong>F3</strong> Cliente</span>
        <span><strong>F4</strong> Desconto</span>
        <span><strong>F5</strong> Espera</span>
        <span><strong>F6</strong> Orçamento</span>
        <span><strong>F7</strong> Sangria/Suprimento</span>
        <span><strong>F8</strong> Excluir Item</span>
        <span><strong>F9</strong> Cancelar/Reimprimir</span>
        <span><strong>F10</strong> Pagamento</span>
        <span><strong>F11</strong> Tela Cheia</span>
        <span><strong>ESC</strong> Voltar</span>
      </footer>

      <Modal open={installHelp} onClose={() => setInstallHelp(false)} title="Instalar o caixa neste computador">
        {!installAllowed ? (
          <form onSubmit={confirmInstallPassword} className="space-y-3 text-sm">
            {installError && <p role="alert" className="font-medium text-[var(--cor-erro)]">{installError}</p>}
            <label className="block text-xs font-semibold">Digite sua senha para baixar
              <input type="password" required autoFocus autoComplete="current-password" value={installPassword} onChange={(e) => setInstallPassword(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-base" />
            </label>
            <button type="submit" className="w-full h-11 rounded-[8px] bg-[var(--cor-primaria)] text-[#1c2024] font-bold cursor-pointer">Liberar download</button>
          </form>
        ) : (
          <div className="space-y-3 text-sm">
            {installPrompt ? (
              <button type="button" onClick={installPdv} className="w-full h-11 rounded-[8px] bg-[var(--cor-sucesso)] text-white font-bold cursor-pointer">Instalar agora</button>
            ) : (
              <p>Abra este endereço no Google Chrome ou no Microsoft Edge. No menu do navegador, escolha a opção de instalar este site como aplicativo.</p>
            )}
            <p>O caixa instalado continua usando o mesmo estoque do site e precisa de conexão com o servidor da loja.</p>
          </div>
        )}
      </Modal>

      {/* Modal Abertura de Caixa */}
      <Modal open={openRegModal} onClose={() => setOpenRegModal(false)} title="Abertura de Caixa — PDV">
        <form onSubmit={handleOpenRegister} className="space-y-4 text-xs text-[var(--cor-texto)]">
          <p className="text-[var(--cor-texto-suave)]">Informe o fundo de troco inicial em dinheiro para abrir o turno do caixa.</p>
          <div>
            <label className="block font-semibold text-[var(--cor-texto)] mb-1">Valor Inicial em Dinheiro (R$)</label>
            <input required value={initialReais} onChange={(e) => setInitialReais(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-base font-bold tabular-nums" />
          </div>
          <button type="submit" className="w-full h-11 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-bold text-sm cursor-pointer">
            Confirmar Abertura de Caixa
          </button>
        </form>
      </Modal>

      {/* Modal Fechamento de Caixa */}
      <Modal open={closeRegModal} onClose={() => setCloseRegModal(false)} title="Fechamento de Caixa">
        {register && (
          <form onSubmit={handleCloseRegister} className="space-y-4 text-xs text-[var(--cor-texto)]">
            <div className="p-3 rounded-[8px] bg-[var(--cor-fundo)] space-y-1.5 text-[var(--cor-texto)]">
              <div className="flex justify-between"><span>Vendas realizadas no turno:</span><strong>{salesSummary?.count || 0}</strong></div>
              <div className="flex justify-between"><span>Faturamento total do turno:</span><strong className="tabular-nums">{formatBRL(salesSummary?.total_cents || 0)}</strong></div>
              {(salesSummary?.by_operator || []).length > 0 && (
                <div className="pt-1.5 border-t border-[var(--cor-borda)] space-y-1">
                  <div className="font-semibold text-[11px] text-[var(--cor-texto-suave)]">Resumo por Operador:</div>
                  {(salesSummary?.by_operator || []).map((op) => (
                    <div key={op.name} className="flex justify-between text-[11px]">
                      <span>{op.name} ({op.count} venda(s))</span>
                      <strong className="tabular-nums">{formatBRL(op.total_cents)}</strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-between text-sm pt-1 border-t border-[var(--cor-borda)]">
                <span>Saldo esperado em dinheiro:</span>
                <strong className="text-[var(--cor-primaria)] tabular-nums">{formatBRL(register.expected_cents)}</strong>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[var(--cor-texto)] mb-1">Valor Contado na Gaveta (R$)</label>
              <input required value={countedReais} onChange={(e) => setCountedReais(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-base font-bold tabular-nums" />
            </div>
            <button type="submit" className="w-full h-11 rounded-[8px] bg-[var(--cor-erro)] text-white font-bold text-sm cursor-pointer">
              Encerrar Turno e Gerar Conferência
            </button>
          </form>
        )}
      </Modal>

      {/* Modal Relatório de Caixa Fechado */}
      <Modal
        open={Boolean(closedReport)}
        onClose={() => {
          setClosedReport(null);
          setPrintNotice('');
        }}
        title="Conferência de Fechamento de Caixa"
      >
        {closedReport && (
          <div className="space-y-3 text-xs text-[var(--cor-texto)]">
            <div className="p-4 rounded-[8px] bg-[var(--cor-fundo)] space-y-1.5 text-[var(--cor-texto)]">
              <div className="flex justify-between"><span>Operador:</span><strong>{closedReport.operator_name}</strong></div>
              <div className="flex justify-between"><span>Esperado em dinheiro:</span><strong className="tabular-nums">{formatBRL(closedReport.expected_cents)}</strong></div>
              <div className="flex justify-between"><span>Valor contado:</span><strong className="tabular-nums">{formatBRL(closedReport.counted_cents)}</strong></div>
              <div className="flex justify-between text-sm pt-2 border-t border-[var(--cor-borda)]">
                <span>Diferença:</span>
                <strong className={`tabular-nums ${closedReport.difference_cents === 0 ? 'text-[var(--cor-sucesso)]' : 'text-[var(--cor-erro)]'}`}>
                  {formatBRL(closedReport.difference_cents)}
                </strong>
              </div>
            </div>
            {printNotice && (
              <div className="p-2.5 rounded-[8px] bg-[var(--cor-primaria-suave)] border border-[var(--cor-primaria)]/30 text-[var(--cor-texto)] text-[11px] font-medium">
                {printNotice}
              </div>
            )}
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => handlePrintAction(buildClosedReportDoc(closedReport))}
                className="flex-1 h-10 rounded-[8px] bg-[var(--cor-grafite)] text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Imprimir Fechamento
              </button>
              <button
                type="button"
                onClick={() => {
                  const fname = downloadPrintPdf(buildClosedReportDoc(closedReport));
                  setPrintNotice(`Arquivo "${fname}" baixado com sucesso.`);
                }}
                className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Pagamento Dividido (F10) */}
      <Modal open={payModal} onClose={() => setPayModal(false)} title="Pagamento da Venda (Pagamento Dividido)" maxWidth="max-w-xl">
        <div className="space-y-4 text-xs text-[var(--cor-texto)]">
          <div className="p-4 rounded-[8px] bg-[var(--cor-grafite)] text-white flex flex-wrap justify-between items-center gap-3">
            <div>
              <div className="text-[11px] text-[#D0D5D9]">Total da Venda</div>
              <div className="text-2xl font-bold font-mono-num text-[var(--cor-amarelo)] tabular-nums">{formatBRL(totalCents)}</div>
              {paidCents > 0 && (
                <div className="text-[11px] text-[#D0D5D9] mt-0.5 tabular-nums">
                  Já lançado: <strong>{formatBRL(paidCents)}</strong> · Restante: <strong>{formatBRL(remainingCents)}</strong>
                </div>
              )}
            </div>
            <div className="text-right ml-auto">
              <div className="text-[11px] text-[#D0D5D9]">
                {projectedRemainingCents > 0 ? 'Falta Pagar (com valor digitado)' : projectedChangeCents > 0 ? 'Troco Previsto' : 'Pagamento Completo'}
              </div>
              <div
                className={`text-2xl font-bold font-mono-num tabular-nums ${
                  projectedRemainingCents > 0
                    ? 'text-[var(--cor-primaria)]'
                    : projectedChangeCents > 0
                      ? 'text-[#4ADE80]'
                      : 'text-[#4ADE80]'
                }`}
              >
                {projectedRemainingCents > 0
                  ? formatBRL(projectedRemainingCents)
                  : formatBRL(projectedChangeCents || changeCents)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(
              [
                { id: 'dinheiro', label: 'Dinheiro' },
                { id: 'pix', label: 'PIX QR Code' },
                { id: 'pix_maquininha', label: 'PIX Maquininha' },
                { id: 'debito', label: 'Cartão Débito' },
                { id: 'credito', label: 'Cartão Crédito' },
                { id: 'fiado', label: 'Fiado (Cliente)' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPayMethod(m.id);
                  setPdvError('');
                  if (m.id !== 'dinheiro' && remainingCents > 0) {
                    setPayValReais((remainingCents / 100).toFixed(2));
                  }
                }}
                className={`h-11 px-2.5 rounded-[6px] border font-semibold text-xs cursor-pointer transicao-padrao ${
                  payMethod === m.id
                    ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]'
                    : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] hover:border-[var(--cor-primaria)]/60'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {payMethod === 'pix' && (
            <div className="p-3 rounded-[8px] bg-[var(--cor-fundo)] text-[var(--cor-texto)] flex items-center gap-3 border border-[var(--cor-borda)]">
              <QrCode className="w-11 h-11 text-[var(--cor-grafite)] shrink-0" />
              <div>
                <div className="font-bold">PIX recebido no banco</div>
                <div className="text-[var(--cor-texto-suave)]">Confirme o recebimento no banco antes de registrar o pagamento.</div>
              </div>
            </div>
          )}

          {payMethod === 'pix_maquininha' && (
            <div className="p-3 rounded-[8px] bg-[var(--cor-primaria-suave)] text-[var(--cor-texto)] border border-[var(--cor-primaria)]/25">
              <div className="font-bold">PIX na Maquininha</div>
              <div className="text-[var(--cor-texto-suave)]">
                Selecione a opção <strong>PIX</strong> na maquininha no valor de{' '}
                <strong className="text-[var(--cor-texto)] tabular-nums">{formatBRL(pendingInputCents || remainingCents)}</strong> e confirme após o comprovante.
              </div>
            </div>
          )}

          {payMethod === 'dinheiro' && remainingCents > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--cor-texto-suave)] mr-1">Atalhos em dinheiro:</span>
                <button
                  type="button"
                  onClick={() => setPayValReais((remainingCents / 100).toFixed(2))}
                  className="h-7 px-2.5 rounded border border-[var(--cor-borda)] bg-[var(--cor-fundo)] hover:border-[var(--cor-primaria)] text-[var(--cor-texto)] font-semibold tabular-nums cursor-pointer"
                >
                  Exato ({formatBRL(remainingCents)})
                </button>
                {[2000, 5000, 10000, 20000].map((noteCents) => (
                  <button
                    key={noteCents}
                    type="button"
                    onClick={() => setPayValReais((noteCents / 100).toFixed(2))}
                    className="h-7 px-2.5 rounded border border-[var(--cor-borda)] bg-white hover:border-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-suave)] text-[var(--cor-texto)] font-semibold tabular-nums cursor-pointer"
                  >
                    {formatBRL(noteCents)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              autoFocus
              onFocus={(e) => e.target.select()}
              value={payValReais}
              onChange={(e) => setPayValReais(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (!submitting && projectedRemainingCents === 0 && !invalidElectronicOverpay) submitSale('concluida');
                else addPaymentEntry();
              }}
              placeholder="Valor recebido / a adicionar (R$)"
              className="w-full sm:flex-1 min-w-0 h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-base font-bold tabular-nums"
            />
            {payMethod === 'credito' && (
              <select
                value={payInstallments}
                onChange={(e) => setPayInstallments(Number(e.target.value))}
                className="h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold"
              >
                {[1, 2, 3, 4, 5, 6, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}x
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={addPaymentEntry}
              disabled={pendingInputCents <= 0 || invalidElectronicOverpay}
              className="h-11 px-4 rounded-[8px] bg-[var(--cor-grafite)] disabled:opacity-40 text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" /> Adicionar
            </button>
          </div>

          {/* Prévia imediata do troco para o valor digitado */}
          {remainingCents > 0 && pendingInputCents > 0 && (
            <div
              className={`p-3 rounded-[8px] border flex flex-wrap items-center justify-between gap-2 text-xs font-semibold ${
                invalidElectronicOverpay
                  ? 'bg-[var(--cor-erro)]/10 border-[var(--cor-erro)]/40 text-[var(--cor-erro)]'
                  : projectedChangeCents > 0
                    ? 'bg-[var(--cor-sucesso)]/12 border-[var(--cor-sucesso)]/40 text-[var(--cor-texto)]'
                    : 'bg-[var(--cor-fundo)] border-[var(--cor-borda)] text-[var(--cor-texto)]'
              }`}
            >
              {invalidElectronicOverpay ? (
                <span>
                  O valor digitado ({formatBRL(pendingInputCents)}) excede o restante ({formatBRL(remainingCents)}) para{' '}
                  {PAYMENT_METHOD_LABELS[payMethod] || payMethod}.
                </span>
              ) : payMethod === 'dinheiro' && pendingInputCents > remainingCents ? (
                <>
                  <span>
                    Recebendo <strong className="tabular-nums">{formatBRL(pendingInputCents)}</strong> em dinheiro para restante de{' '}
                    <strong className="tabular-nums">{formatBRL(remainingCents)}</strong>:
                  </span>
                  <span className="text-sm font-bold text-[var(--cor-sucesso)] tabular-nums">
                    Troco: {formatBRL(projectedChangeCents)}
                  </span>
                </>
              ) : projectedRemainingCents > 0 ? (
                <>
                  <span>Após adicionar {formatBRL(pendingInputCents)} ({PAYMENT_METHOD_LABELS[payMethod] || payMethod}):</span>
                  <span className="font-bold text-[var(--cor-primaria)] tabular-nums">
                    Ainda faltará {formatBRL(projectedRemainingCents)}
                  </span>
                </>
              ) : (
                <>
                  <span>Valor exato para quitar a venda ({PAYMENT_METHOD_LABELS[payMethod] || payMethod}):</span>
                  <span className="font-bold text-[var(--cor-sucesso)] tabular-nums">Sem troco (R$ 0,00)</span>
                </>
              )}
            </div>
          )}

          {payments.length > 0 && (
            <div className="border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] rounded-[8px] divide-y divide-[var(--cor-borda)]">
              {payments.map((p, idx) => (
                <div key={idx} className="px-3 py-2 flex items-center justify-between">
                  <span className="font-semibold">
                    {PAYMENT_METHOD_LABELS[p.method] || p.method}
                    {p.method === 'credito' && p.installments && p.installments > 1 ? ` (${p.installments}x)` : ''}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums">{formatBRL(p.amount_cents)}</span>
                    <button type="button" onClick={() => setPayments((prev) => prev.filter((_, i) => i !== idx))} className="text-[var(--cor-erro)] font-semibold cursor-pointer">
                      Remover
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[var(--cor-texto)] mb-1">CPF/CNPJ na Nota (Opcional)</label>
              <input value={cpfNota} onChange={(e) => setCpfNota(formatCpfCnpjInput(e.target.value))} placeholder="000.000.000-00" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-[var(--cor-texto)] mb-1">Documento na Saída</label>
              <select
                value={fiscalDocType}
                onChange={(e) => setFiscalDocType(e.target.value as 'CUPOM_NAO_FISCAL' | 'NFC-e')}
                className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold"
              >
                <option value="CUPOM_NAO_FISCAL">Comprovante Não Fiscal</option>
                <option value="NFC-e">Solicitar NFC-e (SEFAZ)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting || projectedRemainingCents > 0 || invalidElectronicOverpay || (payments.length === 0 && pendingInputCents <= 0)}
            onClick={() => submitSale('concluida')}
            className="w-full h-12 rounded-[8px] bg-[var(--cor-sucesso)] hover:bg-[#1B8A49] disabled:opacity-40 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5" />{' '}
            {submitting
              ? 'Registrando Venda...'
              : projectedChangeCents > 0
                ? `Confirmar Venda · Troco ${formatBRL(projectedChangeCents)}`
                : 'Confirmar e Emitir Comprovante'}
          </button>
        </div>
      </Modal>

      {/* Modal Cliente / Cadastro Rápido (F3) */}
      <Modal open={customerModal} onClose={() => setCustomerModal(false)} title="Vincular Cliente (F3)" maxWidth="max-w-lg">
        <div className="space-y-4 text-xs text-[var(--cor-texto)]">
          <input
            value={custQuery}
            onChange={(e) => setCustQuery(e.target.value)}
            placeholder="Buscar cliente por nome, CPF/CNPJ ou telefone..."
            className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-sm"
          />
          <div className="max-h-48 overflow-y-auto divide-y divide-[var(--cor-borda)] border border-[var(--cor-borda)] rounded-[8px] bg-white">
            <button
              type="button"
              onClick={() => {
                setSelectedCustomer(null);
                setCustomerModal(false);
              }}
              className="w-full px-3 py-2.5 text-left font-semibold bg-white text-[var(--cor-texto)] hover:bg-[var(--cor-fundo)] cursor-pointer"
            >
              Consumidor Final (Sem vínculo)
            </button>
            {custResults.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCustomer(c);
                  setCustomerModal(false);
                }}
                className="w-full px-3 py-2.5 text-left bg-white text-[var(--cor-texto)] hover:bg-[var(--cor-primaria-suave)] flex justify-between items-center cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-[var(--cor-texto)]">{c.name}</div>
                  <div className="text-[var(--cor-texto-suave)]">{c.document} · {c.phone}</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-[var(--cor-sucesso)] font-semibold">Lim.: {formatBRL(c.credit_limit_cents)}</div>
                  {c.debt_balance_cents > 0 && <div className="text-[var(--cor-erro)] font-semibold">Déb.: {formatBRL(c.debt_balance_cents)}</div>}
                </div>
              </button>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await apiFetch<{ customer: Customer }>('/api/pdv/customers/quick', {
                method: 'POST',
                body: JSON.stringify({ name: quickCustName, document: quickCustDoc, phone: quickCustPhone }),
              });
              setSelectedCustomer(res.customer);
              setQuickCustName('');
              setQuickCustDoc('');
              setQuickCustPhone('');
              setCustomerModal(false);
            }}
            className="pt-3 border-t border-[var(--cor-borda)] space-y-2"
          >
            <div className="font-bold text-[var(--cor-texto)] flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-[var(--cor-primaria)]" /> Cadastro Rápido
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input required value={quickCustName} onChange={(e) => setQuickCustName(e.target.value)} placeholder="Nome" className="h-9 px-2.5 rounded border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]" />
              <input required value={quickCustDoc} onChange={(e) => setQuickCustDoc(formatCpfCnpjInput(e.target.value))} placeholder="CPF/CNPJ" className="h-9 px-2.5 rounded border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]" />
              <input value={quickCustPhone} onChange={(e) => setQuickCustPhone(formatPhoneInput(e.target.value))} placeholder="Telefone" className="h-9 px-2.5 rounded border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]" />
            </div>
            <button type="submit" className="h-9 px-4 rounded bg-[var(--cor-grafite)] text-white font-semibold cursor-pointer">
              Cadastrar e Vincular
            </button>
          </form>
        </div>
      </Modal>

      {/* Modal Desconto (F4) */}
      <Modal open={discountModal} onClose={() => setDiscountModal(false)} title="Aplicar Desconto na Venda (F4)">
        <form onSubmit={handleApplyDiscount} className="space-y-3 text-xs text-[var(--cor-texto)]">
          <div className="flex gap-2">
            <button type="button" onClick={() => setSaleDiscountType('percent')} className={`flex-1 h-10 rounded border font-semibold cursor-pointer ${saleDiscountType === 'percent' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>Percentual (%)</button>
            <button type="button" onClick={() => setSaleDiscountType('fixed')} className={`flex-1 h-10 rounded border font-semibold cursor-pointer ${saleDiscountType === 'fixed' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>Valor Fixo (R$)</button>
          </div>
          <input required value={saleDiscountVal} onChange={(e) => setSaleDiscountVal(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-base font-bold tabular-nums" />
          <p className="text-[var(--cor-texto-suave)]">Descontos acima do limite do perfil exigem autorização de gerente no fechamento.</p>
          <button type="submit" className="w-full h-10 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Aplicar Desconto</button>
        </form>
      </Modal>

      {/* Modal Autorização Gerencial */}
      <Modal open={mgrModalOpen} onClose={() => setMgrModalOpen(false)} title="Autorização de Gerente Necessária">
        <form onSubmit={handleManagerConfirm} className="space-y-3 text-xs text-[var(--cor-texto)]">
          <div className="p-3 rounded bg-[var(--cor-amarelo)]/20 text-[var(--cor-texto)] flex items-center gap-2 font-medium">
            <Lock className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" />
            <span>Esta operação excede o limite do operador e requer senha gerencial.</span>
          </div>
          <input required type="email" value={mgrEmail} onChange={(e) => setMgrEmail(e.target.value)} placeholder="E-mail Gerente/Admin" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-sm" />
          <input required type="password" value={mgrPass} onChange={(e) => setMgrPass(e.target.value)} placeholder="Senha gerencial" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-sm" />
          <button type="submit" className="w-full h-10 rounded-[8px] bg-[var(--cor-primaria)] text-white font-bold cursor-pointer">Autorizar e Prosseguir</button>
        </form>
      </Modal>

      {/* Modal Sangria / Suprimento (F7) */}
      <Modal open={cashMovModal} onClose={() => setCashMovModal(false)} title="Sangria e Suprimento de Caixa (F7)">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch('/api/pdv/register/movement', {
                method: 'POST',
                body: JSON.stringify({
                  type: cashMovType,
                  amount_cents: Math.round((Number(cashMovVal.replace(',', '.')) || 0) * 100),
                  reason: cashMovReason,
                }),
              });
              setCashMovModal(false);
              setCashMovVal('');
              setCashMovReason('');
              loadRegister();
            } catch (err) {
              setPdvError(err instanceof Error ? err.message : 'Não foi possível registrar o movimento.');
            }
          }}
          className="space-y-3 text-xs text-[var(--cor-texto)]"
        >
          <div className="flex gap-2">
            <button type="button" onClick={() => setCashMovType('sangria')} className={`flex-1 h-10 rounded border font-semibold cursor-pointer ${cashMovType === 'sangria' ? 'border-[var(--cor-erro)] bg-[var(--cor-erro)]/10 text-[var(--cor-erro)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>Sangria (Retirada)</button>
            <button type="button" onClick={() => setCashMovType('suprimento')} className={`flex-1 h-10 rounded border font-semibold cursor-pointer ${cashMovType === 'suprimento' ? 'border-[var(--cor-sucesso)] bg-[var(--cor-sucesso)]/10 text-[var(--cor-sucesso)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>Suprimento (Reforço)</button>
          </div>
          <input required value={cashMovVal} onChange={(e) => setCashMovVal(e.target.value)} placeholder="Valor (R$)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-sm tabular-nums" />
          <input required value={cashMovReason} onChange={(e) => setCashMovReason(e.target.value)} placeholder="Motivo obrigatório" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-sm" />
          <button type="submit" className="w-full h-10 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Registrar</button>
        </form>
      </Modal>

      {/* Modal Vendas em Espera / Orçamentos / Concluídas */}
      <Modal
        open={Boolean(heldModal)}
        onClose={() => setHeldModal(null)}
        title={heldModal === 'espera' ? 'Vendas em Espera (F5)' : heldModal === 'orcamento' ? 'Orçamentos Salvos (F6)' : 'Últimas Vendas — Reimprimir / Cancelar (F9)'}
        maxWidth="max-w-2xl"
      >
        <div className="divide-y divide-[var(--cor-borda)] text-xs text-[var(--cor-texto)] max-h-96 overflow-y-auto">
          {savedSales.length === 0 ? (
            <p className="py-6 text-center text-[var(--cor-texto-suave)]">Nenhum registro encontrado.</p>
          ) : (
            savedSales.map((s) => (
              <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono-num font-bold text-[var(--cor-texto)]">#{s.sale_number} · {s.customer_name}</div>
                  <div className="text-[var(--cor-texto-suave)]">{formatDateTimeBR(s.created_at)} · {s.items.length} item(ns)</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm tabular-nums text-[var(--cor-texto)]">{formatBRL(s.total_cents)}</span>
                  {heldModal !== 'concluida' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const loadedLines: PdvCartLine[] = [];
                        for (const it of s.items) {
                          const r = await apiFetch<{ items: PdvProduct[] }>(`/api/pdv/products/search?q=${encodeURIComponent(it.sku)}`);
                          if (r.items[0]) loadedLines.push({ product: r.items[0], qty: it.qty, discount_cents: it.discount_cents || 0 });
                        }
                        setCart(loadedLines);
                        setResumeSaleId(s.id);
                        setHeldModal(null);
                      }}
                      className="h-8 px-3 rounded bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer"
                    >
                      Retomar no Caixa
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setHeldModal(null);
                          setReceiptSale(s);
                        }}
                        className="h-8 px-3 rounded bg-[var(--cor-grafite)] text-white font-semibold cursor-pointer"
                      >
                        Cupom
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHeldModal(null);
                          setMgrAction({ type: 'cancel_sale', saleId: s.id, reason: 'Cancelado pelo operador no PDV' });
                          setMgrModalOpen(true);
                        }}
                        className="h-8 px-3 rounded border border-[var(--cor-erro)] bg-white text-[var(--cor-erro)] font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Modal Comprovante 80mm / A4 */}
      <Modal
        open={Boolean(receiptSale)}
        onClose={() => {
          setReceiptSale(null);
          setPrintNotice('');
        }}
        title="Comprovante de Venda (Não Fiscal)"
        maxWidth="max-w-lg"
      >
        {receiptSale && (
          <div className="space-y-4 text-[var(--cor-texto)]">
            <div className="flex gap-2 no-print">
              <button type="button" onClick={() => setReceiptMode('80mm')} className={`flex-1 h-9 rounded border text-xs font-semibold cursor-pointer ${receiptMode === '80mm' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>
                Térmica 80mm
              </button>
              <button type="button" onClick={() => setReceiptMode('a4')} className={`flex-1 h-9 rounded border text-xs font-semibold cursor-pointer ${receiptMode === 'a4' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]' : 'border-[var(--cor-borda)] bg-white text-[var(--cor-texto)]'}`}>
                Formato A4
              </button>
            </div>

            <div className={`${receiptMode === '80mm' ? 'cupom-80mm max-w-[300px] mx-auto font-mono-num text-[11px]' : 'text-xs'} border border-[var(--cor-borda)] p-4 bg-white text-[var(--cor-texto)] rounded-[8px] space-y-2`}>
              <div className="text-center border-b border-dashed border-[var(--cor-borda)] pb-2">
                <div className="font-bold text-sm text-[var(--cor-texto)]">DEPÓSITO CONSTRUIR</div>
                <div>Da fundação ao acabamento · CNPJ 12.345.678/0001-90</div>
                <div>Av. Brasil, 1450 - São Paulo/SP</div>
                <div className="font-bold mt-1">VENDA #{receiptSale.sale_number} · {receiptSale.status.toUpperCase()}</div>
                <div>{formatDateTimeBR(receiptSale.created_at)}</div>
              </div>

              <div className="border-b border-dashed border-[var(--cor-borda)] pb-2">
                <div>Cliente: {receiptSale.customer_name}</div>
                {receiptSale.customer_doc_note && <div>CPF/CNPJ Nota: {receiptSale.customer_doc_note}</div>}
                <div>Operador: {receiptSale.operator_name}</div>
              </div>

              <div className="space-y-1 border-b border-dashed border-[var(--cor-borda)] pb-2">
                {(receiptSale.items || []).map((it: any, idx: number) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="truncate">{formatQtyBR(it.qty)} {it.unit} × {it.name}</span>
                    <span className="tabular-nums shrink-0">{formatBRL(it.total_cents)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-0.5 font-bold">
                <div className="flex justify-between"><span>TOTAL:</span><span className="tabular-nums">{formatBRL(receiptSale.total_cents)}</span></div>
                {(receiptSale.payments || []).map((p: any, idx: number) => (
                  <div key={idx} className="flex justify-between font-medium text-[11px]">
                    <span>
                      {PAYMENT_METHOD_LABELS[p.method] || p.method}
                      {p.method === 'credito' && p.installments > 1 ? ` (${p.installments}x)` : ''}:
                    </span>
                    <span className="tabular-nums">{formatBRL(p.amount_cents)}</span>
                  </div>
                ))}
                {receiptSale.change_cents > 0 && (
                  <div className="flex justify-between text-[var(--cor-sucesso)]"><span>TROCO:</span><span className="tabular-nums">{formatBRL(receiptSale.change_cents)}</span></div>
                )}
              </div>
              <div className="text-center text-[10px] pt-2 text-[var(--cor-texto-suave)]">
                <div className="font-bold text-[var(--cor-texto)]">DOCUMENTO SEM VALOR FISCAL</div>
                {receiptSale.fiscal_document?.status === 'pendente_integracao' && (
                  <div className="text-[var(--cor-primaria)]">NFC-e registrada como pendente de token SEFAZ</div>
                )}
                <div>Obrigado pela preferência!</div>
              </div>
            </div>

            {printNotice && (
              <div className="p-2.5 rounded-[8px] bg-[var(--cor-primaria-suave)] border border-[var(--cor-primaria)]/30 text-[var(--cor-texto)] text-[11px] font-medium no-print">
                {printNotice}
              </div>
            )}

            <div className="flex flex-wrap gap-2 no-print">
              <button
                type="button"
                onClick={() => handlePrintAction(buildReceiptDoc(receiptSale, receiptMode))}
                className="flex-1 min-w-[130px] h-10 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Imprimir Cupom
              </button>
              <button
                type="button"
                onClick={() => {
                  const fname = downloadPrintPdf(buildReceiptDoc(receiptSale, receiptMode));
                  setPrintNotice(`Arquivo "${fname}" baixado em PDF pronto para impressão.`);
                }}
                className="h-10 px-3.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Baixar PDF
              </button>
              <a
                href={buildWhatsAppLink('5511912848698', `Comprovante Depósito Construir - Venda #${receiptSale.sale_number} no valor de ${formatBRL(receiptSale.total_cents)}.`)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 min-w-[130px] h-10 rounded-[8px] bg-[#22A559] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" /> Enviar WhatsApp
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Orçamentos Pendentes do Site */}
      <Modal open={siteQuotesModal} onClose={() => setSiteQuotesModal(false)} title="Orçamentos Recebidos da Loja Virtual" maxWidth="max-w-2xl">
        <div className="divide-y divide-[var(--cor-borda)] text-xs text-[var(--cor-texto)] max-h-96 overflow-y-auto">
          {siteQuotes.length === 0 ? (
            <p className="py-6 text-center text-[var(--cor-texto-suave)]">Nenhum orçamento pendente enviado pelo site.</p>
          ) : (
            siteQuotes.map((sq) => (
              <div key={sq.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-bold">#{sq.id} · {sq.customer_name} ({sq.phone})</div>
                  <div className="text-[var(--cor-texto-suave)] mt-0.5">{sq.items_text}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuoteRequestId(sq.id);
                    setSiteQuotesModal(false);
                    setPdvError(`Orçamento do site #${sq.id} (${sq.customer_name}) vinculado à venda atual. Adicione os itens ao cupom.`);
                  }}
                  className="h-8 px-3 rounded bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer shrink-0"
                >
                  Vincular para Conversão
                </button>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Modal Ajuda (F1) */}
      <Modal open={helpModal} onClose={() => setHelpModal(false)} title="Atalhos de Teclado do PDV (F1)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[var(--cor-texto)]">
          {[
            ['F1', 'Exibir ajuda e atalhos'],
            ['F2', 'Focar na busca / leitor de barras'],
            ['F3', 'Vincular ou cadastrar cliente'],
            ['F4', 'Aplicar desconto na venda'],
            ['F5', 'Pausar ou retomar venda em espera'],
            ['F6', 'Salvar ou abrir orçamento'],
            ['F7', 'Sangria ou suprimento de caixa'],
            ['F8', 'Remover item selecionado'],
            ['F9', 'Cancelar ou reimprimir última venda'],
            ['F10', 'Ir para o pagamento'],
            ['F11', 'Alternar tela cheia'],
            ['ESC', 'Fechar modais e voltar à busca'],
          ].map(([k, desc]) => (
            <div key={k} className="p-2 rounded bg-[var(--cor-fundo)] text-[var(--cor-texto)] flex items-center gap-2">
              <kbd className="px-2 py-0.5 rounded bg-[var(--cor-grafite)] text-[var(--cor-amarelo)] font-mono-num font-bold">{k}</kbd>
              <span>{desc}</span>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
