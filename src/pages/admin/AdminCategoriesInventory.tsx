import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import type { Brand, Category } from '../../types.ts';
import { apiFetch } from '../../utils/api.ts';
import { formatBRL, formatDateTimeBR } from '../../utils/format.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { ErrorState, Modal, SkeletonTable } from '../../components/UI.tsx';

export function AdminCategoriesView({ onRefreshBootstrap }: { onRefreshBootstrap: () => void }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [newCat, setNewCat] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [newBrand, setNewBrand] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ categories: Category[]; brands: Brand[] }>('/api/admin/categories');
      setCategories(res.categories);
      setBrands(res.brands);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const moveCategory = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= categories.length) return;
    const next = [...categories];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setCategories(next);
    await apiFetch('/api/admin/categories/reorder', {
      method: 'PUT',
      body: JSON.stringify({ ids: next.map((c) => c.id) }),
    });
    onRefreshBootstrap();
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCat.trim()) return;
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCat, parent_id: parentId ? Number(parentId) : null }),
    });
    setNewCat('');
    setParentId('');
    load();
    onRefreshBootstrap();
  };

  const addBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrand.trim()) return;
    await apiFetch('/api/admin/brands', { method: 'POST', body: JSON.stringify({ name: newBrand }) });
    setNewBrand('');
    load();
    onRefreshBootstrap();
  };

  if (loading) return <SkeletonTable />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-4 sm:p-5 space-y-4">
        <h2 className="text-base font-bold">Categorias e Subcategorias ({categories.length})</h2>
        <form onSubmit={addCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            placeholder="Nova categoria ou subcategoria..."
            className="sm:col-span-5 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
          />
          <select
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            className="sm:col-span-4 h-10 px-2.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs"
          >
            <option value="">Categoria Principal</option>
            {categories
              .filter((c) => !c.parent_id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  Sub de: {c.name}
                </option>
              ))}
          </select>
          <button type="submit" className="sm:col-span-3 h-10 px-3 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0">
            <Plus className="w-4 h-4" /> Adicionar
          </button>
        </form>
        <div className="divide-y divide-[var(--cor-borda)]">
          {categories.map((c, idx) => {
            const parentName = c.parent_id ? categories.find((p) => p.id === c.parent_id)?.name : null;
            return (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold min-w-0 truncate">
                  {idx + 1}. {c.name}
                  {parentName && (
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-[var(--cor-fundo)] border border-[var(--cor-borda)] text-[10px] font-medium text-[var(--cor-texto-suave)]">
                      Subcategoria de {parentName}
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => moveCategory(idx, -1)} className="p-1.5 rounded hover:bg-[var(--cor-fundo)] cursor-pointer" title="Subir ordem">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => moveCategory(idx, 1)} className="p-1.5 rounded hover:bg-[var(--cor-fundo)] cursor-pointer" title="Descer ordem">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-4 sm:p-5 space-y-4">
        <h2 className="text-base font-bold">Marcas Parceiras ({brands.length})</h2>
        <form onSubmit={addBrand} className="flex flex-col sm:flex-row gap-2">
          <input
            value={newBrand}
            onChange={(e) => setNewBrand(e.target.value)}
            placeholder="Nova marca..."
            className="w-full sm:flex-1 min-w-0 h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
          />
          <button type="submit" className="h-10 px-4 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0">
            <Plus className="w-4 h-4" /> Adicionar
          </button>
        </form>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
          {brands.map((b) => (
            <div key={b.id} className="p-2.5 rounded-[6px] border border-[var(--cor-borda)] text-xs font-semibold">
              {b.name}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminInventoryView() {
  const { hasRole } = useAuth();
  const canMove = hasRole('proprietario', 'admin', 'gerente', 'estoquista');

  const [data, setData] = useState<{
    products: Array<{
      id: number;
      name: string;
      sku: string;
      unit: string;
      stock_qty: number;
      reserved_qty: number;
      min_stock: number;
      sales_count: number;
      category_name: string;
    }>;
    movements: Array<{
      id: number;
      product_name: string;
      sku: string;
      type: string;
      qty: number;
      prev_balance: number;
      new_balance: number;
      reason: string;
      user_name: string;
      origin: string;
      created_at: string;
    }>;
    abc: Array<{ id: number; name: string; sku: string; turnover_cents: number; abc_class: 'A' | 'B' | 'C'; stock_qty: number }>;
    stockAlerts?: Array<{ id: number; product_id: number; product_name: string; sku: string; stock_qty: number; email: string; phone: string; notified_at: string | null; created_at: string }>;
  } | null>(null);
  const [tab, setTab] = useState<'saldos' | 'movimentos' | 'abc' | 'alertas'>('saldos');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [moveModal, setMoveModal] = useState(false);
  const [prodId, setProdId] = useState<number>(0);
  const [moveType, setMoveType] = useState<'entrada' | 'saida' | 'ajuste' | 'inventario'>('entrada');
  const [moveQty, setMoveQty] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [moveErr, setMoveErr] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<NonNullable<typeof data>>('/api/admin/inventory');
      setData(res);
      if (res.products[0] && !prodId) setProdId(res.products[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar estoque.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleMove = async (e: React.FormEvent) => {
    e.preventDefault();
    setMoveErr('');
    try {
      await apiFetch('/api/admin/inventory/move', {
        method: 'POST',
        body: JSON.stringify({
          product_id: prodId,
          type: moveType,
          qty: Number(moveQty),
          reason: moveReason,
        }),
      });
      setMoveModal(false);
      setMoveQty('');
      setMoveReason('');
      load();
    } catch (err) {
      setMoveErr(err instanceof Error ? err.message : 'Erro ao movimentar.');
    }
  };

  if (loading) return <SkeletonTable />;
  if (error || !data) return <ErrorState message={error || 'Erro ao carregar.'} onRetry={load} />;

  const alerts = data.products.filter((p) => p.stock_qty - p.reserved_qty <= p.min_stock);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Gestão de Estoque e Inventário</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Sincronizado em tempo real entre Loja Online e PDV</p>
        </div>
        {canMove && (
          <button
            type="button"
            onClick={() => setMoveModal(true)}
            className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Movimentar / Inventário
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-[var(--cor-borda)] overflow-x-auto">
        {[
          { id: 'saldos', label: `Saldos (${data.products.length})` },
          { id: 'movimentos', label: 'Histórico de Movimentações' },
          { id: 'alertas', label: `Alertas Mínimo (${alerts.length})` },
          { id: 'abc', label: 'Curva ABC' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`h-10 px-4 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              tab === t.id ? 'border-[var(--cor-primaria)] text-[var(--cor-primaria)]' : 'border-transparent text-[var(--cor-texto-suave)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'saldos' && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-3 text-right">Físico</th>
                <th className="py-3 px-3 text-right">Reservado Online</th>
                <th className="py-3 px-3 text-right">Disponível Real</th>
                <th className="py-3 px-3 text-right">Mínimo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {data.products.map((p) => {
                const avail = p.stock_qty - p.reserved_qty;
                return (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold">{p.name}</div>
                      <div className="text-[11px] text-[var(--cor-texto-suave)]">SKU {p.sku} · {p.category_name}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{p.stock_qty} {p.unit}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--cor-primaria)]">{p.reserved_qty}</td>
                    <td className={`py-2.5 px-3 text-right tabular-nums font-bold ${avail <= p.min_stock ? 'text-[var(--cor-erro)]' : 'text-[var(--cor-sucesso)]'}`}>
                      {avail} {p.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{p.min_stock}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'movimentos' && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-3">Produto</th>
                <th className="py-3 px-3">Tipo / Origem</th>
                <th className="py-3 px-3 text-right">Qtd</th>
                <th className="py-3 px-3 text-right">Saldo</th>
                <th className="py-3 px-4">Motivo / Usuário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {data.movements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 whitespace-nowrap tabular-nums">{formatDateTimeBR(m.created_at)}</td>
                  <td className="py-2.5 px-3 font-medium">{m.product_name}</td>
                  <td className="py-2.5 px-3 uppercase font-semibold">{m.type} · {m.origin}</td>
                  <td className={`py-2.5 px-3 text-right font-bold tabular-nums ${m.qty >= 0 ? 'text-[var(--cor-sucesso)]' : 'text-[var(--cor-erro)]'}`}>
                    {m.qty > 0 ? `+${m.qty}` : m.qty}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{m.new_balance}</td>
                  <td className="py-2.5 px-4 text-[var(--cor-texto-suave)]">{m.reason} ({m.user_name})</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'alertas' && (
        <div className="space-y-4">
          <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] divide-y divide-[var(--cor-borda)]">
            <div className="px-4 py-3 bg-[var(--cor-fundo)] font-bold text-xs uppercase text-[var(--cor-texto-suave)]">
              Produtos Abaixo do Estoque Mínimo ({alerts.length})
            </div>
            {alerts.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--cor-texto-suave)]">Todos os itens estão acima do estoque mínimo.</div>
            ) : (
              alerts.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[var(--cor-erro)]">{p.name}</div>
                    <div className="text-[var(--cor-texto-suave)]">SKU {p.sku} · Mínimo recomendado: {p.min_stock} {p.unit}</div>
                  </div>
                  <div className="text-right font-bold tabular-nums">
                    Disponível: {p.stock_qty - p.reserved_qty} {p.unit}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] divide-y divide-[var(--cor-borda)]">
            <div className="px-4 py-3 bg-[var(--cor-fundo)] font-bold text-xs uppercase text-[var(--cor-texto-suave)]">
              Solicitações "Avise-me" de Clientes ({(data.stockAlerts || []).length})
            </div>
            {(data.stockAlerts || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--cor-texto-suave)]">Nenhuma solicitação de reposição registrada por clientes.</div>
            ) : (
              (data.stockAlerts || []).map((sa) => (
                <div key={sa.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold">{sa.product_name} ({sa.sku})</div>
                    <div className="text-[var(--cor-texto-suave)]">{sa.email} {sa.phone && `· ${sa.phone}`}</div>
                  </div>
                  <div className="text-right">
                    <span className={`font-semibold ${sa.notified_at ? 'text-[var(--cor-sucesso)]' : 'text-[var(--cor-primaria)]'}`}>
                      {sa.notified_at ? 'Notificado na reposição' : 'Aguardando reposição'}
                    </span>
                    <div className="text-[11px] text-[var(--cor-texto-suave)]">{formatDateTimeBR(sa.created_at)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'abc' && (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
                <th className="py-3 px-4">Classe</th>
                <th className="py-3 px-3">Produto</th>
                <th className="py-3 px-3 text-right">Estoque</th>
                <th className="py-3 px-4 text-right">Giro Estimado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {data.abc.map((item) => (
                <tr key={item.id}>
                  <td className="py-2.5 px-4 font-bold">
                    <span className={item.abc_class === 'A' ? 'text-[var(--cor-sucesso)]' : item.abc_class === 'B' ? 'text-[var(--cor-primaria)]' : 'text-[var(--cor-texto-suave)]'}>
                      Classe {item.abc_class}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-medium">{item.name}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{item.stock_qty}</td>
                  <td className="py-2.5 px-4 text-right font-semibold tabular-nums">{formatBRL(item.turnover_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={moveModal} onClose={() => setMoveModal(false)} title="Movimentação de Estoque / Inventário">
        <form onSubmit={handleMove} className="space-y-3 text-xs">
          {moveErr && <div className="p-2.5 rounded bg-[var(--cor-erro)]/10 text-[var(--cor-erro)] font-medium">{moveErr}</div>}
          <div>
            <label className="block font-semibold mb-1">Produto</label>
            <select value={prodId} onChange={(e) => setProdId(Number(e.target.value))} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
              {data.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Saldo atual: {p.stock_qty})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Tipo de Operação</label>
              <select value={moveType} onChange={(e) => setMoveType(e.target.value as any)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
                <option value="entrada">Entrada Manual (+)</option>
                <option value="saida">Saída Manual (-)</option>
                <option value="ajuste">Ajuste (+/-)</option>
                <option value="inventario">Contagem de Inventário (Saldo Final)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">{moveType === 'inventario' ? 'Novo Saldo Contado' : 'Quantidade'}</label>
              <input type="number" step="0.5" required value={moveQty} onChange={(e) => setMoveQty(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Motivo Obrigatório *</label>
            <input required value={moveReason} onChange={(e) => setMoveReason(e.target.value)} placeholder="Ex.: Conferência física de prateleira / Avaria" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMoveModal(false)} className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold cursor-pointer">
              Cancelar
            </button>
            <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">
              Confirmar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
