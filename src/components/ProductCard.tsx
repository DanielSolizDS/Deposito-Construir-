import { lineTotalCents } from '../../shared/commerce.ts';
import React, { useState } from 'react';
import { Heart, ShoppingCart, Check, Minus, Plus } from 'lucide-react';
import type { Product } from '../types.ts';
import { formatBRL, formatQtyBR } from '../utils/format.ts';
import { useCart } from '../context/CartContext.tsx';
import { ProductArtwork } from './BrandMark.tsx';

function parseQtyValue(raw: string, allowFraction: boolean, maxQty: number): number {
  const num = Number(String(raw).replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return allowFraction ? 0.5 : 1;
  const clamped = Math.min(maxQty, allowFraction ? Math.round(num * 100) / 100 : Math.round(num));
  return Math.max(allowFraction ? 0.1 : 1, clamped);
}

export function ProductCard({
  product,
  onNavigate,
  layout = 'grid',
}: {
  product: Product;
  onNavigate: (path: string) => void;
  layout?: 'grid' | 'list';
}) {
  const { addItem, favorites, toggleFavorite } = useCart();
  const [added, setAdded] = useState(false);
  const [qtyInput, setQtyInput] = useState('1');
  const isFav = favorites.includes(product.id);
  const outOfStock = !product.allow_negative_stock && product.available_stock <= 0;
  const maxStock = product.allow_negative_stock ? 9999 : Math.max(0.1, product.available_stock);
  const stepVal = product.allow_fraction ? 0.5 : 1;
  const selectedQty = parseQtyValue(qtyInput, product.allow_fraction, maxStock);
  const hasPromo = product.promo_price_cents !== null && product.promo_price_cents < product.price_cents;
  const discountPct = hasPromo
    ? Math.round(((product.price_cents - product.effective_price_cents) / product.price_cents) * 100)
    : 0;

  const adjustQty = (e: React.MouseEvent, delta: number) => {
    e.stopPropagation();
    const minVal = product.allow_fraction ? 0.5 : 1;
    const next = Math.min(maxStock, Math.max(minVal, Math.round((selectedQty + delta) * 100) / 100));
    setQtyInput(String(next));
  };

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock) return;
    addItem(product, product.allow_fraction ? selectedQty : 1, true);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  if (layout === 'list') {
    return (
      <div
        onClick={() => onNavigate(`/produto/${product.id}`)}
        className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-4 flex flex-col sm:flex-row gap-4 hover:shadow-md transicao-padrao cursor-pointer"
      >
        <div className="w-full sm:w-44 h-40 rounded-[6px] overflow-hidden shrink-0 relative">
          <ProductArtwork categorySlug={product.category_slug} images={product.images} alt={product.name} className="w-full h-full" />
          {hasPromo && (
            <span className="absolute top-2 left-2 bg-[var(--cor-amarelo)] text-[var(--cor-texto)] text-[11px] font-bold px-2 py-0.5 rounded-[4px] tabular-nums">
              -{discountPct}%
            </span>
          )}
        </div>
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--cor-texto-suave)] mb-1">
              <span className="truncate">
                {product.category_name} · {product.brand_name} · SKU {product.sku}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(product.id);
                }}
                aria-label={isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                className="p-1.5 rounded-[6px] hover:bg-[var(--cor-fundo)] cursor-pointer shrink-0"
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-[var(--cor-primaria)] text-[var(--cor-primaria)]' : 'text-[var(--cor-texto-suave)]'}`} />
              </button>
            </div>
            <h3 className="text-base font-semibold text-[var(--cor-texto)] leading-snug mb-1">{product.name}</h3>
            <p className="text-xs text-[var(--cor-texto-suave)] line-clamp-2">{product.description}</p>
            {product.conversion_label && (
              <p className="text-xs text-[var(--cor-info)] font-medium mt-1.5">{product.conversion_label}</p>
            )}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3 mt-4 pt-3 border-t border-[var(--cor-borda)]">
            <div>
              {hasPromo && (
                <div className="text-xs text-[var(--cor-texto-suave)] line-through tabular-nums">
                  {formatBRL(product.price_cents)}
                </div>
              )}
              <div className="text-xl font-bold text-[var(--cor-texto)] tabular-nums">
                {formatBRL(product.effective_price_cents)}
                <span className="text-xs font-normal text-[var(--cor-texto-suave)]"> / {product.unit}</span>
              </div>
              {product.allow_fraction && selectedQty !== 1 && (
                <div className="text-xs font-semibold text-[var(--cor-primaria)] tabular-nums mt-0.5">
                  Total ({formatQtyBR(selectedQty)} {product.unit}): {formatBRL(lineTotalCents(product.effective_price_cents, selectedQty))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {product.allow_fraction && !outOfStock && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="h-11 inline-flex items-center border border-[var(--cor-borda)] rounded-[8px] bg-[var(--cor-fundo)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={(e) => adjustQty(e, -stepVal)}
                    aria-label="Diminuir quantidade"
                    className="w-8 h-full flex items-center justify-center hover:bg-[var(--cor-borda)]/60 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={qtyInput}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setQtyInput(e.target.value)}
                    onBlur={() => setQtyInput(String(selectedQty))}
                    aria-label={`Quantidade em ${product.unit}`}
                    className="w-11 text-center text-xs font-bold bg-transparent tabular-nums focus:outline-none"
                  />
                  <span className="text-[11px] font-semibold text-[var(--cor-texto-suave)] pr-1.5">{product.unit}</span>
                  <button
                    type="button"
                    onClick={(e) => adjustQty(e, stepVal)}
                    aria-label="Aumentar quantidade"
                    className="w-8 h-full flex items-center justify-center hover:bg-[var(--cor-borda)]/60 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                className={`h-11 px-5 rounded-[8px] text-sm font-semibold inline-flex items-center gap-2 transicao-padrao whitespace-nowrap shrink-0 cursor-pointer ${
                  outOfStock
                    ? 'bg-[var(--cor-fundo)] text-[var(--cor-texto-suave)] cursor-not-allowed'
                    : added
                      ? 'bg-[var(--cor-sucesso)] text-[var(--cor-branco)]'
                      : 'bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)]'
                }`}
              >
                {outOfStock ? (
                  'Esgotado'
                ) : added ? (
                  <>
                    <Check className="w-4 h-4" /> Adicionado
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4" /> Adicionar
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <article
      onClick={() => onNavigate(`/produto/${product.id}`)}
      className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-hidden flex flex-col hover:-translate-y-0.5 hover:shadow-md transicao-padrao cursor-pointer group"
    >
      <div className="h-48 relative overflow-hidden">
        <ProductArtwork categorySlug={product.category_slug} images={product.images} alt={product.name} className="w-full h-full" />
        {hasPromo && (
          <span className="absolute top-2.5 left-2.5 bg-[var(--cor-amarelo)] text-[var(--cor-texto)] text-[11px] font-bold px-2 py-0.5 rounded-[4px] tabular-nums">
            OFERTA -{discountPct}%
          </span>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(product.id);
          }}
          aria-label={isFav ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-[6px] bg-[var(--cor-branco)]/90 border border-[var(--cor-borda)] flex items-center justify-center hover:bg-[var(--cor-branco)] transicao-padrao cursor-pointer"
        >
          <Heart className={`w-4 h-4 ${isFav ? 'fill-[var(--cor-primaria)] text-[var(--cor-primaria)]' : 'text-[var(--cor-texto-suave)]'}`} />
        </button>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="text-[11px] font-medium text-[var(--cor-texto-suave)] uppercase tracking-wide truncate mb-1">
            {product.brand_name} · {product.category_name}
          </div>
          <h3 className="text-sm font-semibold text-[var(--cor-texto)] leading-snug line-clamp-2 group-hover:text-[var(--cor-primaria)] transicao-padrao">
            {product.name}
          </h3>
          {product.conversion_label && (
            <p className="text-[11px] text-[var(--cor-texto-suave)] mt-1 truncate">{product.conversion_label}</p>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-[var(--cor-borda)]">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              {hasPromo && (
                <div className="text-xs text-[var(--cor-texto-suave)] line-through tabular-nums leading-none mb-0.5">
                  {formatBRL(product.price_cents)}
                </div>
              )}
              <div className="text-lg font-bold text-[var(--cor-texto)] tabular-nums leading-tight">
                {formatBRL(product.effective_price_cents)}
                <span className="text-xs font-normal text-[var(--cor-texto-suave)]">/{product.unit}</span>
              </div>
              {product.allow_fraction && selectedQty !== 1 && (
                <div className="text-[11px] font-semibold text-[var(--cor-primaria)] tabular-nums mt-0.5">
                  {formatQtyBR(selectedQty)} {product.unit} = {formatBRL(lineTotalCents(product.effective_price_cents, selectedQty))}
                </div>
              )}
            </div>
            <span
              className={`text-[11px] font-medium ${
                outOfStock
                  ? 'text-[var(--cor-erro)]'
                  : product.available_stock <= product.min_stock
                    ? 'text-[#B45309]'
                    : 'text-[var(--cor-sucesso)]'
              }`}
            >
              {outOfStock ? 'Esgotado' : product.available_stock <= product.min_stock ? 'Últimas un.' : 'Em estoque'}
            </span>
          </div>

          {product.allow_fraction && !outOfStock ? (
            <div className="flex items-center gap-2">
              <div
                onClick={(e) => e.stopPropagation()}
                className="h-11 inline-flex items-center border border-[var(--cor-borda)] rounded-[8px] bg-[var(--cor-fundo)] overflow-hidden shrink-0"
              >
                <button
                  type="button"
                  onClick={(e) => adjustQty(e, -stepVal)}
                  aria-label="Diminuir quantidade"
                  className="w-7 h-full flex items-center justify-center hover:bg-[var(--cor-borda)]/60 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="text"
                  inputMode="decimal"
                  value={qtyInput}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setQtyInput(e.target.value)}
                  onBlur={() => setQtyInput(String(selectedQty))}
                  aria-label={`Quantidade em ${product.unit}`}
                  className="w-10 text-center text-xs font-bold bg-transparent tabular-nums focus:outline-none"
                />
                <span className="text-[10px] font-semibold text-[var(--cor-texto-suave)] pr-1">{product.unit}</span>
                <button
                  type="button"
                  onClick={(e) => adjustQty(e, stepVal)}
                  aria-label="Aumentar quantidade"
                  className="w-7 h-full flex items-center justify-center hover:bg-[var(--cor-borda)]/60 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={handleAdd}
                className={`flex-1 min-w-0 h-11 px-3 rounded-[8px] text-sm font-semibold inline-flex items-center justify-center gap-1.5 transicao-padrao whitespace-nowrap cursor-pointer ${
                  added
                    ? 'bg-[var(--cor-sucesso)] text-[var(--cor-branco)]'
                    : 'bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)]'
                }`}
              >
                {added ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" /> Adicionado
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4 shrink-0" /> Adicionar
                  </>
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleAdd}
              className={`w-full h-11 rounded-[8px] text-sm font-semibold inline-flex items-center justify-center gap-2 transicao-padrao whitespace-nowrap cursor-pointer ${
                outOfStock
                  ? 'bg-[var(--cor-fundo)] text-[var(--cor-texto-suave)] cursor-not-allowed'
                  : added
                    ? 'bg-[var(--cor-sucesso)] text-[var(--cor-branco)]'
                    : 'bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)]'
              }`}
            >
              {outOfStock ? (
                'Avise-me na página'
              ) : added ? (
                <>
                  <Check className="w-4 h-4" /> No Carrinho
                </>
              ) : (
                <>
                  <ShoppingCart className="w-4 h-4" /> Adicionar
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
