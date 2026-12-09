import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  DollarSign,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  Package,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type { UserRole } from '../../types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { ConstruirLogo, ConstruirMarkIcon } from '../../components/BrandMark.tsx';
import { apiFetch } from '../../utils/api.ts';
import { formatBRL } from '../../utils/format.ts';

export type AdminModuleKey =
  | 'dashboard'
  | 'produtos'
  | 'categorias'
  | 'estoque'
  | 'pedidos'
  | 'clientes'
  | 'compras'
  | 'entregas'
  | 'financeiro'
  | 'marketing'
  | 'relatorios'
  | 'configuracoes'
  | 'auditoria';

interface NavItem {
  key: AdminModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Resumo', icon: LayoutDashboard, roles: ['proprietario', 'admin', 'gerente', 'financeiro', 'vendedor', 'caixa', 'estoquista', 'entregador'] },
  { key: 'produtos', label: 'Produtos', icon: Package, roles: ['proprietario', 'admin', 'gerente', 'estoquista', 'vendedor'] },
  { key: 'categorias', label: 'Categorias e Marcas', icon: FolderTree, roles: ['proprietario', 'admin', 'gerente', 'estoquista'] },
  { key: 'estoque', label: 'Estoque', icon: Boxes, roles: ['proprietario', 'admin', 'gerente', 'estoquista', 'vendedor'] },
  { key: 'pedidos', label: 'Pedidos da loja', icon: ShoppingBag, roles: ['proprietario', 'admin', 'gerente', 'estoquista', 'vendedor', 'caixa', 'entregador'] },
  { key: 'clientes', label: 'Clientes e Fiado', icon: Users, roles: ['proprietario', 'admin', 'gerente', 'financeiro', 'vendedor', 'caixa'] },
  { key: 'compras', label: 'Fornecedores e Compras', icon: ClipboardList, roles: ['proprietario', 'admin', 'gerente', 'estoquista', 'financeiro'] },
  { key: 'entregas', label: 'Entregas e Frete', icon: Truck, roles: ['proprietario', 'admin', 'gerente', 'estoquista', 'vendedor', 'entregador'] },
  { key: 'financeiro', label: 'Financeiro', icon: DollarSign, roles: ['proprietario', 'admin', 'gerente', 'financeiro', 'caixa'] },
  { key: 'marketing', label: 'Orçamentos e divulgação', icon: Tag, roles: ['proprietario', 'admin', 'gerente', 'vendedor'] },
  { key: 'relatorios', label: 'Relatórios', icon: BarChart3, roles: ['proprietario', 'admin', 'gerente', 'financeiro'] },
  { key: 'configuracoes', label: 'Configurações', icon: Settings, roles: ['proprietario', 'admin', 'gerente'] },
  { key: 'auditoria', label: 'Auditoria', icon: Shield, roles: ['proprietario', 'admin', 'gerente'] },
];

export function AdminLayout({
  activeModule,
  onSelectModule,
  onNavigate,
  globalSearch,
  onGlobalSearch,
  children,
}: {
  activeModule: AdminModuleKey;
  onSelectModule: (key: AdminModuleKey) => void;
  onNavigate: (path: string) => void;
  globalSearch: string;
  onGlobalSearch: (val: string) => void;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<{
    lowStock: Array<{ id: number; name: string; stock_qty: number; reserved_qty: number }>;
    pendingOrders: Array<{ id: number; order_number: string; customer_name: string; total_cents: number }>;
    bills: Array<{ id: number; description: string; amount_cents: number; due_date: string }>;
    unreadContacts?: number;
  }>({ lowStock: [], pendingOrders: [], bills: [], unreadContacts: 0 });

  useEffect(() => {
    apiFetch<typeof notifications>('/api/admin/notifications')
      .then(setNotifications)
      .catch(() => {});
  }, [activeModule]);

  const role = (user?.role || 'vendedor') as UserRole;
  const allowedItems = ADMIN_NAV_ITEMS.filter((it) => it.roles.includes(role));
  const canOpenPdv = ['proprietario', 'admin', 'gerente', 'vendedor', 'caixa'].includes(role);
  const totalNotif =
    notifications.lowStock.length +
    notifications.pendingOrders.length +
    notifications.bills.length +
    (notifications.unreadContacts || 0);

  const SidebarContent = (
    <div className="admin-sidebar flex flex-col h-full bg-[var(--cor-grafite)] text-[var(--cor-branco)]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        {!collapsed ? <ConstruirLogo compact /> : <ConstruirMarkIcon size={34} className="mx-auto" />}
      </div>

      <div className="p-3">
        {canOpenPdv && <a href="/local/" className="w-full mb-2 px-3 py-2 rounded-lg bg-white/10 text-sm text-left">Loja e PDV neste navegador</a>}
        {canOpenPdv && (
          <button
            type="button"
            onClick={() => onNavigate('/admin/pdv')}
            className="w-full h-11 px-3 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transicao-padrao"
          >
            <MonitorSmartphone className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Abrir PDV</span>}
          </button>
        )}
      </div>

      <nav className="flex-1 px-2.5 py-2 space-y-1 overflow-y-auto">
        {allowedItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectModule(item.key);
                setMobileOpen(false);
              }}
              title={item.label}
              className={`w-full h-10 px-3 rounded-[8px] flex items-center gap-3 text-xs font-medium transicao-padrao cursor-pointer ${
                active
                  ? 'bg-[var(--cor-primaria)] text-[var(--cor-branco)] font-semibold'
                  : 'text-[#E1E4E6] hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="w-full h-10 px-3 rounded-[8px] flex items-center gap-2.5 text-xs text-[#D0D5D9] hover:bg-white/10 cursor-pointer"
        >
          <Store className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Ver Loja Online</span>}
        </button>
        <button
          type="button"
          onClick={async () => {
            await logout();
            onNavigate('/admin/login');
          }}
          className="w-full h-10 px-3 rounded-[8px] flex items-center gap-2.5 text-xs text-[#FCA5A5] hover:bg-white/10 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sair ({user?.role})</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className={`admin-shell ${activeModule==='dashboard'?'admin-dark':''} min-h-screen flex bg-[var(--cor-fundo)] text-[var(--cor-texto)]`}>
      {/* Sidebar Desktop */}
      <aside className={`hidden lg:block shrink-0 transicao-padrao ${collapsed ? 'w-[72px]' : 'w-64'}`}>
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Sidebar Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 h-full">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar menu"
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded bg-white/10 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Área Principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="h-16 bg-[var(--cor-branco)] text-[var(--cor-texto)] border-b border-[var(--cor-borda)] px-4 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden w-10 h-10 rounded-[8px] hover:bg-[var(--cor-fundo)] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label="Recolher menu lateral"
              className="hidden lg:flex w-10 h-10 rounded-[8px] hover:bg-[var(--cor-fundo)] items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative hidden sm:block w-72 md:w-96">
              <Search className="w-4 h-4 text-[var(--cor-texto-suave)] absolute left-3 top-3" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearch(e.target.value)}
                placeholder="Buscar produto, cliente, pedido ou SKU..."
                className="w-full h-10 pl-9 pr-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-fundo)] text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            {canOpenPdv && (
              <button
                type="button"
                onClick={() => onNavigate('/admin/pdv')}
                className="lg:hidden h-10 px-3 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MonitorSmartphone className="w-4 h-4" /> PDV
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-label="Notificações do sistema"
                className="relative w-10 h-10 rounded-[8px] border border-[var(--cor-borda)] hover:bg-[var(--cor-fundo)] flex items-center justify-center cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {totalNotif > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--cor-primaria)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {totalNotif}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-12 w-80 max-w-[calc(100vw-2rem)] bg-[var(--cor-branco)] text-[var(--cor-texto)] border border-[var(--cor-borda)] rounded-[8px] shadow-xl p-4 z-50 space-y-3 text-xs">
                  <div className="font-bold text-sm border-b border-[var(--cor-borda)] pb-2 flex justify-between items-center">
                    <span>Alertas Operacionais</span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-[var(--cor-texto-suave)] cursor-pointer">
                      Fechar
                    </button>
                  </div>
                  {notifications.lowStock.length > 0 && (
                    <div>
                      <div className="font-semibold text-[var(--cor-erro)] mb-1">Estoque Baixo ({notifications.lowStock.length})</div>
                      {notifications.lowStock.slice(0, 3).map((p) => (
                        <div key={p.id} className="truncate text-[var(--cor-texto-suave)]">
                          • {p.name} ({p.stock_qty - p.reserved_qty} un.)
                        </div>
                      ))}
                    </div>
                  )}
                  {notifications.pendingOrders.length > 0 && (
                    <div>
                      <div className="font-semibold text-[var(--cor-primaria)] mb-1">Pedidos Pendentes ({notifications.pendingOrders.length})</div>
                      {notifications.pendingOrders.slice(0, 3).map((o) => (
                        <div key={o.id} className="truncate text-[var(--cor-texto-suave)]">
                          • {o.order_number} · {o.customer_name} ({formatBRL(o.total_cents)})
                        </div>
                      ))}
                    </div>
                  )}
                  {notifications.bills.length > 0 && (
                    <div>
                      <div className="font-semibold text-[#B45309] mb-1">Contas a Vencer ({notifications.bills.length})</div>
                      {notifications.bills.slice(0, 3).map((b) => (
                        <div key={b.id} className="truncate text-[var(--cor-texto-suave)]">
                          • {b.description} ({formatBRL(b.amount_cents)})
                        </div>
                      ))}
                    </div>
                  )}
                  {(notifications.unreadContacts || 0) > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectModule('marketing');
                        }}
                        className="font-semibold text-[var(--cor-primaria)] hover:underline cursor-pointer"
                      >
                        • {notifications.unreadContacts} mensagem(ns) de contato não lida(s)
                      </button>
                    </div>
                  )}
                  {totalNotif === 0 && <p className="text-[var(--cor-texto-suave)]">Nenhum alerta pendente.</p>}
                </div>
              )}
            </div>

            <div className="hidden sm:block text-right leading-tight">
              <div className="text-xs font-semibold">{user?.name}</div>
              <div className="text-[11px] text-[var(--cor-texto-suave)] capitalize">{user?.role}</div>
            </div>
          </div>
        </header>

        {/* Busca Global Mobile (< sm) */}
        <div className="sm:hidden px-4 py-2 bg-[var(--cor-branco)] border-b border-[var(--cor-borda)] no-print">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--cor-texto-suave)] absolute left-3 top-3" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => onGlobalSearch(e.target.value)}
              placeholder="Buscar produto, cliente, pedido ou SKU..."
              className="w-full h-10 pl-9 pr-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-fundo)] text-sm"
            />
          </div>
        </div>

        <main className="flex-1 p-3 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
