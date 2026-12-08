import React, { useEffect, useState } from 'react';
import {
  Truck,
  Store,
  CreditCard,
  Headphones,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Star,
  ClipboardList,
  CheckCircle2,
} from 'lucide-react';
import type { Banner, Brand, Category, Product } from '../../types.ts';
import { apiFetch } from '../../utils/api.ts';
import { BRAND_BANNER_IMAGE, CategoryIcon, MascotWorker } from '../../components/BrandMark.tsx';
import { ProductCard } from '../../components/ProductCard.tsx';
import { ErrorState, SkeletonGrid } from '../../components/UI.tsx';

export function HomePage({
  categories,
  brands,
  banners,
  onNavigate,
}: {
  categories: Category[];
  brands: Brand[];
  banners: Banner[];
  onNavigate: (path: string) => void;
}) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [offers, setOffers] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [showcaseTab, setShowcaseTab] = useState<'bestsellers' | 'new'>('bestsellers');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');
  const [newsletterErr, setNewsletterErr] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [offersRes, bestRes, newRes] = await Promise.all([
        apiFetch<{ items: Product[] }>('/api/public/products?promo=1&limit=4'),
        apiFetch<{ items: Product[] }>('/api/public/products?sort=bestsellers&limit=4'),
        apiFetch<{ items: Product[] }>('/api/public/products?new=1&limit=4'),
      ]);
      setOffers(offersRes.items);
      setBestSellers(bestRes.items);
      setNewArrivals(newRes.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar vitrine.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const slides =
    banners.length > 0
      ? banners
      : [
          {
            id: 1,
            title: 'SUA OBRA, nossa solução.',
            subtitle: 'Do cimento ao porcelanato: mais de 60 itens em estoque imediato com entrega expressa e retirada em 2h.',
            cta_text: 'Explorar Catálogo',
            cta_link: '/catalogo',
            image_url: BRAND_BANNER_IMAGE,
            sort_order: 1,
          },
        ];

  const activeSlide = slides[slideIdx % slides.length];

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterErr('');
    setNewsletterMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/public/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail }),
      });
      setNewsletterMsg(res.message);
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterErr(err instanceof Error ? err.message : 'Erro ao cadastrar e-mail.');
    }
  };

  return (
    <div>
      {/* Hero Principal em Carrossel */}
      <section className="bg-[var(--cor-grafite)] text-[var(--cor-branco)] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-8 sm:py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-6 space-y-4 sm:space-y-5">
            <div className="text-xs font-semibold uppercase tracking-widest text-[var(--cor-amarelo)]">
              Depósito Construir · Da fundação ao acabamento
            </div>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl leading-[1.08]">
              {activeSlide.title.includes('SUA OBRA') ? (
                <>
                  <span className="font-display uppercase tracking-wide text-[var(--cor-branco)]">SUA OBRA, </span>
                  <span className="font-bold text-[var(--cor-primaria)]">nossa solução.</span>
                </>
              ) : (
                <span className="font-display uppercase">{activeSlide.title}</span>
              )}
            </h1>
            <p className="text-sm sm:text-base text-[#D0D5D9] max-w-xl leading-relaxed">{activeSlide.subtitle}</p>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate(activeSlide.cta_link || '/catalogo')}
                className="h-12 px-6 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] font-semibold text-sm inline-flex items-center justify-center gap-2 transicao-padrao cursor-pointer"
              >
                {activeSlide.cta_text}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/orcamento')}
                className="h-12 px-6 rounded-[8px] bg-white/10 hover:bg-white/15 text-[var(--cor-branco)] font-semibold text-sm inline-flex items-center justify-center gap-2 transicao-padrao cursor-pointer"
              >
                Montar Orçamento
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 flex items-center justify-center relative">
            <div className="w-full aspect-video rounded-[12px] overflow-hidden border border-white/15 bg-[#23272A] shadow-2xl flex items-center justify-center">
              {activeSlide.image_url ? (
                <img
                  src={activeSlide.image_url}
                  alt="Placa oficial Depósito Construir - Sua Obra, Nossa Solução"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-5 text-center sm:text-left">
                  <div className="space-y-2">
                    <div className="font-display text-2xl sm:text-3xl text-[var(--cor-amarelo)] uppercase">
                      Ofertas Imperdíveis
                    </div>
                    <p className="text-sm text-[#D0D5D9] max-w-md">
                      Pisos, argamassas, tintas e ferramentas com pronta entrega e parcelamento facilitado.
                    </p>
                  </div>
                  <MascotWorker size={116} className="shrink-0" />
                </div>
              )}
            </div>
            {slides.length > 1 && (
              <div className="absolute bottom-3 right-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                  aria-label="Banner anterior"
                  className="w-9 h-9 rounded-[6px] bg-[var(--cor-grafite)]/90 text-white flex items-center justify-center hover:bg-[var(--cor-primaria)] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
                  aria-label="Próximo banner"
                  className="w-9 h-9 rounded-[6px] bg-[var(--cor-grafite)]/90 text-white flex items-center justify-center hover:bg-[var(--cor-primaria)] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Faixa de Benefícios */}
      <section className="bg-[var(--cor-branco)] border-b border-[var(--cor-borda)]">
        <div className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[8px] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">Entrega Rápida na Obra</div>
              <div className="text-xs text-[var(--cor-texto-suave)]">Frota própria para materiais pesados</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[8px] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">Retire na Loja em 2h</div>
              <div className="text-xs text-[var(--cor-texto-suave)]">Sem custo de frete no balcão</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[8px] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">Parcele em até 10x</div>
              <div className="text-xs text-[var(--cor-texto-suave)]">Ou 5% de desconto no PIX</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[8px] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)] flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">Atendimento Especializado</div>
              <div className="text-xs text-[var(--cor-texto-suave)]">Cálculo de materiais sem desperdício</div>
            </div>
          </div>
        </div>
      </section>

      {/* Grade de Categorias */}
      <section className="max-w-7xl mx-auto px-4 pt-10 pb-4">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--cor-texto)]">
            <span className="font-display uppercase tracking-wide">DEPARTAMENTOS</span> para sua obra
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('/catalogo')}
            className="text-sm font-semibold text-[var(--cor-primaria)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Ver tudo <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate(`/catalogo?categoria=${cat.slug}`)}
              className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] hover:border-[var(--cor-primaria)] rounded-[8px] p-4 flex flex-col items-center text-center gap-2.5 transicao-padrao hover:-translate-y-0.5 cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-[8px] bg-[var(--cor-fundo)] group-hover:bg-[var(--cor-primaria-suave)] text-[var(--cor-grafite)] group-hover:text-[var(--cor-primaria)] flex items-center justify-center transicao-padrao">
                <CategoryIcon iconName={cat.icon} className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[var(--cor-texto)] leading-tight">{cat.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Ofertas da Semana */}
      <section className="max-w-7xl mx-auto px-4 pt-10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--cor-texto)]">
              <span className="font-display uppercase tracking-wide text-[var(--cor-primaria)]">OFERTAS</span> da semana
            </h2>
            <span className="bg-[var(--cor-amarelo)] text-[var(--cor-texto)] text-xs font-bold px-2.5 py-0.5 rounded-[4px]">
              PREÇO BAIXO
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/catalogo?promo=1')}
            className="text-sm font-semibold text-[var(--cor-primaria)] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Todas as ofertas <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <SkeletonGrid count={4} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
        ) : error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {offers.map((prod) => (
              <ProductCard key={prod.id} product={prod} onNavigate={onNavigate} />
            ))}
          </div>
        )}
      </section>

      {/* Mais Vendidos & Lançamentos */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-1 p-1 bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px]">
            <button
              type="button"
              onClick={() => setShowcaseTab('bestsellers')}
              className={`h-10 px-4 rounded-[6px] text-sm font-semibold transicao-padrao cursor-pointer ${
                showcaseTab === 'bestsellers'
                  ? 'bg-[var(--cor-grafite)] text-[var(--cor-branco)]'
                  : 'text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto)]'
              }`}
            >
              Mais Vendidos
            </button>
            <button
              type="button"
              onClick={() => setShowcaseTab('new')}
              className={`h-10 px-4 rounded-[6px] text-sm font-semibold transicao-padrao cursor-pointer ${
                showcaseTab === 'new'
                  ? 'bg-[var(--cor-grafite)] text-[var(--cor-branco)]'
                  : 'text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto)]'
              }`}
            >
              Lançamentos
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(showcaseTab === 'bestsellers' ? '/catalogo?sort=bestsellers' : '/catalogo?new=1')}
            className="text-sm font-semibold text-[var(--cor-primaria)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Ver catálogo completo <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <SkeletonGrid count={4} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(showcaseTab === 'bestsellers' ? bestSellers : newArrivals).map((prod) => (
              <ProductCard key={prod.id} product={prod} onNavigate={onNavigate} />
            ))}
          </div>
        )}
      </section>

      {/* Bloco Monte seu Orçamento de Obra */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="bg-[var(--cor-grafite)] text-[var(--cor-branco)] rounded-[12px] p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6 border border-white/10">
          <div className="flex flex-col sm:flex-row items-center text-center sm:text-left gap-5">
            <MascotWorker size={104} className="shrink-0" />
            <div>
              <h2 className="text-2xl sm:text-3xl mb-2">
                <span className="font-display uppercase text-[var(--cor-amarelo)]">MONTE SEU ORÇAMENTO</span>{' '}
                <span className="font-semibold">de obra sem complicação</span>
              </h2>
              <p className="text-sm text-[#D0D5D9] max-w-xl">
                Envie sua lista de materiais ou a foto da relação do pedreiro. Nossa equipe calcula tudo e responde direto no seu WhatsApp com condição especial para obra fechada.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/orcamento')}
            className="h-12 px-6 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transicao-padrao"
          >
            <ClipboardList className="w-4 h-4" />
            Solicitar Orçamento
          </button>
        </div>
      </section>

      {/* Marcas Parceiras & Depoimentos */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="mb-10">
          <h3 className="text-sm font-semibold text-[var(--cor-texto-suave)] uppercase tracking-wider mb-4">
            Marcas Parceiras Oficiais
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {brands.slice(0, 12).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onNavigate(`/catalogo?marca=${b.slug}`)}
                className="h-12 sm:h-14 bg-[var(--cor-branco)] border border-[var(--cor-borda)] hover:border-[var(--cor-primaria)] rounded-[8px] px-3 flex items-center justify-center text-xs sm:text-sm font-bold text-[var(--cor-grafite)] transicao-padrao cursor-pointer truncate"
              >
                {b.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              name: 'Ricardo Almeida',
              role: 'Mestre de Obras · Construtora Horizonte',
              text: 'Antes perdíamos meio dia buscando cimento e conexões em lugares diferentes. No Depósito Construir fechamos o pedido pelo WhatsApp e recebemos no canteiro no mesmo dia.',
            },
            {
              name: 'Camila Mendes',
              role: 'Arquiteta · Studio Arquitetura & Obra',
              text: 'A calculadora de m² na página do porcelanato evita sobra ou falta na obra dos meus clientes. O cálculo já considera 10% de perda certinho.',
            },
            {
              name: 'Marcos Souza',
              role: 'Cliente · Reforma Residencial',
              text: 'Comprei tintas e ferramentas pelo site com 5% no PIX e retirei no balcão em menos de duas horas. Atendimento nota 10.',
            },
          ].map((t, idx) => (
            <div key={idx} className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
              <div className="flex items-center gap-1 text-[var(--cor-amarelo)] mb-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-[var(--cor-amarelo)]" />
                ))}
              </div>
              <p className="text-sm text-[var(--cor-texto)] leading-relaxed mb-4">"{t.text}"</p>
              <div className="text-xs font-semibold text-[var(--cor-texto)]">{t.name}</div>
              <div className="text-xs text-[var(--cor-texto-suave)]">{t.role}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Newsletter */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="bg-[var(--cor-primaria-suave)] border border-[var(--cor-primaria)]/20 rounded-[8px] p-5 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
          <div>
            <h3 className="text-lg font-bold text-[var(--cor-texto)]">Receba ofertas exclusivas e cupons semanais</h3>
            <p className="text-sm text-[var(--cor-texto-suave)]">
              Use o cupom <strong className="text-[var(--cor-primaria)]">BEMVINDO10</strong> e ganhe 10% de desconto na primeira compra acima de R$ 100,00.
            </p>
          </div>
          <form onSubmit={handleNewsletter} className="w-full lg:w-auto flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Seu melhor e-mail"
              className="h-11 px-4 rounded-[8px] bg-[var(--cor-branco)] border border-[var(--cor-borda)] text-sm w-full sm:w-64"
            />
            <button
              type="submit"
              className="h-11 px-6 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] font-semibold text-sm whitespace-nowrap cursor-pointer"
            >
              Cadastrar
            </button>
          </form>
        </div>
        {newsletterMsg && (
          <div className="mt-3 text-sm text-[var(--cor-sucesso)] font-medium flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> {newsletterMsg}
          </div>
        )}
        {newsletterErr && <div className="mt-3 text-sm text-[var(--cor-erro)] font-medium">{newsletterErr}</div>}
      </section>
    </div>
  );
}
