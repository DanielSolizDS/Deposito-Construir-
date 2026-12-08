import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  MapPin,
  MessageCircle,
  QrCode,
  Receipt,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import type { Address, Order } from '../../types.ts';
import { useCart } from '../../context/CartContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';
import { buildWhatsAppLink, formatBRL, formatQtyBR } from '../../utils/format.ts';
import { formatCepInput, formatCpfCnpjInput, formatPhoneInput, isValidCpfOrCnpj } from '../../utils/validators.ts';
import { MascotWorker, ProductArtwork } from '../../components/BrandMark.tsx';
import { EmptyState } from '../../components/UI.tsx';

export function CheckoutPage({
  settings,
  onNavigate,
}: {
  settings: Record<string, any>;
  onNavigate: (path: string) => void;
}) {
  const { items, updateQty, removeItem, clearCart, subtotalCents } = useCart();
  const { user, customer } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount_cents: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [couponErr, setCouponErr] = useState('');

  // Etapa 2: Identificação
  const [custName, setCustName] = useState(user?.name || '');
  const [custDoc, setCustDoc] = useState(customer?.document || '');
  const [custPhone, setCustPhone] = useState(customer?.phone || '');
  const [custEmail, setCustEmail] = useState(user?.email || '');

  // Etapa 3: Entrega e Endereço
  const [deliveryType, setDeliveryType] = useState<'entrega' | 'retirada'>('entrega');
  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateUF, setStateUF] = useState('SP');
  const [shippingFee, setShippingFee] = useState(2990);
  const [shippingRule, setShippingRule] = useState('Informe o CEP para calcular');
  const [cepLoading, setCepLoading] = useState(false);

  // Etapa 4: Pagamento
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'cartao' | 'boleto' | 'retirada'>('pix');
  const [installments, setInstallments] = useState(1);
  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [gatewayInfo, setGatewayInfo] = useState<{ mode: string; provider: string; isSandbox: boolean } | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [confirmingSandbox, setConfirmingSandbox] = useState(false);
  const [shippingWeightKg, setShippingWeightKg] = useState(0);
  const idempotencyRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ord_${Date.now()}_${Math.random()}`
  );

  const savedAddresses = useMemo<Address[]>(() => {
    try {
      const parsed = JSON.parse(customer?.addresses_json || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [customer]);

  const pixDiscountPct = Number(settings.pix_discount_percent ?? 5);
  const maxInstallments = Math.max(1, Math.min(12, Number(settings.max_installments || 10)));
  const freeMin = Number(settings.free_shipping_min_cents || 49900);
  const effectiveShipping = deliveryType === 'retirada' ? 0 : shippingFee;
  const couponDiscount = appliedCoupon ? appliedCoupon.discount_cents : 0;
  const pixDiscount = paymentMethod === 'pix' ? Math.round(((subtotalCents - couponDiscount) * pixDiscountPct) / 100) : 0;
  const finalTotal = Math.max(0, subtotalCents - couponDiscount - pixDiscount + effectiveShipping);

  if (items.length === 0 && step !== 5) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <EmptyState
          title="Seu carrinho está vazio"
          description="Adicione os materiais da sua obra antes de prosseguir para o checkout."
          actionLabel="Explorar Catálogo"
          onAction={() => onNavigate('/catalogo')}
        />
      </div>
    );
  }

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponErr('');
    setCouponMsg('');
    try {
      const res = await apiFetch<{ code: string; discount_cents: number; message: string }>('/api/public/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: couponInput,
          items: items.map((i) => ({ product_id: i.product.id, qty: i.qty })),
        }),
      });
      setAppliedCoupon({ code: res.code, discount_cents: res.discount_cents });
      setCouponMsg(res.message);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponErr(err instanceof Error ? err.message : 'Cupom inválido.');
    }
  };

  const handleCepLookup = async (raw: string) => {
    const formatted = formatCepInput(raw);
    setCep(formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length === 8) {
      setCepLoading(true);
      try {
        const res = await apiFetch<{
          rule_name: string;
          fee_cents: number;
          estimated_days: number;
          free_shipping_applied: boolean;
          total_weight_kg?: number;
          bulk_surcharge_cents?: number;
          address?: { street?: string; neighborhood?: string; city?: string; state?: string };
        }>('/api/public/shipping/calculate', {
          method: 'POST',
          body: JSON.stringify({
            cep: digits,
            subtotal_cents: subtotalCents,
            items: items.map((i) => ({ product_id: i.product.id, qty: i.qty })),
          }),
        });
        setShippingFee(res.fee_cents);
        setShippingWeightKg(res.total_weight_kg || 0);
        const weightNote = (res.total_weight_kg || 0) > 0 ? ` · Peso ${formatQtyBR(res.total_weight_kg || 0)} kg` : '';
        setShippingRule(`${res.rule_name} (${res.estimated_days} dia(s) úteis${weightNote})`);
        if (res.address) {
          if (res.address.street) setStreet(res.address.street);
          if (res.address.neighborhood) setNeighborhood(res.address.neighborhood);
          if (res.address.city) setCity(res.address.city);
          if (res.address.state) setStateUF(res.address.state);
        }
      } catch {
        setShippingRule('Entrega regional padrão');
      } finally {
        setCepLoading(false);
      }
    }
  };

  const applySavedAddress = (addr: Address) => {
    setDeliveryType('entrega');
    if (addr.street) setStreet(addr.street);
    if (addr.number) setNumber(addr.number);
    if (addr.complement) setComplement(addr.complement);
    if (addr.neighborhood) setNeighborhood(addr.neighborhood);
    if (addr.city) setCity(addr.city);
    if (addr.state) setStateUF(addr.state);
    if (addr.cep) {
      handleCepLookup(addr.cep);
    }
  };

  const validateStep2 = () => {
    setFormErr('');
    if (custName.trim().length < 3) {
      setFormErr('Informe seu nome completo ou razão social.');
      return;
    }
    if (!isValidCpfOrCnpj(custDoc)) {
      setFormErr('CPF ou CNPJ inválido. Verifique os dígitos informados.');
      return;
    }
    if (custPhone.replace(/\D/g, '').length < 10) {
      setFormErr('Informe um telefone/WhatsApp válido com DDD.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(custEmail.trim())) {
      setFormErr('Informe um e-mail válido.');
      return;
    }
    setStep(3);
  };

  const validateStep3 = () => {
    setFormErr('');
    if (deliveryType === 'entrega') {
      if (cep.replace(/\D/g, '').length !== 8 || street.trim().length < 3 || !number.trim() || !city.trim()) {
        setFormErr('Preencha o endereço completo de entrega (CEP, logradouro, número e cidade).');
        return;
      }
    }
    setStep(4);
  };

  const handleFinishOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');

    if (paymentMethod === 'cartao') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || cardName.trim().length < 3 || cardExp.length < 4 || cardCvv.length < 3) {
        setFormErr('Preencha todos os dados do cartão corretamente.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        order: Order;
        items: any[];
        gateway?: { mode: string; provider: string; isSandbox: boolean };
      }>('/api/orders', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyRef.current,
        },
        body: JSON.stringify({
          items: items.map((i) => ({ product_id: i.product.id, qty: i.qty })),
          customer_name: custName,
          customer_document: custDoc,
          customer_phone: custPhone,
          customer_email: custEmail,
          delivery_type: deliveryType,
          payment_method: paymentMethod,
          installments: paymentMethod === 'cartao' ? installments : 1,
          coupon_code: appliedCoupon?.code || null,
          address: { cep, street, number, complement, neighborhood, city, state: stateUF },
        }),
      });
      setCreatedOrder({ ...res.order, items: res.items, address: { cep, street, number, neighborhood, city, state: stateUF } });
      setGatewayInfo(res.gateway || null);
      idempotencyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ord_${Date.now()}_${Math.random()}`;
      clearCart();
      setStep(5);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Não foi possível concluir o pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxConfirmPix = async () => {
    if (!createdOrder) return;
    setConfirmingSandbox(true);
    try {
      const res = await apiFetch<{ order: Order }>(`/api/orders/${createdOrder.id}/confirm-payment`, {
        method: 'POST',
        body: JSON.stringify({ token: createdOrder.lookup_token || undefined }),
      });
      setCreatedOrder((prev) => (prev ? { ...prev, ...res.order } : prev));
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Erro ao confirmar pagamento.');
    } finally {
      setConfirmingSandbox(false);
    }
  };

  const stepsLabels = [
    { full: '1. Carrinho', short: '1. Itens' },
    { full: '2. Identificação', short: '2. Dados' },
    { full: '3. Entrega', short: '3. Entrega' },
    { full: '4. Pagamento', short: '4. Pagar' },
    { full: '5. Confirmação', short: '5. Fim' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8">
      {/* Barra de Progresso Laranja */}
      <div className="mb-6 sm:mb-8">
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2 mb-2">
          {stepsLabels.map((lbl, idx) => {
            const num = idx + 1;
            const active = step >= num;
            return (
              <div key={lbl.full} className="text-center min-w-0">
                <div
                  className={`h-2 rounded-full mb-1.5 transicao-padrao ${
                    active ? 'bg-[var(--cor-primaria)]' : 'bg-[var(--cor-borda)]'
                  }`}
                />
                <span className={`block truncate text-[10px] sm:text-xs font-semibold ${active ? 'text-[var(--cor-texto)]' : 'text-[var(--cor-texto-suave)]'}`}>
                  <span className="sm:hidden">{lbl.short}</span>
                  <span className="hidden sm:inline">{lbl.full}</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {formErr && (
        <div className="mb-5 p-4 rounded-[8px] bg-[var(--cor-erro)]/10 border border-[var(--cor-erro)]/30 text-sm text-[var(--cor-erro)] font-medium">
          {formErr}
        </div>
      )}

      {/* Etapa 5: Confirmação */}
      {step === 5 && createdOrder ? (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 sm:p-10 text-center max-w-3xl mx-auto">
          <div className="flex justify-center mb-3">
            <MascotWorker size={108} />
          </div>
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--cor-sucesso)] mb-2">
            <Check className="w-5 h-5" /> Pedido registrado com sucesso!
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold mb-1">
            Pedido <span className="font-mono-num text-[var(--cor-primaria)]">{createdOrder.order_number}</span>
          </h1>
          <p className="text-sm text-[var(--cor-texto-suave)] mb-6">
            Status atual: <strong>{createdOrder.payment_status === 'aprovado' ? 'Pagamento Aprovado' : 'Aguardando Pagamento'}</strong> · Estoque reservado para sua obra.
          </p>

          {createdOrder.payment_method === 'pix' && createdOrder.payment_status !== 'aprovado' && (
            <div className="bg-[var(--cor-fundo)] border border-[var(--cor-borda)] rounded-[8px] p-5 mb-6 text-left max-w-lg mx-auto space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-24 h-24 bg-white border border-[var(--cor-borda)] rounded-[8px] flex items-center justify-center shrink-0">
                  <QrCode className="w-16 h-16 text-[var(--cor-grafite)]" />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-1">Pague via PIX Copia e Cola</h3>
                  <p className="text-xs text-[var(--cor-texto-suave)]">
                    Valor com 5% de desconto: <strong className="text-[var(--cor-texto)] tabular-nums">{formatBRL(createdOrder.total_cents)}</strong>
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={createdOrder.payment_code || ''}
                  className="flex-1 min-w-0 h-10 px-3 rounded-[6px] border border-[var(--cor-borda)] bg-white text-xs font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdOrder.payment_code || '');
                    setCopiedPix(true);
                    setTimeout(() => setCopiedPix(false), 1500);
                  }}
                  className="h-10 px-3 rounded-[6px] bg-[var(--cor-grafite)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" /> {copiedPix ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
              {(gatewayInfo?.isSandbox ?? true) && (
                <button
                  type="button"
                  disabled={confirmingSandbox}
                  onClick={handleSandboxConfirmPix}
                  className="w-full h-11 rounded-[8px] bg-[var(--cor-sucesso)] hover:bg-[#1B8A49] text-white text-sm font-semibold cursor-pointer"
                >
                  {confirmingSandbox ? 'Confirmando...' : 'Simular Confirmação de PIX (Ambiente Sandbox)'}
                </button>
              )}
            </div>
          )}

          {createdOrder.payment_method === 'boleto' && (
            <div className="bg-[var(--cor-fundo)] border border-[var(--cor-borda)] rounded-[8px] p-4 mb-6 max-w-lg mx-auto text-left">
              <div className="text-xs font-bold mb-1 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-[var(--cor-primaria)]" /> Linha Digitável do Boleto
              </div>
              <p className="font-mono-num text-xs break-all bg-white p-2.5 rounded border border-[var(--cor-borda)]">
                {createdOrder.payment_code}
              </p>
            </div>
          )}

          <div className="text-left border-t border-[var(--cor-borda)] pt-5 space-y-2 text-sm max-w-lg mx-auto mb-6">
            {createdOrder.items.map((it) => (
              <div key={it.id} className="flex justify-between">
                <span>
                  {formatQtyBR(it.qty)} {it.unit} × {it.product_name}
                </span>
                <span className="font-semibold tabular-nums">{formatBRL(it.total_cents)}</span>
              </div>
            ))}
            <div className="flex justify-between pt-2 border-t border-[var(--cor-borda)] font-bold text-base">
              <span>Total</span>
              <span className="tabular-nums text-[var(--cor-primaria)]">{formatBRL(createdOrder.total_cents)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={buildWhatsAppLink(
                settings.company?.whatsapp || '5511912848698',
                `Olá! Acabei de realizar o pedido ${createdOrder.order_number} no valor de ${formatBRL(createdOrder.total_cents)}.`
              )}
              target="_blank"
              rel="noreferrer"
              className="h-11 px-5 rounded-[8px] bg-[#22A559] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4" /> Enviar Resumo no WhatsApp
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/conta')}
              className="h-11 px-5 rounded-[8px] bg-[var(--cor-grafite)] text-white text-sm font-semibold cursor-pointer"
            >
              Acompanhar Meus Pedidos
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="h-11 px-5 rounded-[8px] border border-[var(--cor-borda)] text-sm font-semibold cursor-pointer"
            >
              Voltar à Loja
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Coluna Esquerda: Etapas */}
          <div className="lg:col-span-8">
            {step === 1 && (
              <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-4 sm:p-5 space-y-4">
                <h2 className="text-lg font-bold">Revisar Itens do Carrinho</h2>
                <div className="divide-y divide-[var(--cor-borda)]">
                  {items.map((item) => (
                    <div key={item.product.id} className="py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="w-16 h-16 rounded-[6px] overflow-hidden border border-[var(--cor-borda)] shrink-0">
                          <ProductArtwork categorySlug={item.product.category_slug} images={item.product.images} alt={item.product.name} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold line-clamp-2">{item.product.name}</div>
                          <div className="text-xs text-[var(--cor-texto-suave)] tabular-nums">
                            {formatBRL(item.product.effective_price_cents)} / {item.product.unit}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pl-0 sm:pl-2">
                        <div className="inline-flex items-center rounded-[6px] border border-[var(--cor-borda)] bg-white overflow-hidden">
                          <input
                            type="number"
                            min={item.product.allow_fraction ? 0.1 : 1}
                            step={item.product.allow_fraction ? 0.5 : 1}
                            value={item.qty}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (!Number.isNaN(parsed) && parsed > 0) {
                                updateQty(item.product.id, parsed);
                              }
                            }}
                            className="w-16 h-10 px-2 text-center text-sm font-semibold tabular-nums focus:outline-none"
                          />
                          <span className="pr-2.5 text-xs font-semibold text-[var(--cor-texto-suave)]">{item.product.unit}</span>
                        </div>
                        <span className="text-sm font-bold sm:w-24 text-right tabular-nums ml-auto sm:ml-0">
                          {formatBRL(Math.round(item.product.effective_price_cents * item.qty))}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.product.id)}
                          aria-label="Remover item"
                          className="p-2 text-[var(--cor-texto-suave)] hover:text-[var(--cor-erro)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Cupom */}
                <form onSubmit={handleApplyCoupon} className="pt-4 border-t border-[var(--cor-borda)] flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Cupom de desconto (ex.: BEMVINDO10)"
                    className="w-full sm:flex-1 min-w-0 h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm uppercase"
                  />
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-[8px] bg-[var(--cor-grafite)] text-white text-sm font-semibold cursor-pointer w-full sm:w-auto shrink-0"
                  >
                    Aplicar Cupom
                  </button>
                </form>
                {couponMsg && <p className="text-xs text-[var(--cor-sucesso)] font-semibold">{couponMsg}</p>}
                {couponErr && <p className="text-xs text-[var(--cor-erro)] font-semibold">{couponErr}</p>}

                <div className="pt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full sm:w-auto h-12 px-8 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold text-sm cursor-pointer"
                  >
                    Continuar para Identificação
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-4">
                <h2 className="text-lg font-bold">Identificação do Comprador</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Nome Completo ou Razão Social *</label>
                    <input
                      type="text"
                      value={custName}
                      onChange={(e) => setCustName(e.target.value)}
                      className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">CPF ou CNPJ *</label>
                    <input
                      type="text"
                      value={custDoc}
                      onChange={(e) => setCustDoc(formatCpfCnpjInput(e.target.value))}
                      placeholder="000.000.000-00"
                      className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Telefone / WhatsApp *</label>
                    <input
                      type="text"
                      value={custPhone}
                      onChange={(e) => setCustPhone(formatPhoneInput(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">E-mail para acompanhamento *</label>
                    <input
                      type="email"
                      value={custEmail}
                      onChange={(e) => setCustEmail(e.target.value)}
                      className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full sm:w-auto h-11 px-5 rounded-[8px] border border-[var(--cor-borda)] text-sm font-semibold cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    onClick={validateStep2}
                    className="w-full sm:w-auto h-11 px-7 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white text-sm font-semibold cursor-pointer"
                  >
                    Continuar para Entrega
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-5">
                <h2 className="text-lg font-bold">Escolha como Receber</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setDeliveryType('entrega')}
                    className={`p-4 rounded-[8px] border text-left transicao-padrao cursor-pointer ${
                      deliveryType === 'entrega'
                        ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)]'
                        : 'border-[var(--cor-borda)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm mb-1">
                      <Truck className="w-4 h-4 text-[var(--cor-primaria)]" /> Entrega na Obra / Endereço
                    </div>
                    <p className="text-xs text-[var(--cor-texto-suave)]">{shippingRule}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryType('retirada')}
                    className={`p-4 rounded-[8px] border text-left transicao-padrao cursor-pointer ${
                      deliveryType === 'retirada'
                        ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)]'
                        : 'border-[var(--cor-borda)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm mb-1">
                      <Store className="w-4 h-4 text-[var(--cor-primaria)]" /> Retirar na Loja (Grátis)
                    </div>
                    <p className="text-xs text-[var(--cor-texto-suave)]">Pronto em até 2h · Av. Brasil, 1450</p>
                  </button>
                </div>

                {deliveryType === 'entrega' && savedAddresses.length > 0 && (
                  <div className="p-3 rounded-[8px] bg-[var(--cor-fundo)] border border-[var(--cor-borda)] space-y-2">
                    <div className="text-xs font-bold text-[var(--cor-texto)]">Usar um endereço salvo da sua conta:</div>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((addr, idx) => (
                        <button
                          key={addr.id || idx}
                          type="button"
                          onClick={() => applySavedAddress(addr)}
                          className="px-3 py-1.5 rounded-[6px] bg-white border border-[var(--cor-borda)] hover:border-[var(--cor-primaria)] text-left text-xs cursor-pointer"
                        >
                          <div className="font-semibold text-[var(--cor-texto)]">{addr.label || `Endereço ${idx + 1}`}</div>
                          <div className="text-[11px] text-[var(--cor-texto-suave)]">
                            {addr.street}, {addr.number} · {addr.cep}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {deliveryType === 'entrega' && (
                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 pt-2">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">CEP * {cepLoading && '(Buscando...)'}</label>
                      <input
                        type="text"
                        maxLength={9}
                        value={cep}
                        onChange={(e) => handleCepLookup(e.target.value)}
                        placeholder="00000-000"
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-semibold mb-1">Rua / Avenida *</label>
                      <input
                        type="text"
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Número *</label>
                      <input
                        type="text"
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Complemento</label>
                      <input
                        type="text"
                        value={complement}
                        onChange={(e) => setComplement(e.target.value)}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Bairro *</label>
                      <input
                        type="text"
                        value={neighborhood}
                        onChange={(e) => setNeighborhood(e.target.value)}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-semibold mb-1">Cidade *</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">UF *</label>
                      <input
                        type="text"
                        maxLength={2}
                        value={stateUF}
                        onChange={(e) => setStateUF(e.target.value.toUpperCase())}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm uppercase"
                      />
                    </div>
                  </div>
                )}

                {deliveryType === 'retirada' && (
                  <div className="p-4 rounded-[8px] bg-[var(--cor-fundo)] text-sm flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-[var(--cor-primaria)] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Balcão de Retirada — Depósito Construir</div>
                      <p className="text-xs text-[var(--cor-texto-suave)] mt-0.5">
                        Av. Brasil, 1450 — Distrito Industrial · Seg a Sex 07h30–18h30 | Sáb 08h–14h.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full sm:w-auto h-11 px-5 rounded-[8px] border border-[var(--cor-borda)] text-sm font-semibold cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    onClick={validateStep3}
                    className="w-full sm:w-auto h-11 px-7 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white text-sm font-semibold cursor-pointer"
                  >
                    Continuar para Pagamento
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <form onSubmit={handleFinishOrder} className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-5">
                <h2 className="text-lg font-bold">Forma de Pagamento (Ambiente Sandbox)</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { id: 'pix', label: 'PIX (-5%)', icon: QrCode },
                    { id: 'cartao', label: 'Cartão Crédito', icon: CreditCard },
                    { id: 'boleto', label: 'Boleto', icon: Receipt },
                    ...(deliveryType === 'retirada' ? [{ id: 'retirada', label: 'Na Retirada', icon: Store }] : []),
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id as 'pix' | 'cartao' | 'boleto' | 'retirada')}
                        className={`p-3 rounded-[8px] border text-center flex flex-col items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                          paymentMethod === m.id
                            ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]'
                            : 'border-[var(--cor-borda)]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'pix' && (
                  <div className="p-4 rounded-[8px] bg-[var(--cor-primaria-suave)] text-sm">
                    <strong>5% de desconto aplicado automaticamente no PIX!</strong> Ao finalizar, exibiremos o QR Code e código Copia e Cola para pagamento instantâneo.
                  </div>
                )}

                {paymentMethod === 'cartao' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-[8px] bg-[var(--cor-fundo)]">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Número do Cartão</label>
                      <input
                        type="text"
                        maxLength={19}
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        placeholder="0000 0000 0000 0000"
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Nome Impresso no Cartão</label>
                      <input
                        type="text"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Validade (MM/AA)</label>
                      <input
                        type="text"
                        maxLength={5}
                        value={cardExp}
                        onChange={(e) => setCardExp(e.target.value)}
                        placeholder="12/30"
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">CVV</label>
                      <input
                        type="text"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="123"
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Parcelamento</label>
                      <select
                        value={installments}
                        onChange={(e) => setInstallments(Number(e.target.value))}
                        className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm tabular-nums"
                      >
                        {Array.from({ length: maxInstallments }, (_, idx) => idx + 1).map((n) => (
                          <option key={n} value={n}>
                            {n}x de {formatBRL(Math.round(finalTotal / n))} sem juros
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="w-full sm:w-auto h-11 px-5 rounded-[8px] border border-[var(--cor-borda)] text-sm font-semibold cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto h-12 px-8 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {submitting ? 'Processando...' : 'Finalizar Pedido'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Resumo Lateral */}
          <aside className="lg:col-span-4">
            <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5 lg:sticky lg:top-28 space-y-3">
              <h3 className="text-base font-bold pb-3 border-b border-[var(--cor-borda)]">Resumo do Pedido</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--cor-texto-suave)]">Subtotal ({items.length} itens)</span>
                  <span className="font-semibold tabular-nums">{formatBRL(subtotalCents)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-[var(--cor-sucesso)]">
                    <span>Cupom ({appliedCoupon?.code})</span>
                    <span className="font-semibold tabular-nums">- {formatBRL(couponDiscount)}</span>
                  </div>
                )}
                {pixDiscount > 0 && (
                  <div className="flex justify-between text-[var(--cor-sucesso)]">
                    <span>Desconto PIX (5%)</span>
                    <span className="font-semibold tabular-nums">- {formatBRL(pixDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--cor-texto-suave)]">
                    Frete ({deliveryType === 'retirada' ? 'Retirada' : 'Entrega'})
                  </span>
                  <span className="font-semibold tabular-nums">
                    {effectiveShipping === 0 ? <span className="text-[var(--cor-sucesso)]">Grátis</span> : formatBRL(effectiveShipping)}
                  </span>
                </div>
                {deliveryType === 'entrega' && shippingWeightKg > 0 && (
                  <div className="text-[11px] text-[var(--cor-texto-suave)] flex justify-between">
                    <span>Peso estimado da carga</span>
                    <span className="tabular-nums">{formatQtyBR(shippingWeightKg)} kg</span>
                  </div>
                )}
                {deliveryType === 'entrega' && subtotalCents < freeMin && (
                  <p className="text-[11px] text-[var(--cor-texto-suave)]">
                    Frete grátis padrão a partir de {formatBRL(freeMin)} (exceto taxa basculante acima de 1t).
                  </p>
                )}
              </div>
              <div className="pt-3 border-t border-[var(--cor-borda)] flex justify-between items-baseline">
                <span className="text-base font-bold">Total</span>
                <span className="text-2xl font-bold text-[var(--cor-primaria)] tabular-nums">{formatBRL(finalTotal)}</span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
