import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { Banner, Brand, Category } from './types.ts';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { CartProvider } from './context/CartContext.tsx';
import { apiFetch } from './utils/api.ts';
import { ConstruirLogo } from './components/BrandMark.tsx';

import { StoreLayout } from './pages/storefront/StoreLayout.tsx';
import { HomePage } from './pages/storefront/HomePage.tsx';
const CatalogPage = lazy(() => import('./pages/storefront/CatalogPage.tsx').then(m => ({default: m.CatalogPage})));
const ProductDetailPage = lazy(() => import('./pages/storefront/ProductDetailPage.tsx').then(m => ({default: m.ProductDetailPage})));
const CheckoutPage = lazy(() => import('./pages/storefront/CheckoutPage.tsx').then(m => ({default: m.CheckoutPage})));
const AccountPage = lazy(() => import('./pages/storefront/AccountPage.tsx').then(m => ({default: m.AccountPage})));
import {
  AboutPage,
  ContactPage,
  FaqPage,
  NotFoundPage,
  PolicyPage,
  QuotePage,
} from './pages/storefront/InstitutionalPages.tsx';

import { AdminLoginPage } from './pages/admin/AdminLoginPage.tsx';
import { ADMIN_NAV_ITEMS, AdminLayout, type AdminModuleKey } from './pages/admin/AdminLayout.tsx';
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.tsx').then(m => ({default: m.AdminDashboard})));
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts.tsx').then(m => ({default: m.AdminProducts})));
import { AdminCategoriesView, AdminInventoryView } from './pages/admin/AdminCategoriesInventory.tsx';
import { AdminCustomersView, AdminOrdersView } from './pages/admin/AdminOrdersCustomers.tsx';
import { AdminDeliveriesView, AdminFinancialView, AdminPurchasesView } from './pages/admin/AdminOperations.tsx';
import {
  AdminAuditView,
  AdminMarketingView,
  AdminReportsView,
  AdminSettingsView,
} from './pages/admin/AdminSystem.tsx';
const PdvPage = lazy(() => import('./pages/pdv/PdvPage.tsx').then(m => ({default: m.PdvPage})));

const CalculatorsPage = lazy(() => import('./pages/storefront/CalculatorsPage.tsx').then(m => ({default:m.CalculatorsPage})));

const PdvLogin = lazy(() => import('./pages/pdv/PdvLogin.tsx').then(m => ({default:m.PdvLogin})));
const LocalCommercePage = lazy(() => import('./pages/local/LocalCommercePage.tsx').then(m => ({default:m.LocalCommercePage})));

interface BootstrapData {
  categories: Category[];
  brands: Brand[];
  banners: Banner[];
  settings: Record<string, any>;
}

const TROCAS_CONTENT = [
  '1. Prazo de Arrependimento (CDC Art. 49): Para compras realizadas na loja virtual, o cliente tem até 7 (sete) dias corridos a partir do recebimento para solicitar a troca ou devolução sem custo adicional.',
  '2. Produtos com Defeito ou Avaria: Materiais com defeito de fabricação ou avaria constatada no momento da entrega possuem garantia legal de 90 dias. Produtos cerâmicos e revestimentos devem ser conferidos no recebimento.',
  '3. Condições para Devolução: Sacos de cimento, argamassas, rejuntes e tintas devem estar fechados, sem sinais de violação, umidade ou uso parcial. Latas de tintas manipuladas/pigmentadas sob encomenda só são trocadas em caso de defeito de fabricação.',
  '4. Reembolso: Após conferência no depósito, o estorno é efetuado via PIX em até 48h úteis, ou estornado na fatura do cartão conforme regra da administradora.',
];

const PRIVACIDADE_CONTENT = [
  '1. Controlador dos Dados: O Depósito Construir trata os dados pessoais dos clientes em estrita conformidade com a Lei Geral de Proteção de Dados (LGPD - Lei nº 13.709/2018).',
  '2. Dados Coletados e Finalidade: Coletamos nome, CPF/CNPJ, telefone/WhatsApp, e-mail e endereço exclusivamente para faturamento, emissão de notas fiscais, cálculo e execução de entregas e histórico de pedidos.',
  '3. Segurança: Senhas são armazenadas com criptografia irreversível (bcrypt), sessões expiram automaticamente por inatividade e nunca compartilhamos ou vendemos seus dados para terceiros não envolvidos na logística ou pagamento.',
  '4. Direitos do Titular (LGPD): Na área "Minha Conta > Dados Pessoais e LGPD", você pode exportar todos os seus dados em formato JSON ou solicitar a anonimização e exclusão definitiva da sua conta a qualquer momento.',
];

const TERMOS_CONTENT = [
  '1. Aceitação e Uso da Plataforma: Ao navegar ou comprar no Depósito Construir, você concorda com estes Termos de Uso e com os valores, prazos de entrega e disponibilidade exibidos em tempo real.',
  '2. Estoque e Preços: O estoque exibido é integrado em tempo real com nosso depósito físico e PDV. Ao finalizar um pedido online, os itens ficam reservados durante o prazo de pagamento (PIX/Boleto).',
  '3. Entregas de Materiais Pesados: O descarregamento é realizado até o ponto acessível ao caminhão/veículo no térreo ou guia da calçada. Certifique-se de que haja responsável maior de 18 anos no local para conferência.',
  '4. Cancelamentos: Pedidos ainda não despachados podem ser cancelados diretamente pelo cliente na Área do Cliente ou pelo atendimento via WhatsApp, com retorno imediato dos itens ao estoque.',
];

function FullscreenLoader() {
  return (
    <div className="min-h-screen bg-[var(--cor-grafite)] text-[var(--cor-branco)] flex flex-col items-center justify-center gap-4 p-6 text-center">
      <ConstruirLogo centered />
      <div className="w-8 h-8 rounded-full border-2 border-[var(--cor-primaria)] border-t-transparent animate-spin" />
      <p className="text-xs text-[#D0D5D9]">Carregando sistema...</p>
    </div>
  );
}

function RouterApp() {
  const { user, loading: authLoading } = useAuth();
  const [locationUrl, setLocationUrl] = useState(() => window.location.pathname + window.location.search);
  const [bootstrap, setBootstrap] = useState<BootstrapData>({
    categories: [],
    brands: [],
    banners: [],
    settings: {},
  });
  const [activeAdminModule, setActiveAdminModule] = useState<AdminModuleKey>('dashboard');
  const [adminGlobalSearch, setAdminGlobalSearch] = useState('');

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await apiFetch<BootstrapData>('/api/public/bootstrap');
      setBootstrap(res);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    const onPopState = () => {
      setLocationUrl(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    const target = path.startsWith('/') ? path : `/${path}`;
    if (window.location.pathname + window.location.search !== target) {
      window.history.pushState({}, '', target);
    }
    setLocationUrl(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const [pathname, rawSearch] = locationUrl.split('?');
  const cleanPath = pathname !== '/' && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  const queryString = rawSearch || '';

  useEffect(() => {
    const companyName = bootstrap.settings?.company?.name || 'Depósito Construir';
    const routeMeta: Record<string, { title: string; desc: string }> = {
      '/': {
        title: `${companyName} — Materiais de Construção | Da fundação ao acabamento`,
        desc: 'Materiais de construção, orçamento personalizado e calculadoras para planejar sua obra.',
      },
      '/catalogo': {
        title: `Catálogo Completo | ${companyName}`,
        desc: 'Pesquise materiais de construção por categoria, marca e unidade de medida.',
      },
      '/orcamento': {
        title: `Orçamento de Obra | ${companyName}`,
        desc: 'Envie sua lista de materiais ou planta da obra para receber cotação rápida.',
      },
      '/calculadoras': {title:`Calculadoras de materiais | ${companyName}`,desc:'Calcule áreas, volumes, consumo e quantidades de materiais para sua obra.'},
      '/checkout': {
        title: `Finalizar Compra | ${companyName}`,
        desc: 'Consulte as formas de pagamento e entrega disponíveis para seu pedido.',
      },
      '/conta': {
        title: `Minha Conta e Pedidos | ${companyName}`,
        desc: 'Acompanhe pedidos, endereços de obra e preferências de privacidade.',
      },
      '/contato': {
        title: `Contato Comercial | ${companyName}`,
        desc: 'Fale com nossa equipe técnica, consulte endereço e horários de atendimento.',
      },
      '/sobre': {
        title: `Sobre Nós | ${companyName}`,
        desc: 'Conheça a história e estrutura do Depósito Construir.',
      },
      '/pdv': {
        title: `Caixa | ${companyName}`,
        desc: 'Frente de caixa da loja.',
      },
      '/admin/pdv': {
        title: `PDV Frente de Caixa | ${companyName}`,
        desc: 'Ponto de venda integrado ao estoque e financeiro.',
      },
    };

    const meta =
      routeMeta[cleanPath] ||
      (cleanPath.startsWith('/admin')
        ? { title: `Painel ERP | ${companyName}`, desc: 'Gestão comercial, estoque, entregas e financeiro.' }
        : { title: `${companyName} — SUA OBRA, nossa solução`, desc: routeMeta['/'].desc });

    document.title = meta.title;
    let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) { canonical = document.createElement('link'); canonical.rel='canonical'; document.head.appendChild(canonical); }
    canonical.href=window.location.origin+cleanPath;
    const ensureMeta = (selector: string, attr: string, name: string, value: string) => {
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      el.content = value;
    };
    ensureMeta('meta[name="description"]', 'name', 'description', meta.desc);
    ensureMeta('meta[property="og:title"]', 'property', 'og:title', meta.title);
    ensureMeta('meta[property="og:description"]', 'property', 'og:description', meta.desc);

    let ldScript = document.getElementById('ld-hardware-store') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'ld-hardware-store';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    const comp = bootstrap.settings?.company || {};
    ldScript.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'HardwareStore',
      name: companyName,
      description: meta.desc,
      ...(comp.phone ? {telephone: comp.phone} : {}),
      ...(comp.email ? {email: comp.email} : {}),
      ...(comp.address ? {address:{'@type':'PostalAddress',streetAddress:comp.address,addressCountry:'BR'}} : {}),
      url: window.location.origin,
    });
  }, [cleanPath, bootstrap.settings]);

  if (cleanPath === '/local') return <LocalCommercePage onNavigate={navigate} />;

  // Rotas do PDV
  const standalonePdv = cleanPath === '/pdv';
  if (standalonePdv || cleanPath === '/admin/pdv') {
    if (authLoading) return <FullscreenLoader />;
    if (!user || user.role === 'cliente') {
      return standalonePdv ? <PdvLogin /> : <AdminLoginPage onNavigate={navigate} />;
    }
    if (user.role === 'estoquista' || user.role === 'entregador') {
      return (
        <div className="min-h-screen bg-[var(--cor-grafite)] text-[var(--cor-branco)] flex flex-col items-center justify-center p-6 text-center">
          <ConstruirLogo centered />
          <h1 className="text-xl font-bold mt-6 mb-2">Acesso restrito ao Frente de Caixa (PDV)</h1>
          <p className="text-sm text-[#D0D5D9] max-w-md mb-6">
            Seu perfil atual ({user.role}) possui acesso operacional no painel administrativo, mas não opera o frente de caixa (PDV).
          </p>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="h-11 px-6 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white text-sm font-semibold cursor-pointer"
          >
            Ir para o Painel Administrativo
          </button>
        </div>
      );
    }
    return <PdvPage onNavigate={navigate} standalone={standalonePdv} />;
  }

  // Login do Painel
  if (cleanPath === '/admin/login') {
    if (authLoading) return <FullscreenLoader />;
    if (user && user.role !== 'cliente') {
      return (
        <AdminView
          userRole={user.role}
          activeModule={activeAdminModule}
          setActiveModule={setActiveAdminModule}
          globalSearch={adminGlobalSearch}
          setGlobalSearch={setAdminGlobalSearch}
          bootstrap={bootstrap}
          refreshBootstrap={refreshBootstrap}
          onNavigate={navigate}
        />
      );
    }
    return <AdminLoginPage onNavigate={navigate} />;
  }

  // Painel Administrativo
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    if (authLoading) return <FullscreenLoader />;
    if (!user || user.role === 'cliente') {
      return <AdminLoginPage onNavigate={navigate} />;
    }
    return (
      <AdminView
        userRole={user.role}
        activeModule={activeAdminModule}
        setActiveModule={setActiveAdminModule}
        globalSearch={adminGlobalSearch}
        setGlobalSearch={setAdminGlobalSearch}
        bootstrap={bootstrap}
        refreshBootstrap={refreshBootstrap}
        onNavigate={navigate}
      />
    );
  }

  // Rotas da Loja Online
  let storeContent: React.ReactNode;
  if (cleanPath === '/' || cleanPath === '') {
    storeContent = (
      <HomePage
        categories={bootstrap.categories}
        brands={bootstrap.brands}
        banners={bootstrap.banners}
        onNavigate={navigate}
      />
    );
  } else if (cleanPath === '/catalogo') {
    storeContent = (
      <CatalogPage
        categories={bootstrap.categories}
        brands={bootstrap.brands}
        queryString={queryString}
        onNavigate={navigate}
      />
    );
  } else if (cleanPath.startsWith('/produto/')) {
    const productId = cleanPath.replace('/produto/', '').split('/')[0];
    storeContent = (
      <ProductDetailPage productId={productId} settings={bootstrap.settings} onNavigate={navigate} />
    );
  } else if (cleanPath === '/checkout') {
    storeContent = <CheckoutPage settings={bootstrap.settings} onNavigate={navigate} />;
  } else if (cleanPath === '/conta') {
    storeContent = <AccountPage queryString={queryString} onNavigate={navigate} />;
  } else if (cleanPath === '/orcamento') {
    storeContent = <QuotePage settings={bootstrap.settings} />;
  } else if (cleanPath === '/calculadoras') {
    storeContent = <CalculatorsPage onNavigate={navigate} />;
  } else if (cleanPath === '/sobre') {
    storeContent = <AboutPage />;
  } else if (cleanPath === '/contato') {
    storeContent = <ContactPage settings={bootstrap.settings} />;
  } else if (cleanPath === '/faq') {
    storeContent = <FaqPage />;
  } else if (cleanPath === '/trocas') {
    storeContent = <PolicyPage title="Política de Trocas e Devoluções" content={TROCAS_CONTENT} />;
  } else if (cleanPath === '/privacidade') {
    storeContent = <PolicyPage title="Política de Privacidade e LGPD" content={PRIVACIDADE_CONTENT} />;
  } else if (cleanPath === '/termos') {
    storeContent = <PolicyPage title="Termos de Uso" content={TERMOS_CONTENT} />;
  } else {
    storeContent = <NotFoundPage onNavigate={navigate} />;
  }

  return (
    <StoreLayout compactHome={cleanPath === '/'} categories={bootstrap.categories} settings={bootstrap.settings} onNavigate={navigate}>
      {storeContent}
    </StoreLayout>
  );
}

function AdminView({
  userRole,
  activeModule,
  setActiveModule,
  globalSearch,
  setGlobalSearch,
  bootstrap,
  refreshBootstrap,
  onNavigate,
}: {
  userRole: string;
  activeModule: AdminModuleKey;
  setActiveModule: (key: AdminModuleKey) => void;
  globalSearch: string;
  setGlobalSearch: (val: string) => void;
  bootstrap: BootstrapData;
  refreshBootstrap: () => Promise<void>;
  onNavigate: (path: string) => void;
}) {
  const allowedKeys = ADMIN_NAV_ITEMS.filter((i) => i.roles.includes(userRole as any)).map((i) => i.key);
  const currentModule: AdminModuleKey = allowedKeys.includes(activeModule)
    ? activeModule
    : allowedKeys[0] || 'dashboard';

  const renderModule = () => {
    switch (currentModule) {
      case 'dashboard':
        return <AdminDashboard onSelectModule={setActiveModule} onNavigate={onNavigate} />;
      case 'produtos':
        return (
          <AdminProducts
            categories={bootstrap.categories}
            brands={bootstrap.brands}
            globalSearch={globalSearch}
          />
        );
      case 'categorias':
        return <AdminCategoriesView onRefreshBootstrap={refreshBootstrap} />;
      case 'estoque':
        return <AdminInventoryView />;
      case 'pedidos':
        return <AdminOrdersView />;
      case 'clientes':
        return <AdminCustomersView globalSearch={globalSearch} />;
      case 'compras':
        return <AdminPurchasesView />;
      case 'entregas':
        return <AdminDeliveriesView />;
      case 'financeiro':
        return <AdminFinancialView />;
      case 'marketing':
        return <AdminMarketingView />;
      case 'relatorios':
        return <AdminReportsView />;
      case 'configuracoes':
        return <AdminSettingsView onRefreshBootstrap={refreshBootstrap} />;
      case 'auditoria':
        return <AdminAuditView />;
      default:
        return <AdminDashboard onSelectModule={setActiveModule} onNavigate={onNavigate} />;
    }
  };

  return (
    <AdminLayout
      activeModule={currentModule}
      onSelectModule={setActiveModule}
      onNavigate={onNavigate}
      globalSearch={globalSearch}
      onGlobalSearch={setGlobalSearch}
    >
      {renderModule()}
    </AdminLayout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Suspense fallback={<FullscreenLoader />}><RouterApp /></Suspense>
      </CartProvider>
    </AuthProvider>
  );
}
