import { lineTotalCents } from '../../../shared/commerce.ts';
import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  ShoppingCart,
  User as UserIcon,
  Heart,
  Menu,
  X,
  Phone,
  MapPin,
  Clock,
  ChevronDown,
  Trash2,
  Plus,
  Minus,
  MessageCircle,
  ShieldCheck,
  LayoutDashboard,
} from 'lucide-react';
import type { Category, Product } from '../../types.ts';
import { ConstruirLogo, CategoryIcon, MascotWorker, ProductArtwork } from '../../components/BrandMark.tsx';
import { useCart } from '../../context/CartContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../utils/api.ts';
import { buildWhatsAppLink, formatBRL, formatQtyBR } from '../../utils/format.ts';

export function StoreLayout({
  children,
  compactHome = false,
  categories,
  settings,
  onNavigate,
}: {
  children: React.ReactNode;
  compactHome?: boolean;
  categories: Category[];
  settings: Record<string, any>;
  onNavigate: (path: string) => void;
}) {
  const { items, favorites, isDrawerOpen, setDrawerOpen, updateQty, removeItem, totalItemsCount, subtotalCents } = useCart();
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [cookieAccepted, setCookieAccepted] = useState(() => {
    try {
      return Boolean(localStorage.getItem('construir_lgpd_consent'));
    } catch {
      return false;
    }
  });
  const [cookieConfigOpen, setCookieConfigOpen] = useState(false);
  const [cookiePrefs, setCookiePrefs] = useState({ analytics: true, marketing: false });
  const searchRef = useRef<HTMLDivElement>(null);

  const saveLgpdConsent = async (prefs: { essential: boolean; analytics: boolean; marketing: boolean }) => {
    let visitorId = 'anon';
    try {
      visitorId = localStorage.getItem('construir_visitor_id') || crypto.randomUUID?.() || `vis_${Date.now()}`;
      localStorage.setItem('construir_visitor_id', visitorId);
      localStorage.setItem('construir_lgpd_consent', JSON.stringify({ ...prefs, savedAt: new Date().toISOString() }));
    } catch {
      // ignore storage failure
    }
    setCookieAccepted(true);
    setCookieConfigOpen(false);
    try {
      await apiFetch('/api/public/consent', {
        method: 'POST',
        body: JSON.stringify({ visitor_id: visitorId, preferences: prefs }),
      });
    } catch {
      // keep local consent saved
    }
  };

  const company = settings.company || {
    name: 'Depósito Construir',
    phone: 'Telefone não informado',
    whatsapp: '',
    address: 'Endereço a confirmar com a loja',
    hours: 'Horários a confirmar',
  };
  const topbarNotice = settings.topbar_notice || 'Materiais e planejamento para cada etapa da sua obra';

  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ items: Product[] }>(`/api/public/products?q=${encodeURIComponent(q)}&limit=6`);
        setSuggestions(res.items);
      } catch {
        setSuggestions([]);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    onNavigate(`/catalogo?q=${encodeURIComponent(searchTerm.trim())}`);
  };

  return (
    <div className="store-shell min-h-screen flex flex-col bg-[var(--cor-fundo)] text-[var(--cor-texto)]">
      <a className="skip-link" href="#store-main">Ir para o conteúdo</a>
      {/* Barra superior fina laranja configurável */}
      <div className="bg-[var(--cor-primaria)] text-[var(--cor-branco)] text-xs font-medium py-2 px-4 text-center">
        <p className="max-w-7xl mx-auto truncate">{topbarNotice}</p>
      </div>

      {/* Header Grafite Fixo */}
      <header className="sticky top-0 z-40 bg-[var(--cor-grafite)] text-[var(--cor-branco)] shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zona 1: Logo + Hamburger Mobile/Tablet */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de categorias"
              className="lg:hidden w-11 h-11 rounded-[8px] flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
            >
              <Menu className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-left cursor-pointer"
              aria-label="Ir para a página inicial"
            >
              <span className="sm:hidden"><ConstruirLogo compact /></span>
              <span className="hidden sm:inline-block"><ConstruirLogo /></span>
            </button>
          </div>

          {/* Busca grande com autocompletar (Desktop) */}
          <div ref={searchRef} className="hidden md:block flex-1 max-w-xl relative">
            <form onSubmit={handleSearchSubmit} className="flex">
              <input
                type="search"
                value={searchTerm}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Buscar por cimento, porcelanato, tinta, marca ou SKU..."
                className="w-full h-11 pl-4 pr-12 rounded-[8px] bg-[var(--cor-branco)] text-[var(--cor-texto)] text-sm placeholder:text-[var(--cor-texto-suave)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Pesquisar produtos"
                className="absolute right-1.5 top-1.5 w-8 h-8 rounded-[6px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] flex items-center justify-center cursor-pointer transicao-padrao"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-12 bg-[var(--cor-branco)] text-[var(--cor-texto)] rounded-[8px] shadow-xl border border-[var(--cor-borda)] overflow-hidden z-50">
                {suggestions.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => {
                      setShowSuggestions(false);
                      onNavigate(`/produto/${prod.id}`);
                    }}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--cor-primaria-suave)] text-left border-b border-[var(--cor-borda)] last:border-0 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{prod.name}</div>
                      <div className="text-xs text-[var(--cor-texto-suave)]">
                        {prod.brand_name} · SKU {prod.sku}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-[var(--cor-primaria)] tabular-nums shrink-0">
                      {formatBRL(prod.effective_price_cents)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Ações do Header */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={buildWhatsAppLink(company.whatsapp, 'Olá! Gostaria de falar com um atendente do Depósito Construir.')}
              target="_blank"
              rel="noreferrer"
              className="hidden xl:inline-flex h-11 px-3.5 rounded-[8px] bg-[#22A559] hover:bg-[#1C8B4A] text-[var(--cor-branco)] text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 transicao-padrao"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </a>

            <button
              type="button"
              onClick={() => onNavigate('/conta')}
              className="h-11 px-3 rounded-[8px] hover:bg-white/10 inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transicao-padrao"
            >
              <UserIcon className="w-5 h-5" />
              <span className="hidden sm:inline">{user ? user.name.split(' ')[0] : 'Minha Conta'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/conta?tab=favoritos')}
              aria-label="Favoritos"
              className="hidden sm:inline-flex relative h-11 w-11 rounded-[8px] hover:bg-white/10 items-center justify-center cursor-pointer transicao-padrao"
            >
              <Heart className="w-5 h-5" />
              {favorites.length > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--cor-amarelo)] text-[var(--cor-texto)] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {favorites.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir carrinho de compras"
              className="relative h-11 px-3.5 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transicao-padrao"
            >
              <ShoppingCart className="w-5 h-5" />
              <span className="hidden sm:inline">Carrinho</span>
              <span className="min-w-[20px] h-5 px-1.5 rounded bg-[var(--cor-grafite)] text-[var(--cor-amarelo)] text-xs font-bold flex items-center justify-center tabular-nums">
                {totalItemsCount}
              </span>
            </button>
          </div>
        </div>

        {/* Busca Mobile (não fixa para manter barra superior enxuta no celular) */}
      </header>
      <div className="md:hidden bg-[var(--cor-grafite)] px-3 pb-3 pt-0.5 border-t border-white/10">
        <form onSubmit={handleSearchSubmit} className="relative">
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar materiais, marcas ou SKU..."
            className="w-full h-11 pl-4 pr-11 rounded-[8px] bg-[var(--cor-branco)] text-[var(--cor-texto)] text-sm"
          />
          <button
            type="submit"
            aria-label="Pesquisar"
            className="absolute right-1.5 top-1.5 w-8 h-8 rounded-[6px] bg-[var(--cor-primaria)] text-white flex items-center justify-center"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Barra de Navegação e Megamenu (Desktop) */}
      <nav className="hidden lg:block bg-[var(--cor-grafite-escuro)] text-[var(--cor-branco)] border-t border-white/10 relative z-30">
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between h-11 text-sm">
          <div className="flex items-center gap-6">
            <div
              className="relative"
              onMouseEnter={() => setMegaMenuOpen(true)}
              onMouseLeave={() => setMegaMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => setMegaMenuOpen(!megaMenuOpen)}
                className="h-11 inline-flex items-center gap-1.5 font-semibold text-[var(--cor-amarelo)] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
                Todas as Categorias
                <ChevronDown className="w-4 h-4" />
              </button>

              {megaMenuOpen && (
                <div className="absolute left-0 top-11 w-[680px] max-w-[calc(100vw-2rem)] bg-[var(--cor-branco)] text-[var(--cor-texto)] rounded-b-[8px] shadow-2xl border border-[var(--cor-borda)] p-5 grid grid-cols-3 gap-3 z-50">
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setMegaMenuOpen(false);
                          onNavigate(`/catalogo?categoria=${cat.slug}`);
                        }}
                        className="flex items-center gap-2.5 p-2.5 rounded-[8px] hover:bg-[var(--cor-primaria-suave)] hover:text-[var(--cor-primaria)] text-left text-xs font-medium transicao-padrao cursor-pointer"
                      >
                        <CategoryIcon iconName={cat.icon} className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" />
                        <span className="truncate">{cat.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/catalogo?promo=1')}
                className="hover:text-[var(--cor-amarelo)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ofertas da Semana
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/catalogo')}
                className="hover:text-[var(--cor-primaria)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Catálogo Completo
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/orcamento')}
                className="hover:text-[var(--cor-primaria)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Orçamento de Obra
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/sobre')}
                className="hover:text-[var(--cor-primaria)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sobre Nós
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contato')}
                className="hover:text-[var(--cor-primaria)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Contato
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D0D5D9] hover:text-[var(--cor-primaria)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Painel / PDV
            </button>
          </div>
      </nav>

      {/* Menu Mobile e Tablet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-80 max-w-[85vw] bg-[var(--cor-grafite)] text-[var(--cor-branco)] h-full flex flex-col overflow-y-auto p-5">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <ConstruirLogo compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="w-10 h-10 rounded-[8px] flex items-center justify-center hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="py-4 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/catalogo?promo=1');
                }}
                className="w-full min-h-[44px] text-left px-3 py-2.5 rounded-[8px] text-sm font-semibold text-[var(--cor-amarelo)] hover:bg-white/10 cursor-pointer"
              >
                Ofertas da Semana
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/catalogo');
                }}
                className="w-full min-h-[44px] text-left px-3 py-2.5 rounded-[8px] text-sm hover:bg-white/10 cursor-pointer"
              >
                Catálogo Completo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/orcamento');
                }}
                className="w-full min-h-[44px] text-left px-3 py-2.5 rounded-[8px] text-sm hover:bg-white/10 cursor-pointer"
              >
                Orçamento de Obra
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/conta?tab=favoritos');
                }}
                className="w-full min-h-[44px] text-left px-3 py-2.5 rounded-[8px] text-sm hover:bg-white/10 cursor-pointer"
              >
                Meus Favoritos ({favorites.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/sobre');
                }}
                className="w-full min-h-[44px] text-left px-3 py-2.5 rounded-[8px] text-sm hover:bg-white/10 cursor-pointer"
              >
                Sobre Nós
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/contato');
                }}
                className="w-full min-h-[44px] text-left px-3 py-2.5 rounded-[8px] text-sm hover:bg-white/10 cursor-pointer"
              >
                Contato
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/admin');
                }}
                className="w-full min-h-[44px] text-left px-3 py-2.5 rounded-[8px] text-sm text-[var(--cor-primaria)] font-semibold hover:bg-white/10 cursor-pointer"
              >
                Painel Administrativo / PDV
              </button>
              <div className="pt-3 pb-1 px-3 text-xs font-semibold uppercase tracking-wider text-[#C7CDD1]">Categorias</div>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate(`/catalogo?categoria=${cat.slug}`);
                  }}
                  className="w-full min-h-[44px] text-left px-3 py-2 rounded-[8px] text-sm flex items-center gap-2.5 hover:bg-white/10 cursor-pointer"
                >
                  <CategoryIcon iconName={cat.icon} className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" />
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mini-Carrinho Lateral */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-full max-w-md bg-[var(--cor-branco)] text-[var(--cor-texto)] h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 bg-[var(--cor-grafite)] text-[var(--cor-branco)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[var(--cor-primaria)]" />
                <h2 className="text-base font-semibold">Seu Carrinho ({totalItemsCount})</h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar carrinho"
                className="w-9 h-9 rounded-[8px] flex items-center justify-center hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-8">
                  <MascotWorker size={96} className="mb-3" />
                  <h3 className="text-base font-semibold text-[var(--cor-texto)] mb-1">Seu carrinho está vazio!</h3>
                  <p className="text-sm text-[var(--cor-texto-suave)] mb-5">
                    Explore nossas categorias e adicione os materiais da sua obra.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigate('/catalogo');
                    }}
                    className="h-11 px-5 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] text-sm font-semibold cursor-pointer"
                  >
                    Ver Catálogo
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {items.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex gap-3 pb-4 border-b border-[var(--cor-borda)] last:border-0"
                    >
                      <div className="w-16 h-16 rounded-[6px] overflow-hidden shrink-0 border border-[var(--cor-borda)]">
                        <ProductArtwork
                          categorySlug={item.product.category_slug}
                          images={item.product.images}
                          alt={item.product.name}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-medium text-[var(--cor-texto)] line-clamp-2 leading-snug">
                          {item.product.name}
                        </h4>
                        <div className="text-xs text-[var(--cor-texto-suave)] mt-0.5 tabular-nums">
                          {formatBRL(item.product.effective_price_cents)} / {item.product.unit}
                        </div>
                        <div className="flex items-center justify-between mt-2">
                          <div className="inline-flex items-center border border-[var(--cor-borda)] rounded-[6px]">
                            <button
                              type="button"
                              onClick={() =>
                                updateQty(
                                  item.product.id,
                                  item.product.allow_fraction ? Math.round((item.qty - 0.5) * 100) / 100 : item.qty - 1
                                )
                              }
                              aria-label="Diminuir quantidade"
                              className="w-8 h-8 flex items-center justify-center hover:bg-[var(--cor-fundo)] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-semibold tabular-nums whitespace-nowrap">
                              {formatQtyBR(item.qty)} {item.product.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateQty(
                                  item.product.id,
                                  item.product.allow_fraction ? Math.round((item.qty + 0.5) * 100) / 100 : item.qty + 1
                                )
                              }
                              aria-label="Aumentar quantidade"
                              className="w-8 h-8 flex items-center justify-center hover:bg-[var(--cor-fundo)] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold tabular-nums">
                              {formatBRL(lineTotalCents(item.product.effective_price_cents, item.qty))}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeItem(item.product.id)}
                              aria-label="Remover item"
                              className="p-1.5 text-[var(--cor-texto-suave)] hover:text-[var(--cor-erro)] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="p-5 border-t border-[var(--cor-borda)] bg-[var(--cor-fundo)] space-y-3">
                <div className="flex items-center justify-between text-base font-bold">
                  <span>Subtotal</span>
                  <span className="tabular-nums text-[var(--cor-texto)]">{formatBRL(subtotalCents)}</span>
                </div>
                <p className="text-xs text-[var(--cor-texto-suave)]">
                  Frete, cupom e desconto de 5% no PIX são calculados no checkout.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigate('/checkout');
                  }}
                  className="w-full h-12 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] font-semibold text-sm transicao-padrao cursor-pointer"
                >
                  Finalizar Compra
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Conteúdo Principal */}
      <main id="store-main" tabIndex={-1} className="flex-1">{children}</main>

      {/* Rodapé Grafite */}
      {!compactHome && <footer className="bg-[var(--cor-grafite-escuro)] text-[#D0D5D9] mt-16 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <ConstruirLogo />
            <p className="text-sm mt-4 leading-relaxed">
              SUA OBRA, nossa solução. Tudo em materiais de construção, elétrica, hidráulica e acabamento com entrega rápida.
            </p>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[var(--cor-primaria)] shrink-0 mt-0.5" />
                <span>{company.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" />
                <span>{company.hours}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" />
                <span>{company.phone}</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-[var(--cor-branco)] font-semibold text-sm mb-3">Departamentos</h4>
            <ul className="space-y-2 text-xs">
              {categories.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/catalogo?categoria=${c.slug}`)}
                    className="hover:text-[var(--cor-primaria)] cursor-pointer"
                  >
                    {c.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-[var(--cor-branco)] font-semibold text-sm mb-3">Atendimento & Links</h4>
            <ul className="space-y-2 text-xs">
              <li><button type="button" onClick={() => onNavigate('/orcamento')} className="hover:text-[var(--cor-primaria)] cursor-pointer">Orçamento de Obra</button></li>
              <li><button type="button" onClick={() => onNavigate('/sobre')} className="hover:text-[var(--cor-primaria)] cursor-pointer">Sobre o Depósito Construir</button></li>
              <li><button type="button" onClick={() => onNavigate('/contato')} className="hover:text-[var(--cor-primaria)] cursor-pointer">Fale Conosco</button></li>
              <li><button type="button" onClick={() => onNavigate('/faq')} className="hover:text-[var(--cor-primaria)] cursor-pointer">Dúvidas Frequentes (FAQ)</button></li>
              <li><button type="button" onClick={() => onNavigate('/trocas')} className="hover:text-[var(--cor-primaria)] cursor-pointer">Trocas e Devoluções</button></li>
              <li><button type="button" onClick={() => onNavigate('/privacidade')} className="hover:text-[var(--cor-primaria)] cursor-pointer">Política de Privacidade (LGPD)</button></li>
              <li><button type="button" onClick={() => onNavigate('/termos')} className="hover:text-[var(--cor-primaria)] cursor-pointer">Termos de Uso</button></li>
            </ul>
          </div>

          <div>
            <h4 className="text-[var(--cor-branco)] font-semibold text-sm mb-3">Pagamento & Segurança</h4>
            <p className="text-xs mb-3">Consulte no checkout as formas de pagamento, parcelamento e condições disponíveis.</p>
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-white">
              <span className="px-2.5 py-1 rounded bg-white/10">PIX</span>
              <span className="px-2.5 py-1 rounded bg-white/10">Visa / Master</span>
              <span className="px-2.5 py-1 rounded bg-white/10">Boleto</span>
              <span className="px-2.5 py-1 rounded bg-white/10">Elo / Hipercard</span>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--cor-sucesso)] font-medium">
              <ShieldCheck className="w-4 h-4" />
              Dados de cartão tratados pelo provedor de pagamento
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="mt-4 inline-flex items-center gap-1.5 text-xs text-[var(--cor-amarelo)] hover:underline cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Acessar Painel Administrativo / PDV
            </button>
          </div>
        </div>
        <div className="bg-[#1B1E21] py-4 px-4 text-center text-xs text-[#C7CDD1]">
          © {new Date().getFullYear()} Depósito Construir · {company.cnpj ? `CNPJ ${company.cnpj} · ` : ''} · Todos os direitos reservados.
        </div>
      </footer>}
      {compactHome && <footer className="home-footer"><span>© {new Date().getFullYear()} Depósito Construir</span><nav aria-label="Links institucionais"><a href="/sobre" onClick={e=>{e.preventDefault();onNavigate('/sobre')}}>Sobre a loja</a><a href="/privacidade" onClick={e=>{e.preventDefault();onNavigate('/privacidade')}}>Privacidade</a><a href="/admin" onClick={e=>{e.preventDefault();onNavigate('/admin')}}>Administração / PDV</a></nav></footer>}

      {/* Botão flutuante de WhatsApp */}
      <a
        href={buildWhatsAppLink(company.whatsapp, 'Olá! Vim pelo site do Depósito Construir e preciso de atendimento.')}
        target="_blank"
        rel="noreferrer"
        aria-label="Atendimento via WhatsApp"
        className="fixed bottom-4 right-4 z-40 h-11 sm:h-12 px-3.5 sm:px-4 rounded-full bg-[#22A559] hover:bg-[#1B8A49] text-white shadow-lg inline-flex items-center gap-2 text-sm font-semibold transicao-padrao"
      >
        <MessageCircle className="w-5 h-5" />
        <span className="hidden sm:inline">Fale no WhatsApp</span>
      </a>

      {/* Banner de Cookies (LGPD) */}
      {!cookieAccepted && (
        <div className="fixed bottom-18 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-lg z-40 bg-[var(--cor-grafite)] text-[var(--cor-branco)] border border-white/15 rounded-[8px] p-4 shadow-xl space-y-3 text-xs">
          <p className="leading-relaxed">
            Usamos cookies essenciais para manter seu carrinho e sessão seguros, e cookies opcionais conforme nossa{' '}
            <button type="button" onClick={() => onNavigate('/privacidade')} className="underline text-[var(--cor-amarelo)] cursor-pointer">
              Política de Privacidade (LGPD)
            </button>.
          </p>
          {cookieConfigOpen && (
            <div className="p-2.5 rounded bg-black/25 space-y-2 border border-white/10">
              <label className="flex items-center justify-between gap-2 text-[#D0D5D9]">
                <span>Cookies Essenciais (carrinho e autenticação)</span>
                <span className="text-[11px] font-semibold text-[var(--cor-amarelo)]">Sempre ativo</span>
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Análise de navegação</span>
                <input
                  type="checkbox"
                  checked={cookiePrefs.analytics}
                  onChange={(e) => setCookiePrefs((p) => ({ ...p, analytics: e.target.checked }))}
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Ofertas personalizadas</span>
                <input
                  type="checkbox"
                  checked={cookiePrefs.marketing}
                  onChange={(e) => setCookiePrefs((p) => ({ ...p, marketing: e.target.checked }))}
                />
              </label>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCookieConfigOpen((prev) => !prev)}
              className="h-9 px-3 rounded-[6px] border border-white/25 text-[#E5E7EB] hover:bg-white/10 font-medium cursor-pointer"
            >
              {cookieConfigOpen ? 'Ocultar opções' : 'Preferências'}
            </button>
            {cookieConfigOpen ? (
              <button
                type="button"
                onClick={() => saveLgpdConsent({ essential: true, ...cookiePrefs })}
                className="h-9 px-4 rounded-[6px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold cursor-pointer"
              >
                Salvar Preferências
              </button>
            ) : (
              <button
                type="button"
                onClick={() => saveLgpdConsent({ essential: true, analytics: true, marketing: true })}
                className="h-9 px-4 rounded-[6px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold cursor-pointer"
              >
                Aceitar Todos
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
