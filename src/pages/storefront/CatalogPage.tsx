import React, { useEffect, useState } from 'react';
import { Filter, LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react';
import type { Brand, Category, Product } from '../../types.ts';
import { apiFetch } from '../../utils/api.ts';
import { ProductCard } from '../../components/ProductCard.tsx';
import { EmptyState, ErrorState, SkeletonGrid } from '../../components/UI.tsx';

export function CatalogPage({
  categories,
  brands,
  queryString,
  onNavigate,
}: {
  categories: Category[];
  brands: Brand[];
  queryString: string;
  onNavigate: (path: string) => void;
}) {
  const urlParams = new URLSearchParams(queryString);
  const [q, setQ] = useState(urlParams.get('q') || '');
  const [category, setCategory] = useState(urlParams.get('categoria') || '');
  const [brand, setBrand] = useState(urlParams.get('marca') || '');
  const [promoOnly, setPromoOnly] = useState(urlParams.get('promo') === '1');
  const [newOnly, setNewOnly] = useState(urlParams.get('new') === '1');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState(urlParams.get('sort') || 'relevance');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Sincronizar quando o queryString muda pela navegação do header
  useEffect(() => {
    const p = new URLSearchParams(queryString);
    setQ(p.get('q') || '');
    setCategory(p.get('categoria') || '');
    setBrand(p.get('marca') || '');
    setPromoOnly(p.get('promo') === '1');
    setNewOnly(p.get('new') === '1');
    setSort(p.get('sort') || 'relevance');
    setPage(1);
  }, [queryString]);

  const fetchProducts = async () => {
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (category) sp.set('category', category);
      if (brand) sp.set('brand', brand);
      if (promoOnly) sp.set('promo', '1');
      if (newOnly) sp.set('new', '1');
      if (availableOnly) sp.set('available', '1');
      if (minPrice) sp.set('minPrice', minPrice);
      if (maxPrice) sp.set('maxPrice', maxPrice);
      sp.set('sort', sort);
      sp.set('page', String(page));
      sp.set('limit', '12');

      const res = await apiFetch<{ items: Product[]; total: number; totalPages: number }>(`/api/public/products?${sp.toString()}`);
      setProducts(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar catálogo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [q, category, brand, promoOnly, newOnly, availableOnly, minPrice, maxPrice, sort, page]);

  const clearFilters = () => {
    setQ('');
    setCategory('');
    setBrand('');
    setPromoOnly(false);
    setNewOnly(false);
    setAvailableOnly(false);
    setMinPrice('');
    setMaxPrice('');
    setSort('relevance');
    setPage(1);
    onNavigate('/catalogo');
  };

  const FiltersPanel = (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--cor-texto-suave)] mb-2.5">Categorias</h3>
        <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => {
              setCategory('');
              setPage(1);
            }}
            className={`w-full text-left px-3 py-2 rounded-[6px] text-xs font-medium cursor-pointer ${
              category === '' ? 'bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)] font-semibold' : 'hover:bg-[var(--cor-fundo)]'
            }`}
          >
            Todas as Categorias
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCategory(c.slug);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 rounded-[6px] text-xs font-medium cursor-pointer ${
                category === c.slug
                  ? 'bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)] font-semibold'
                  : 'hover:bg-[var(--cor-fundo)]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-[var(--cor-borda)] pt-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--cor-texto-suave)] mb-2.5">Marcas</h3>
        <select
          value={brand}
          onChange={(e) => {
            setBrand(e.target.value);
            setPage(1);
          }}
          className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-branco)] text-sm"
        >
          <option value="">Todas as Marcas</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="border-t border-[var(--cor-borda)] pt-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--cor-texto-suave)] mb-2.5">Faixa de Preço (R$)</h3>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Mínimo"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
          />
          <input
            type="number"
            min="0"
            placeholder="Máximo"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="border-t border-[var(--cor-borda)] pt-4 space-y-2.5">
        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={promoOnly}
            onChange={(e) => {
              setPromoOnly(e.target.checked);
              setPage(1);
            }}
            className="w-4 h-4 accent-[var(--cor-primaria)]"
          />
          <span>Somente em promoção</span>
        </label>
        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => {
              setAvailableOnly(e.target.checked);
              setPage(1);
            }}
            className="w-4 h-4 accent-[var(--cor-primaria)]"
          />
          <span>Somente com estoque</span>
        </label>
      </div>

      <button
        type="button"
        onClick={clearFilters}
        className="w-full h-10 rounded-[8px] border border-[var(--cor-borda)] text-xs font-semibold hover:bg-[var(--cor-fundo)] cursor-pointer"
      >
        Limpar Filtros
      </button>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--cor-texto)]">
            <span className="font-display uppercase tracking-wide">CATÁLOGO</span> de Produtos
          </h1>
          <p className="text-sm text-[var(--cor-texto-suave)] mt-0.5 tabular-nums">
            {total} {total === 1 ? 'produto encontrado' : 'produtos encontrados'}
            {q ? ` para "${q}"` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden h-11 px-4 rounded-[8px] bg-[var(--cor-branco)] border border-[var(--cor-borda)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" /> Filtros
          </button>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            aria-label="Ordenar produtos"
            className="flex-1 sm:flex-none min-w-0 h-11 px-3 rounded-[8px] bg-[var(--cor-branco)] border border-[var(--cor-borda)] text-sm font-medium"
          >
            <option value="relevance">Relevância</option>
            <option value="bestsellers">Mais vendidos</option>
            <option value="price_asc">Menor preço</option>
            <option value="price_desc">Maior preço</option>
            <option value="az">Ordem alfabética (A-Z)</option>
          </select>

          <div className="hidden sm:flex items-center bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Visualizar em grade"
              className={`w-9 h-9 rounded-[6px] flex items-center justify-center cursor-pointer ${
                viewMode === 'grid' ? 'bg-[var(--cor-grafite)] text-white' : 'text-[var(--cor-texto-suave)]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Visualizar em lista"
              className={`w-9 h-9 rounded-[6px] flex items-center justify-center cursor-pointer ${
                viewMode === 'list' ? 'bg-[var(--cor-grafite)] text-white' : 'text-[var(--cor-texto-suave)]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar Desktop */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5 sticky top-28">
            <div className="flex items-center gap-2 font-semibold text-sm mb-4 pb-3 border-b border-[var(--cor-borda)]">
              <Filter className="w-4 h-4 text-[var(--cor-primaria)]" /> Filtrar Materiais
            </div>
            {FiltersPanel}
          </div>
        </aside>

        {/* Lista de Resultados */}
        <div className="lg:col-span-9">
          {loading ? (
            <SkeletonGrid count={6} />
          ) : error ? (
            <ErrorState message={error} onRetry={fetchProducts} />
          ) : products.length === 0 ? (
            <EmptyState
              title="Nenhum material encontrado"
              description="Tente remover alguns filtros ou buscar por outro termo, marca ou código SKU."
              actionLabel="Limpar filtros e ver tudo"
              onAction={clearFilters}
            />
          ) : (
            <>
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-5'
                    : 'space-y-4'
                }
              >
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} onNavigate={onNavigate} layout={viewMode} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-branco)] text-sm font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Anterior
                  </button>
                  <span className="text-sm font-medium px-3 tabular-nums">
                    Página {page} de {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-branco)] text-sm font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Próxima
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Drawer Filtros Mobile */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileFiltersOpen(false)} />
          <div className="relative w-80 max-w-[85vw] bg-[var(--cor-branco)] h-full p-5 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--cor-borda)]">
              <span className="font-semibold text-base">Filtros</span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-9 h-9 rounded-[8px] flex items-center justify-center hover:bg-[var(--cor-fundo)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {FiltersPanel}
          </div>
        </div>
      )}
    </div>
  );
}
