import { lineTotalCents } from '../../../shared/commerce.ts';
import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Check,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShoppingCart,
  Star,
  Truck,
  ZoomIn,
  Bell,
} from 'lucide-react';
import type { Product } from '../../types.ts';
import { apiFetch } from '../../utils/api.ts';
import { buildWhatsAppLink, formatBRL, formatDateBR, formatQtyBR } from '../../utils/format.ts';
import { useCart } from '../../context/CartContext.tsx';
import { ProductArtwork } from '../../components/BrandMark.tsx';
import { ProductCard } from '../../components/ProductCard.tsx';
import { ErrorState, Modal, SkeletonGrid } from '../../components/UI.tsx';

interface Review {
  id: number;
  author_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export function ProductDetailPage({
  productId,
  settings,
  onNavigate,
}: {
  productId: string;
  settings: Record<string, any>;
  onNavigate: (path: string) => void;
}) {
  const { addItem } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [qty, setQty] = useState(1);
  const [qtyInput, setQtyInput] = useState('1');
  const [activeTab, setActiveTab] = useState<'desc' | 'specs' | 'reviews'>('desc');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Calculadora de m² / m³ / mt / L
  const [calcArea, setCalcArea] = useState('20');
  const [calcWaste, setCalcWaste] = useState(String(settings.default_waste_percent || 10));
  const [calcLength, setCalcLength] = useState('4');
  const [calcWidth, setCalcWidth] = useState('3');
  const [calcThicknessCm, setCalcThicknessCm] = useState('10');
  const [calcRuns, setCalcRuns] = useState('2');
  const [calcCoats, setCalcCoats] = useState('2');

  // Frete por CEP
  const [cep, setCep] = useState('');
  const [shippingResult, setShippingResult] = useState<{
    rule_name: string;
    fee_cents: number;
    estimated_days: number;
    free_shipping_applied: boolean;
    total_weight_kg?: number;
    weight_surcharge_cents?: number;
    bulk_surcharge_cents?: number;
  } | null>(null);
  const [shippingErr, setShippingErr] = useState('');
  const [shippingLoading, setShippingLoading] = useState(false);

  // Avise-me quando chegar
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifySaved, setNotifySaved] = useState(false);
  const [notifyErr, setNotifyErr] = useState('');

  // Nova avaliação
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revErr, setRevErr] = useState('');

  const loadProduct = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ product: Product; related: Product[]; reviews: Review[] }>(`/api/public/products/${productId}`);
      setProduct(res.product);
      setRelated(res.related);
      setReviews(res.reviews);
      setSelectedImageIdx(0);
      setNotifySaved(false);
      const initialQty = 1;
      setQty(initialQty);
      setQtyInput(formatQtyBR(initialQty));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Produto não encontrado.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
  }, [productId]);

  useEffect(() => {
    if (!product) return;
    document.title = `${product.name} | Depósito Construir`;
    let script = document.getElementById('ld-product-detail') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = 'ld-product-detail';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.sku,
      brand: { '@type': 'Brand', name: product.brand_name },
      description: product.description,
      image: product.images || [],
      offers: {
        '@type': 'Offer',
        priceCurrency: 'BRL',
        price: (product.effective_price_cents / 100).toFixed(2),
        availability: product.available_stock > 0 || product.allow_negative_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    });
    return () => {
      document.getElementById('ld-product-detail')?.remove();
    };
  }, [product]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <SkeletonGrid count={3} />
      </div>
    );
  }
  if (error || !product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <ErrorState message={error || 'Produto indisponível.'} onRetry={loadProduct} />
      </div>
    );
  }

  const outOfStock = !product.allow_negative_stock && product.available_stock <= 0;
  const hasPromo = product.promo_price_cents !== null && product.promo_price_cents < product.price_cents;
  const discountPct = hasPromo
    ? Math.round(((product.price_cents - product.effective_price_cents) / product.price_cents) * 100)
    : 0;

  // Cálculo de área (m²), volume (m³) ou metragem linear (mt) com margem de perda
  const areaNum = Math.max(0, Number(calcArea.replace(',', '.')) || 0);
  const wasteNum = Math.max(0, Number(calcWaste.replace(',', '.')) || 0);
  const effectiveArea = areaNum * (1 + wasteNum / 100);
  const factor = product.conversion_factor > 0 ? product.conversion_factor : 1;
  const neededUnits = Math.ceil(effectiveArea / factor);
  const argamassaBags = Math.ceil(effectiveArea / 4); // ~4 m² por saco 20kg
  const groutKg = Math.ceil(effectiveArea / 3); // ~3 m² por kg

  const lengthNum = Math.max(0, Number(calcLength.replace(',', '.')) || 0);
  const widthNum = Math.max(0, Number(calcWidth.replace(',', '.')) || 0);
  const thicknessNum = Math.max(0, Number(calcThicknessCm.replace(',', '.')) || 0);
  const runsNum = Math.max(1, Number(calcRuns.replace(',', '.')) || 1);

  const rawCubicVolume = lengthNum * widthNum * (thicknessNum / 100) * (1 + wasteNum / 100);
  const recommendedCubicM3 = Math.max(0.5, Math.ceil(rawCubicVolume * 2) / 2);

  const rawLinearMeters = lengthNum * runsNum * (1 + wasteNum / 100);
  const recommendedLinearMt = Math.max(0.5, Math.ceil(rawLinearMeters * 2) / 2);

  const coatsNum = Math.max(1, Number(calcCoats.replace(',', '.')) || 2);
  const rawPaintLiters = ((areaNum * coatsNum) / 10) * (1 + wasteNum / 100); // rendimento médio 10 m²/L/demão
  const recommendedPaintUnits = Math.max(1, Math.ceil(rawPaintLiters / factor));

  const isFractional = Boolean(product.allow_fraction);
  const minQty = isFractional ? (product.unit === 'm³' ? 0.5 : 0.1) : 1;
  const stepQty = isFractional ? 0.5 : 1;
  const maxQty = product.allow_negative_stock ? 9999 : product.available_stock;

  const applyQty = (next: number) => {
    const clamped = Math.min(maxQty, Math.max(minQty, next));
    const rounded = isFractional ? Math.round(clamped * 100) / 100 : Math.round(clamped);
    setQty(rounded);
    setQtyInput(formatQtyBR(rounded));
  };

  const quickPresets =
    isFractional && product.unit === 'm³'
      ? [0.5, 1, 1.5, 2, 3, 5]
      : isFractional && product.unit === 'mt'
        ? [1, 5, 10, 25, 50]
        : isFractional && (product.unit === 'kg' || product.unit === 'L')
          ? [0.5, 1, 2, 5, 10]
          : [];

  const handleCalcShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    setShippingErr('');
    setShippingLoading(true);
    try {
      const res = await apiFetch<{
        rule_name: string;
        fee_cents: number;
        estimated_days: number;
        free_shipping_applied: boolean;
        total_weight_kg?: number;
        weight_surcharge_cents?: number;
        bulk_surcharge_cents?: number;
      }>('/api/public/shipping/calculate', {
        method: 'POST',
        body: JSON.stringify({
          cep,
          subtotal_cents: lineTotalCents(product.effective_price_cents, qty),
          items: [{ product_id: product.id, qty }],
        }),
      });
      setShippingResult(res);
    } catch (err) {
      setShippingErr(err instanceof Error ? err.message : 'CEP inválido.');
    } finally {
      setShippingLoading(false);
    }
  };

  const handleNotifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifyErr('');
    try {
      await apiFetch(`/api/public/products/${product.id}/notify`, {
        method: 'POST',
        body: JSON.stringify({ email: notifyEmail, phone: notifyPhone }),
      });
      setNotifySaved(true);
    } catch (err) {
      setNotifyErr(err instanceof Error ? err.message : 'Não foi possível salvar seu alerta.');
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, url: shareUrl });
        return;
      } catch {
        // user canceled share; fallback copy
      }
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevErr('');
    try {
      const res = await apiFetch<{ reviews: Review[] }>(`/api/public/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ author_name: revName, rating: revRating, comment: revComment }),
      });
      setReviews(res.reviews);
      setRevName('');
      setRevComment('');
    } catch (err) {
      setRevErr(err instanceof Error ? err.message : 'Erro ao enviar avaliação.');
    }
  };

  const whatsapp = settings.company?.whatsapp || '5511912848698';

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Breadcrumb */}
      <nav className="text-xs text-[var(--cor-texto-suave)] mb-5 flex items-center gap-1.5 flex-wrap">
        <button type="button" onClick={() => onNavigate('/')} className="hover:text-[var(--cor-primaria)] cursor-pointer">
          Início
        </button>
        <span>/</span>
        <button
          type="button"
          onClick={() => onNavigate(`/catalogo?categoria=${product.category_slug}`)}
          className="hover:text-[var(--cor-primaria)] cursor-pointer"
        >
          {product.category_name}
        </button>
        <span>/</span>
        <span className="text-[var(--cor-texto)] font-medium truncate">{product.name}</span>
      </nav>

      {/* Módulo Principal de Produto */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Galeria Esquerda */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
          <div
            onClick={() => setZoomOpen(true)}
            className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] h-64 sm:h-96 lg:h-[420px] overflow-hidden relative cursor-zoom-in group"
          >
            <ProductArtwork
              categorySlug={product.category_slug}
              images={
                product.images && product.images.length > 0
                  ? [product.images[selectedImageIdx] || product.images[0]]
                  : []
              }
              alt={product.name}
              className="w-full h-full"
            />
            {hasPromo && (
              <span className="absolute top-3 left-3 bg-[var(--cor-amarelo)] text-[var(--cor-texto)] text-xs font-bold px-2.5 py-1 rounded-[4px] tabular-nums">
                -{discountPct}% OFF
              </span>
            )}
            <span className="absolute bottom-3 right-3 h-9 px-3 rounded-[6px] bg-[var(--cor-grafite)]/80 text-white text-xs inline-flex items-center gap-1.5">
              <ZoomIn className="w-4 h-4" /> Ampliar
            </span>
          </div>

          {product.images && product.images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {product.images.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`w-16 h-16 rounded-[6px] overflow-hidden border-2 shrink-0 cursor-pointer bg-white ${
                    selectedImageIdx === idx ? 'border-[var(--cor-primaria)]' : 'border-[var(--cor-borda)]'
                  }`}
                >
                  <img src={imgUrl} alt={`${product.name} foto ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Módulo de Compra Direito */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-4">
            <div className="text-xs text-[var(--cor-texto-suave)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--cor-primaria)]">{product.brand_name}</span>
                <span>·</span>
                <span>SKU: {product.sku}</span>
                <span>·</span>
                <span
                  className={`font-semibold ${
                    outOfStock
                      ? 'text-[var(--cor-erro)]'
                      : product.available_stock <= product.min_stock
                        ? 'text-[#B45309]'
                        : 'text-[var(--cor-sucesso)]'
                  }`}
                >
                  {outOfStock
                    ? 'Esgotado'
                    : product.available_stock <= product.min_stock
                      ? `Últimos ${formatQtyBR(product.available_stock)} ${product.unit}`
                      : `Em estoque (${formatQtyBR(product.available_stock)} ${product.unit})`}
                </span>
              </div>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cor-texto-suave)] hover:text-[var(--cor-primaria)] cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                {shareCopied ? 'Link copiado!' : 'Compartilhar'}
              </button>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--cor-texto)] leading-tight">{product.name}</h1>

            {/* Preço e conversão */}
            <div className="pt-2 border-t border-[var(--cor-borda)]">
              {hasPromo && (
                <div className="text-sm text-[var(--cor-texto-suave)] line-through tabular-nums">
                  De {formatBRL(product.price_cents)}
                </div>
              )}
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[var(--cor-texto)] tabular-nums">
                  {formatBRL(product.effective_price_cents)}
                </span>
                <span className="text-sm text-[var(--cor-texto-suave)]">/ {product.unit}</span>
              </div>
              <div className="text-xs text-[var(--cor-sucesso)] font-semibold mt-1 tabular-nums">
                Condições de PIX e parcelamento apresentadas no checkout.
              </div>
              {product.conversion_factor > 1 && (
                <div className="mt-2 p-2.5 rounded-[6px] bg-[var(--cor-primaria-suave)] text-xs text-[var(--cor-texto)] font-medium tabular-nums">
                  {product.conversion_label || `Equivalência: 1 ${product.unit} = ${product.conversion_factor} m²`} ·{' '}
                  <strong>{formatBRL(Math.round(product.effective_price_cents / product.conversion_factor))} / m²</strong>
                </div>
              )}
            </div>

            {/* Quantidade e Ações */}
            {!outOfStock ? (
              <div className="space-y-3 pt-2">
                {isFractional && (
                  <div className="p-3 rounded-[8px] bg-[var(--cor-primaria-suave)] border border-[var(--cor-primaria)]/25 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[var(--cor-texto)]">
                        {product.unit === 'm³'
                          ? 'Venda por Metro Cúbico (m³) — Escolha quantos metros deseja'
                          : product.unit === 'mt'
                            ? 'Venda por Metro Linear (mt) — Escolha a metragem exata'
                            : `Venda Fracionada (${product.unit}) — Digite a quantidade desejada`}
                      </span>
                      <span className="font-bold text-[var(--cor-primaria)] tabular-nums">
                        {formatQtyBR(qty)} {product.unit} = {formatBRL(lineTotalCents(product.effective_price_cents, qty))}
                      </span>
                    </div>
                    {quickPresets.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {quickPresets.map((preset) => {
                          const isSelected = Math.abs(qty - preset) < 0.001;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => applyQty(preset)}
                              className={`h-8 px-2.5 rounded-[6px] text-xs font-bold tabular-nums border transicao-padrao cursor-pointer ${
                                isSelected
                                  ? 'bg-[var(--cor-primaria)] text-white border-[var(--cor-primaria)]'
                                  : 'bg-white text-[var(--cor-texto)] border-[var(--cor-borda)] hover:border-[var(--cor-primaria)]'
                              }`}
                            >
                              {formatQtyBR(preset)} {product.unit}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="inline-flex items-center justify-between sm:justify-start border border-[var(--cor-borda)] rounded-[8px] h-12 bg-[var(--cor-fundo)] shrink-0">
                    <button
                      type="button"
                      onClick={() => applyQty(qty - stepQty)}
                      aria-label="Diminuir quantidade"
                      className="w-12 sm:w-11 h-full flex items-center justify-center hover:bg-[var(--cor-borda)]/50 cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="flex items-center px-1">
                      <input
                        type="text"
                        inputMode={isFractional ? 'decimal' : 'numeric'}
                        aria-label="Quantidade desejada"
                        value={qtyInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setQtyInput(raw);
                          const parsed = Number(raw.replace(',', '.'));
                          if (!Number.isNaN(parsed) && parsed > 0) {
                            const clamped = Math.min(maxQty, Math.max(minQty, parsed));
                            setQty(isFractional ? Math.round(clamped * 100) / 100 : Math.round(clamped));
                          }
                        }}
                        onBlur={() => applyQty(qty)}
                        className="w-14 text-center font-bold text-sm bg-transparent tabular-nums focus:outline-none"
                      />
                      <span className="text-xs font-semibold text-[var(--cor-texto-suave)] pr-1.5">{product.unit}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyQty(qty + stepQty)}
                      aria-label="Aumentar quantidade"
                      className="w-12 sm:w-11 h-full flex items-center justify-center hover:bg-[var(--cor-borda)]/50 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => addItem(product, qty, true)}
                    className="flex-1 min-h-12 px-5 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] font-semibold text-sm inline-flex items-center justify-center gap-2 transicao-padrao cursor-pointer whitespace-nowrap"
                  >
                    <ShoppingCart className="w-4 h-4 shrink-0" />
                    Adicionar {formatQtyBR(qty)} {product.unit}
                  </button>
                </div>

                {!isFractional && qty > 1 && (
                  <div className="text-xs text-[var(--cor-texto-suave)] flex items-center justify-between px-1 tabular-nums">
                    <span>Total para {formatQtyBR(qty)} {product.unit}:</span>
                    <strong className="text-[var(--cor-texto)]">{formatBRL(lineTotalCents(product.effective_price_cents, qty))}</strong>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      addItem(product, qty, false);
                      onNavigate('/checkout');
                    }}
                    className="h-11 rounded-[8px] bg-[var(--cor-grafite)] hover:bg-[var(--cor-grafite-escuro)] text-[var(--cor-branco)] font-semibold text-sm cursor-pointer transicao-padrao"
                  >
                    Comprar Agora
                  </button>
                  <a
                    href={buildWhatsAppLink(
                      whatsapp,
                      `Olá! Gostaria de pedir ${formatQtyBR(qty)} ${product.unit} de: ${product.name} (SKU: ${product.sku}).`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="h-11 rounded-[8px] border border-[#22A559] text-[#22A559] hover:bg-[#22A559] hover:text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transicao-padrao"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Pedir pelo WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-[8px] bg-[var(--cor-fundo)] border border-[var(--cor-borda)] space-y-2">
                <div className="text-sm font-semibold flex items-center gap-2 text-[var(--cor-erro)]">
                  <Bell className="w-4 h-4" /> Produto temporariamente esgotado
                </div>
                {notifySaved ? (
                  <p className="text-xs text-[var(--cor-sucesso)] font-medium">
                    Aviso cadastrado! Enviaremos um e-mail assim que este item retornar ao estoque.
                  </p>
                ) : (
                  <form onSubmit={handleNotifySubmit} className="space-y-2">
                    {notifyErr && <p className="text-xs text-[var(--cor-erro)]">{notifyErr}</p>}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        required
                        value={notifyEmail}
                        onChange={(e) => setNotifyEmail(e.target.value)}
                        placeholder="Digite seu e-mail para ser avisado"
                        className="flex-1 min-w-0 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm"
                      />
                      <input
                        type="text"
                        value={notifyPhone}
                        onChange={(e) => setNotifyPhone(e.target.value)}
                        placeholder="WhatsApp (opcional)"
                        className="sm:w-40 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm"
                      />
                      <button
                        type="submit"
                        className="h-10 px-4 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Avise-me
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Calculadora de Frete por CEP */}
            <div className="pt-4 border-t border-[var(--cor-borda)]">
              <div className="text-xs font-semibold text-[var(--cor-texto)] mb-2 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-[var(--cor-primaria)]" /> Calcular Frete e Prazo de Entrega
              </div>
              <form onSubmit={handleCalcShipping} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={9}
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  placeholder="Digite seu CEP (ex.: 01310-100)"
                  className="flex-1 min-w-0 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                />
                <button
                  type="submit"
                  disabled={shippingLoading}
                  className="h-10 px-4 rounded-[8px] bg-[var(--cor-grafite)] hover:bg-[var(--cor-grafite-escuro)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {shippingLoading ? 'Calculando...' : 'Calcular'}
                </button>
              </form>
              {shippingErr && <p className="text-xs text-[var(--cor-erro)] mt-1.5">{shippingErr}</p>}
              {shippingResult && (
                <div className="mt-2 p-2.5 rounded-[6px] bg-[var(--cor-fundo)] text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{shippingResult.rule_name}</strong> · Até {shippingResult.estimated_days} dia(s) úteis
                    </span>
                    <span className="font-bold text-[var(--cor-sucesso)] tabular-nums">
                      {shippingResult.free_shipping_applied ? 'FRETE GRÁTIS' : formatBRL(shippingResult.fee_cents)}
                    </span>
                  </div>
                  {(shippingResult.total_weight_kg || 0) > 0 && (
                    <div className="text-[11px] text-[var(--cor-texto-suave)] tabular-nums">
                      Peso estimado do item: {formatQtyBR(shippingResult.total_weight_kg || 0)} kg
                      {(shippingResult.bulk_surcharge_cents || 0) > 0 ? ' · Inclui logística para carga a granel/pesada' : ''}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Calculadora Contextual para Obra (m³ / mt / m²) */}
          <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
            {product.unit === 'm³' ? (
              <>
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--cor-texto)] mb-3">
                  <Calculator className="w-4 h-4 text-[var(--cor-primaria)]" />
                  Calculadora de Volume (Metros Cúbicos — m³)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Comprimento (m)</label>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={calcLength}
                      onChange={(e) => setCalcLength(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Largura (m)</label>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={calcWidth}
                      onChange={(e) => setCalcWidth(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Espessura (cm)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={calcThicknessCm}
                      onChange={(e) => setCalcThicknessCm(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Perda (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={calcWaste}
                      onChange={(e) => setCalcWaste(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-[6px] bg-[var(--cor-primaria-suave)] text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span>Volume estimado (com {wasteNum}% de margem):</span>
                    <strong className="tabular-nums">{rawCubicVolume.toFixed(2).replace('.', ',')} m³</strong>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[var(--cor-primaria)]">
                    <span>Quantidade recomendada:</span>
                    <span className="tabular-nums">{formatQtyBR(recommendedCubicM3)} m³</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => applyQty(recommendedCubicM3)}
                  className="mt-3 w-full h-10 rounded-[8px] border border-[var(--cor-primaria)] text-[var(--cor-primaria)] hover:bg-[var(--cor-primaria)] hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transicao-padrao cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Aplicar {formatQtyBR(recommendedCubicM3)} m³ no pedido
                </button>
              </>
            ) : product.unit === 'mt' ? (
              <>
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--cor-texto)] mb-3">
                  <Calculator className="w-4 h-4 text-[var(--cor-primaria)]" />
                  Calculadora de Metragem Linear (mt)
                </div>
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Metros por trecho</label>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={calcLength}
                      onChange={(e) => setCalcLength(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Nº de trechos</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={calcRuns}
                      onChange={(e) => setCalcRuns(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Sobra (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={calcWaste}
                      onChange={(e) => setCalcWaste(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-[6px] bg-[var(--cor-primaria-suave)] text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span>Metragem total (com {wasteNum}% de sobra):</span>
                    <strong className="tabular-nums">{rawLinearMeters.toFixed(2).replace('.', ',')} mt</strong>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[var(--cor-primaria)]">
                    <span>Quantidade recomendada:</span>
                    <span className="tabular-nums">{formatQtyBR(recommendedLinearMt)} mt</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => applyQty(recommendedLinearMt)}
                  className="mt-3 w-full h-10 rounded-[8px] border border-[var(--cor-primaria)] text-[var(--cor-primaria)] hover:bg-[var(--cor-primaria)] hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transicao-padrao cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Aplicar {formatQtyBR(recommendedLinearMt)} mt no pedido
                </button>
              </>
            ) : product.category_slug === 'tintas-vernizes' || product.unit === 'L' ? (
              <>
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--cor-texto)] mb-3">
                  <Calculator className="w-4 h-4 text-[var(--cor-primaria)]" />
                  Calculadora de Rendimento de Tinta / Impermeabilizante
                </div>
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Área a pintar (m²)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={calcArea}
                      onChange={(e) => setCalcArea(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Demãos</label>
                    <input
                      type="number"
                      min="1"
                      max="4"
                      step="1"
                      value={calcCoats}
                      onChange={(e) => setCalcCoats(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Perda (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={calcWaste}
                      onChange={(e) => setCalcWaste(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-[6px] bg-[var(--cor-primaria-suave)] text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span>Litros estimados ({coatsNum} demãos, rendimento 10 m²/L):</span>
                    <strong className="tabular-nums">{rawPaintLiters.toFixed(1).replace('.', ',')} L</strong>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[var(--cor-primaria)]">
                    <span>Quantidade recomendada:</span>
                    <span className="tabular-nums">{recommendedPaintUnits} {product.unit}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => applyQty(recommendedPaintUnits)}
                  className="mt-3 w-full h-10 rounded-[8px] border border-[var(--cor-primaria)] text-[var(--cor-primaria)] hover:bg-[var(--cor-primaria)] hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transicao-padrao cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Aplicar {recommendedPaintUnits} {product.unit} no pedido
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--cor-texto)] mb-3">
                  <Calculator className="w-4 h-4 text-[var(--cor-primaria)]" />
                  Calculadora de Quantidade para sua Obra
                </div>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Área total (m²)</label>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={calcArea}
                      onChange={(e) => setCalcArea(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--cor-texto-suave)] mb-1">Margem de perda (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={calcWaste}
                      onChange={(e) => setCalcWaste(e.target.value)}
                      className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-[6px] bg-[var(--cor-primaria-suave)] text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span>Área com margem de {wasteNum}%:</span>
                    <strong className="tabular-nums">{effectiveArea.toFixed(2).replace('.', ',')} m²</strong>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[var(--cor-primaria)]">
                    <span>Quantidade recomendada deste item:</span>
                    <span className="tabular-nums">
                      {neededUnits} {product.unit}
                    </span>
                  </div>
                  {product.category_slug === 'pisos-revestimentos' && (
                    <div className="pt-1.5 border-t border-[var(--cor-primaria)]/20 text-[var(--cor-texto-suave)] tabular-nums">
                      Estimativa complementar: <strong>{argamassaBags} sacos de argamassa (20kg)</strong> e{' '}
                      <strong>{groutKg} kg de rejunte</strong>.
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => applyQty(Math.max(1, neededUnits))}
                  className="mt-3 w-full h-10 rounded-[8px] border border-[var(--cor-primaria)] text-[var(--cor-primaria)] hover:bg-[var(--cor-primaria)] hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transicao-padrao cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Aplicar {neededUnits} {product.unit} no pedido
                </button>
              </>
            )}
            <p className="text-[11px] text-[var(--cor-texto-suave)] mt-3 leading-snug">
              * Os resultados acima são estimativas orientativas calculadas com base na área/volume informado e margem de perda. Confirme com o responsável técnico da sua obra antes da compra definitiva.
            </p>
          </div>
        </div>
      </div>

      {/* Abas: Descrição, Especificações, Avaliações */}
      <div className="mt-10 bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-hidden">
        <div className="flex border-b border-[var(--cor-borda)] bg-[var(--cor-fundo)] overflow-x-auto">
          {[
            { key: 'desc', label: 'Descrição Completa' },
            { key: 'specs', label: 'Especificações Técnicas' },
            { key: 'reviews', label: `Avaliações (${reviews.length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as 'desc' | 'specs' | 'reviews')}
              className={`h-12 px-6 text-sm font-semibold whitespace-nowrap border-b-2 transicao-padrao cursor-pointer ${
                activeTab === tab.key
                  ? 'border-[var(--cor-primaria)] text-[var(--cor-primaria)] bg-[var(--cor-branco)]'
                  : 'border-transparent text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'desc' && (
            <p className="text-sm text-[var(--cor-texto)] leading-relaxed max-w-3xl">{product.description}</p>
          )}

          {activeTab === 'specs' && (
            <div className="max-w-2xl border border-[var(--cor-borda)] rounded-[8px] overflow-hidden">
              {Object.entries(product.specs || {}).map(([k, v], i) => (
                <div
                  key={k}
                  className={`flex justify-between px-4 py-2.5 text-sm ${
                    i % 2 === 0 ? 'bg-[var(--cor-fundo)]' : 'bg-[var(--cor-branco)]'
                  }`}
                >
                  <span className="font-medium text-[var(--cor-texto-suave)]">{k}</span>
                  <span className="font-semibold text-[var(--cor-texto)]">{v}</span>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-4">
                {reviews.length === 0 ? (
                  <p className="text-sm text-[var(--cor-texto-suave)]">Este produto ainda não possui avaliações. Seja o primeiro a avaliar!</p>
                ) : (
                  reviews.map((rev) => (
                    <div key={rev.id} className="pb-4 border-b border-[var(--cor-borda)] last:border-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-semibold">{rev.author_name}</span>
                        <span className="text-xs text-[var(--cor-texto-suave)]">{formatDateBR(rev.created_at)}</span>
                      </div>
                      <div className="flex items-center gap-0.5 mb-1.5">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3.5 h-3.5 fill-[var(--cor-amarelo)] text-[var(--cor-amarelo)]" />
                        ))}
                      </div>
                      <p className="text-sm text-[var(--cor-texto)]">{rev.comment}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleReviewSubmit} className="lg:col-span-5 bg-[var(--cor-fundo)] p-4 rounded-[8px] space-y-3 h-fit">
                <h4 className="text-sm font-bold">Deixe sua avaliação</h4>
                <input
                  type="text"
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm"
                />
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm"
                >
                  <option value={5}>5 estrelas — Excelente</option>
                  <option value={4}>4 estrelas — Muito bom</option>
                  <option value={3}>3 estrelas — Bom</option>
                  <option value={2}>2 estrelas — Regular</option>
                  <option value={1}>1 estrela — Ruim</option>
                </select>
                <textarea
                  required
                  rows={3}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Conte como foi o desempenho na sua obra..."
                  className="w-full p-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm"
                />
                {revErr && <p className="text-xs text-[var(--cor-erro)]">{revErr}</p>}
                <button
                  type="submit"
                  className="w-full h-10 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white text-sm font-semibold cursor-pointer"
                >
                  Enviar Avaliação
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Produtos Relacionados */}
      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold mb-5">Quem comprou também levou</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {related.map((r) => (
              <ProductCard key={r.id} product={r} onNavigate={onNavigate} />
            ))}
          </div>
        </section>
      )}

      {/* Modal Zoom da Imagem */}
      <Modal open={zoomOpen} onClose={() => setZoomOpen(false)} title={product.name} maxWidth="max-w-2xl">
        <div className="space-y-3">
          <div className="h-64 sm:h-96 rounded-[8px] overflow-hidden bg-[var(--cor-fundo)]">
            <ProductArtwork
              categorySlug={product.category_slug}
              images={
                product.images && product.images.length > 0
                  ? [product.images[selectedImageIdx] || product.images[0]]
                  : []
              }
              alt={product.name}
              fit="contain"
              className="w-full h-full"
            />
          </div>
          {product.images && product.images.length > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto">
              {product.images.map((imgUrl, idx) => (
                <button
                  key={`zoom-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`w-14 h-14 rounded-[6px] overflow-hidden border-2 cursor-pointer ${
                    selectedImageIdx === idx ? 'border-[var(--cor-primaria)]' : 'border-[var(--cor-borda)]'
                  }`}
                >
                  <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
