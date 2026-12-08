import React, { useEffect, useState } from 'react';
import { Download, Heart, LogOut, MapPin, Package, Plus, RefreshCw, ShieldAlert, Trash2, User as UserIcon } from 'lucide-react';
import type { Address, Order, Product } from '../../types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCart } from '../../context/CartContext.tsx';
import { apiFetch } from '../../utils/api.ts';
import { formatBRL, formatDateTimeBR, ORDER_STATUS_LABELS } from '../../utils/format.ts';
import { formatCepInput, formatCpfCnpjInput, formatPhoneInput } from '../../utils/validators.ts';
import { ProductCard } from '../../components/ProductCard.tsx';
import { EmptyState, SkeletonTable } from '../../components/UI.tsx';

export function AccountPage({
  queryString,
  onNavigate,
}: {
  queryString: string;
  onNavigate: (path: string) => void;
}) {
  const { user, customer, login, register, logout, refreshUser } = useAuth();
  const { favorites, addItem } = useCart();

  const searchParams = new URLSearchParams(queryString);
  const initialTab = searchParams.get('tab') || 'pedidos';
  const urlResetToken = searchParams.get('resetToken') || '';
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(urlResetToken ? 'reset' : 'login');
  const [tab, setTab] = useState(initialTab);

  // Forms Auth
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState(urlResetToken);
  const [newPassword, setNewPassword] = useState('');
  const [name, setName] = useState('');
  const [doc, setDoc] = useState('');
  const [phone, setPhone] = useState('');
  const [personType, setPersonType] = useState<'PF' | 'PJ'>('PF');
  const [authErr, setAuthErr] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Pedidos & Favoritos
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [favProducts, setFavProducts] = useState<Product[]>([]);

  // Dados Pessoais & Endereços
  const [editName, setEditName] = useState(user?.name || '');
  const [editPhone, setEditPhone] = useState(customer?.phone || '');
  const [editDoc, setEditDoc] = useState(customer?.document || '');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [newAddr, setNewAddr] = useState<Address>({
    label: '',
    cep: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: 'SP',
  });
  const [profileMsg, setProfileMsg] = useState('');

  useEffect(() => {
    if (user) {
      setEditName(user.name);
      setEditPhone(customer?.phone || '');
      setEditDoc(customer?.document || '');
      try {
        const parsed = JSON.parse(customer?.addresses_json || '[]');
        setAddresses(Array.isArray(parsed) ? parsed : []);
      } catch {
        setAddresses([]);
      }
      loadOrders();
    }
  }, [user, customer]);

  useEffect(() => {
    if (favorites.length > 0) {
      Promise.all(favorites.map((id) => apiFetch<{ product: Product }>(`/api/public/products/${id}`).then((r) => r.product).catch(() => null)))
        .then((res) => setFavProducts(res.filter(Boolean) as Product[]));
    } else {
      setFavProducts([]);
    }
  }, [favorites]);

  const loadOrders = async () => {
    setOrdersLoading(true);
    try {
      const res = await apiFetch<{ orders: Order[] }>('/api/orders/my');
      setOrders(res.orders);
    } catch {
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Falha no login.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setSubmitting(true);
    try {
      await register({ name, email, password, document: doc, phone, type: personType });
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Falha ao cadastrar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    try {
      const res = await apiFetch<{ message: string; sandbox_reset_token?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setAuthMsg(res.message);
      if (res.sandbox_reset_token) {
        setResetToken(res.sandbox_reset_token);
        setAuthMode('reset');
      }
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Erro ao solicitar recuperação.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      setAuthMsg(res.message);
      setResetToken('');
      setNewPassword('');
      setAuthMode('login');
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Erro ao redefinir senha.');
    }
  };

  const handleRepeatOrder = async (ord: Order) => {
    for (const it of ord.items) {
      try {
        const res = await apiFetch<{ product: Product }>(`/api/public/products/${it.product_id}`);
        addItem(res.product, it.qty, false);
      } catch {
        // Ignore unavailable item
      }
    }
    onNavigate('/checkout');
  };

  const handleCancelOrder = async (id: number) => {
    try {
      await apiFetch(`/api/orders/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelamento solicitado pelo cliente na área do cliente' }),
      });
      loadOrders();
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Erro ao cancelar pedido.');
    }
  };

  const saveAddressesList = async (nextList: Address[]) => {
    const res = await apiFetch<{ message: string }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ name: editName || user?.name || '', phone: editPhone, document: editDoc, addresses: nextList }),
    });
    setAddresses(nextList);
    setProfileMsg(res.message);
    await refreshUser();
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    if (newAddr.cep.replace(/\D/g, '').length !== 8 || !newAddr.street.trim() || !newAddr.number.trim()) {
      setProfileMsg('Informe CEP, rua e número do endereço.');
      return;
    }
    const item: Address = {
      ...newAddr,
      id: `addr_${Date.now()}`,
      label: (newAddr.label || '').trim() || `Obra ${addresses.length + 1}`,
    };
    await saveAddressesList([...addresses, item]);
    setNewAddr({ label: '', cep: '', street: '', number: '', complement: '', neighborhood: '', city: '', state: 'SP' });
  };

  const handleRemoveAddress = async (idx: number) => {
    const nextList = addresses.filter((_, i) => i !== idx);
    await saveAddressesList(nextList);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: editName, phone: editPhone, document: editDoc, addresses }),
      });
      setProfileMsg(res.message);
      await refreshUser();
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Erro ao atualizar perfil.');
    }
  };

  const handleLgpdExport = async () => {
    const data = await apiFetch('/api/auth/lgpd/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meus-dados-deposito-construir.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 shadow-sm">
          <div className="flex gap-1 p-1 bg-[var(--cor-fundo)] rounded-[8px] mb-6">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthErr('');
              }}
              className={`flex-1 h-10 rounded-[6px] text-sm font-semibold cursor-pointer ${
                authMode === 'login' ? 'bg-[var(--cor-branco)] shadow-sm text-[var(--cor-texto)]' : 'text-[var(--cor-texto-suave)]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthErr('');
              }}
              className={`flex-1 h-10 rounded-[6px] text-sm font-semibold cursor-pointer ${
                authMode === 'register' ? 'bg-[var(--cor-branco)] shadow-sm text-[var(--cor-texto)]' : 'text-[var(--cor-texto-suave)]'
              }`}
            >
              Criar Conta
            </button>
          </div>

          {authErr && <div className="mb-4 p-3 rounded-[6px] bg-[var(--cor-erro)]/10 text-xs text-[var(--cor-erro)] font-medium">{authErr}</div>}
          {authMsg && <div className="mb-4 p-3 rounded-[6px] bg-[var(--cor-sucesso)]/10 text-xs text-[var(--cor-sucesso)] font-medium">{authMsg}</div>}

          {authMode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Senha</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold text-sm cursor-pointer"
              >
                {submitting ? 'Entrando...' : 'Acessar Minha Conta'}
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button type="button" onClick={() => setAuthMode('forgot')} className="text-[var(--cor-primaria)] hover:underline cursor-pointer">
                  Esqueci minha senha
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('cliente@exemplo.com.br');
                    setPassword('Cliente@123');
                  }}
                  className="text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto)] underline cursor-pointer"
                >
                  Preencher cliente teste
                </button>
              </div>
            </form>
          )}

          {authMode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPersonType('PF')}
                  className={`flex-1 h-9 rounded-[6px] text-xs font-semibold border cursor-pointer ${
                    personType === 'PF' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]' : 'border-[var(--cor-borda)]'
                  }`}
                >
                  Pessoa Física
                </button>
                <button
                  type="button"
                  onClick={() => setPersonType('PJ')}
                  className={`flex-1 h-9 rounded-[6px] text-xs font-semibold border cursor-pointer ${
                    personType === 'PJ' ? 'border-[var(--cor-primaria)] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)]' : 'border-[var(--cor-borda)]'
                  }`}
                >
                  Empresa (PJ)
                </button>
              </div>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={personType === 'PJ' ? 'Razão Social' : 'Nome Completo'}
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
              <input
                type="text"
                required
                value={doc}
                onChange={(e) => setDoc(formatCpfCnpjInput(e.target.value))}
                placeholder={personType === 'PJ' ? 'CNPJ' : 'CPF'}
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
              />
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                placeholder="Telefone / WhatsApp"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha (mín. 6 caracteres)"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold text-sm cursor-pointer"
              >
                {submitting ? 'Cadastrando...' : 'Criar Minha Conta'}
              </button>
            </form>
          )}

          {authMode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <p className="text-xs text-[var(--cor-texto-suave)]">
                Informe o e-mail da sua conta para gerar um código de redefinição de senha válido por 30 minutos.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Seu e-mail cadastrado"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
              <button
                type="submit"
                className="w-full h-11 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold text-sm cursor-pointer"
              >
                Solicitar Redefinição
              </button>
              <div className="flex justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setAuthMode('reset')}
                  className="text-[var(--cor-primaria)] underline cursor-pointer"
                >
                  Já tenho um código
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="text-[var(--cor-texto-suave)] underline cursor-pointer"
                >
                  Voltar ao login
                </button>
              </div>
            </form>
          )}

          {authMode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-3">
              <p className="text-xs text-[var(--cor-texto-suave)]">
                Informe o código de verificação recebido e escolha sua nova senha.
              </p>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Código de recuperação"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs font-mono-num"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nova senha (mín. 6 caracteres)"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
              <button
                type="submit"
                className="w-full h-11 rounded-[8px] bg-[var(--cor-sucesso)] text-white font-semibold text-sm cursor-pointer"
              >
                Salvar Nova Senha
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className="w-full text-xs text-center text-[var(--cor-texto-suave)] underline cursor-pointer"
              >
                Voltar ao login
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Olá, {user.name}</h1>
          <p className="text-sm text-[var(--cor-texto-suave)]">{user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          {user.role !== 'cliente' && (
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold cursor-pointer"
            >
              Ir para o Painel ERP
            </button>
          )}
          <button
            type="button"
            onClick={() => logout()}
            className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-[var(--cor-borda)] mb-6 overflow-x-auto">
        {[
          { id: 'pedidos', label: 'Meus Pedidos', icon: Package },
          { id: 'dados', label: 'Dados Pessoais', icon: UserIcon },
          { id: 'favoritos', label: `Favoritos (${favorites.length})`, icon: Heart },
          { id: 'lgpd', label: 'Privacidade (LGPD)', icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-11 px-4 text-sm font-semibold inline-flex items-center gap-2 border-b-2 whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'border-[var(--cor-primaria)] text-[var(--cor-primaria)]'
                  : 'border-transparent text-[var(--cor-texto-suave)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'pedidos' && (
        <div className="space-y-4">
          {ordersLoading ? (
            <SkeletonTable rows={4} />
          ) : orders.length === 0 ? (
            <EmptyState
              title="Você ainda não tem pedidos"
              description="Quando você comprar na loja virtual, o acompanhamento completo aparecerá aqui."
              actionLabel="Ir para o Catálogo"
              onAction={() => onNavigate('/catalogo')}
            />
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--cor-borda)]">
                  <div>
                    <span className="font-mono-num font-bold text-base text-[var(--cor-primaria)]">{ord.order_number}</span>
                    <span className="text-xs text-[var(--cor-texto-suave)] ml-3">{formatDateTimeBR(ord.created_at)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold uppercase text-[var(--cor-texto)]">
                      {ORDER_STATUS_LABELS[ord.status] || ord.status}
                    </span>
                    <span className="text-base font-bold tabular-nums">{formatBRL(ord.total_cents)}</span>
                  </div>
                </div>

                <div className="py-3 space-y-1 text-sm">
                  {ord.items.map((it) => (
                    <div key={it.id} className="flex justify-between text-xs">
                      <span>
                        {it.qty} {it.unit} × {it.product_name}
                      </span>
                      <span className="tabular-nums font-medium">{formatBRL(it.total_cents)}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[var(--cor-borda)] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[var(--cor-texto-suave)]">
                    {ord.history.slice(-1)[0]?.note || 'Aguardando atualização'}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRepeatOrder(ord)}
                      className="h-9 px-3 rounded-[6px] bg-[var(--cor-primaria-suave)] text-[var(--cor-primaria)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Repetir Pedido
                    </button>
                    {['aguardando_pagamento', 'pago'].includes(ord.status) && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(ord.id)}
                        className="h-9 px-3 rounded-[6px] border border-[var(--cor-erro)]/40 text-[var(--cor-erro)] text-xs font-semibold cursor-pointer"
                      >
                        Cancelar Pedido
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'dados' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveProfile} className="lg:col-span-5 bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-4 h-fit">
            <h2 className="text-base font-bold">Meus Dados Cadastrais</h2>
            {profileMsg && <p className="text-xs font-semibold text-[var(--cor-sucesso)]">{profileMsg}</p>}
            <div>
              <label className="block text-xs font-semibold mb-1">Nome Completo</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">CPF / CNPJ</label>
              <input
                type="text"
                value={editDoc}
                onChange={(e) => setEditDoc(formatCpfCnpjInput(e.target.value))}
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Telefone / WhatsApp</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(formatPhoneInput(e.target.value))}
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="h-11 px-6 rounded-[8px] bg-[var(--cor-primaria)] text-white text-sm font-semibold cursor-pointer"
            >
              Salvar Alterações
            </button>
          </form>

          <div className="lg:col-span-7 bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[var(--cor-primaria)]" />
              <h2 className="text-base font-bold">Endereços de Entrega / Obras ({addresses.length})</h2>
            </div>

            {addresses.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {addresses.map((addr, idx) => (
                  <div key={addr.id || idx} className="p-3 rounded-[8px] bg-[var(--cor-fundo)] border border-[var(--cor-borda)] text-xs flex justify-between gap-2">
                    <div>
                      <div className="font-bold text-[var(--cor-texto)]">{addr.label || `Endereço ${idx + 1}`}</div>
                      <div>{addr.street}, {addr.number} {addr.complement ? `- ${addr.complement}` : ''}</div>
                      <div className="text-[var(--cor-texto-suave)]">{addr.neighborhood} · {addr.city}/{addr.state} · CEP {addr.cep}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAddress(idx)}
                      aria-label="Remover endereço"
                      className="text-[var(--cor-texto-suave)] hover:text-[var(--cor-erro)] p-1 cursor-pointer h-fit"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddAddress} className="pt-3 border-t border-[var(--cor-borda)] grid grid-cols-1 sm:grid-cols-6 gap-2.5">
              <div className="sm:col-span-6 text-xs font-semibold text-[var(--cor-texto)] flex items-center gap-1">
                <Plus className="w-3.5 h-3.5 text-[var(--cor-primaria)]" /> Adicionar novo endereço
              </div>
              <input
                type="text"
                value={newAddr.label || ''}
                onChange={(e) => setNewAddr((a) => ({ ...a, label: e.target.value }))}
                placeholder="Apelido (ex.: Casa, Obra Centro)"
                className="sm:col-span-4 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs"
              />
              <input
                type="text"
                maxLength={9}
                value={newAddr.cep}
                onChange={(e) => setNewAddr((a) => ({ ...a, cep: formatCepInput(e.target.value) }))}
                placeholder="CEP *"
                className="sm:col-span-2 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs tabular-nums"
              />
              <input
                type="text"
                value={newAddr.street}
                onChange={(e) => setNewAddr((a) => ({ ...a, street: e.target.value }))}
                placeholder="Rua / Avenida *"
                className="sm:col-span-4 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs"
              />
              <input
                type="text"
                value={newAddr.number}
                onChange={(e) => setNewAddr((a) => ({ ...a, number: e.target.value }))}
                placeholder="Nº *"
                className="sm:col-span-2 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs"
              />
              <input
                type="text"
                value={newAddr.neighborhood}
                onChange={(e) => setNewAddr((a) => ({ ...a, neighborhood: e.target.value }))}
                placeholder="Bairro"
                className="sm:col-span-2 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs"
              />
              <input
                type="text"
                value={newAddr.city}
                onChange={(e) => setNewAddr((a) => ({ ...a, city: e.target.value }))}
                placeholder="Cidade"
                className="sm:col-span-3 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs"
              />
              <input
                type="text"
                maxLength={2}
                value={newAddr.state}
                onChange={(e) => setNewAddr((a) => ({ ...a, state: e.target.value.toUpperCase() }))}
                placeholder="UF"
                className="sm:col-span-1 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs uppercase"
              />
              <div className="sm:col-span-6">
                <button
                  type="submit"
                  className="h-10 px-5 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold cursor-pointer"
                >
                  Salvar Endereço
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === 'favoritos' && (
        <div>
          {favProducts.length === 0 ? (
            <EmptyState
              title="Nenhum item salvo nos favoritos"
              description="Clique no coração dos produtos para montar sua lista de materiais favoritos."
              actionLabel="Explorar Catálogo"
              onAction={() => onNavigate('/catalogo')}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {favProducts.map((p) => (
                <ProductCard key={p.id} product={p} onNavigate={onNavigate} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'lgpd' && (
        <div className="max-w-2xl bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-4">
          <h2 className="text-base font-bold">Seus Direitos pela Lei Geral de Proteção de Dados (LGPD)</h2>
          <p className="text-sm text-[var(--cor-texto-suave)]">
            Você pode baixar uma cópia completa dos seus dados cadastrais e histórico de pedidos em formato JSON, ou solicitar a anonimização definitiva da sua conta.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={handleLgpdExport}
              className="h-11 px-5 rounded-[8px] bg-[var(--cor-grafite)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Exportar Meus Dados (JSON)
            </button>
            {user.role === 'cliente' && (
              <button
                type="button"
                onClick={async () => {
                  await apiFetch('/api/auth/lgpd/delete', { method: 'POST' });
                  await logout();
                  onNavigate('/');
                }}
                className="h-11 px-5 rounded-[8px] border border-[var(--cor-erro)] text-[var(--cor-erro)] text-sm font-semibold cursor-pointer"
              >
                Anonimizar / Excluir Conta
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
