import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  DollarSign,
  MonitorSmartphone,
  Package,
  ShoppingBag,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { apiFetch } from '../../utils/api.ts';
import { formatBRL, formatQtyBR, PAYMENT_METHOD_LABELS } from '../../utils/format.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { ErrorState, SkeletonGrid } from '../../components/UI.tsx';
import type { AdminModuleKey } from './AdminLayout.tsx';

interface DashboardData {
  updated_at:string;
  kpis: {
    sales_today_cents: number;
    sales_today_count: number;
    sales_month_cents: number;
    sales_year_cents?: number;
    sales_month_count: number;
    avg_ticket_cents: number;
    avg_margin_percent?: number;
    pending_orders: number;
    pending_deliveries?: number;
    low_stock_count: number;
    bills_due_count: number;
    bills_due_cents: number;
    online_month_cents: number;
    pdv_month_cents: number;
  };
  daily_series: Array<{ date: string; online_cents: number; pdv_cents: number }>;
  category_sales: Array<{ name: string; total_cents: number }>;
  payment_breakdown: Array<{ method: string; total_cents: number; count: number }>;
  top_products: Array<{ id: number; name: string; sku: string; sales_count: number; price_cents: number; stock_qty: number }>;
  stagnant_products?: Array<{ id: number; name: string; sku: string; unit: string; stock_qty: number; reserved_qty: number; cost_cents: number; sales_count: number }>;
  top_operators: Array<{ name: string; count: number; total_cents: number }>;
}

export function AdminDashboard({
  onSelectModule,
  onNavigate,
}: {
  onSelectModule: (key: AdminModuleKey) => void;
  onNavigate: (path: string) => void;
}) {
  const { hasRole } = useAuth();
  const [periodDays, setPeriodDays] = useState<7 | 30 | 90 | 365>(30);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const load = async (days = periodDays) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<DashboardData>(`/api/admin/dashboard?days=${days}`);
      setData(res);
      setLastUpdated(new Date(res.updated_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(periodDays);
  }, [periodDays]);

  if (loading) return <SkeletonGrid count={6} />;
  if (error || !data) return <ErrorState message={error || 'Falha ao carregar métricas.'} onRetry={() => load(periodDays)} />;

  const { kpis } = data;
  const bucketSize=periodDays>90?30:periodDays>30?7:1;
  const series:Array<{date:string;end:string;online_cents:number;pdv_cents:number}>=[];
  data.daily_series.forEach((day,i)=>{if(i%bucketSize===0)series.push({...day,end:day.date});else{const b=series[series.length-1];b.end=day.date;b.online_cents+=day.online_cents;b.pdv_cents+=day.pdv_cents;}});
  const onlinePeriod=data.daily_series.reduce((sum,d)=>sum+d.online_cents,0);
  const pdvPeriod=data.daily_series.reduce((sum,d)=>sum+d.pdv_cents,0);
  const maxDayVal=Math.max(1,...series.map(d=>d.online_cents+d.pdv_cents));
  const maxCatVal = Math.max(1, ...data.category_sales.map((c) => c.total_cents));

  return (
    <div className="admin-analytics space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="analytics-kicker">CONSTRUIR / INTELIGÊNCIA DE NEGÓCIOS</p><h1 className="text-2xl font-bold">Visão geral da operação</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">
            Dados consolidados da loja virtual e do PDV · Atualizado às {lastUpdated}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={()=>load(periodDays)} className="h-10 px-3 rounded-lg border border-[var(--cor-borda)] text-xs font-semibold">Atualizar dados</button><div className="inline-flex rounded-[8px] border border-[var(--cor-borda)] bg-white p-0.5">
            {([7, 30, 90, 365] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPeriodDays(d)}
                className={`h-8 px-2.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
                  periodDays === d ? 'bg-[var(--cor-grafite)] text-white' : 'text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto)]'
                }`}
              >
                {d === 365 ? '12 meses' : `${d}d`}
              </button>
            ))}
          </div>
          {hasRole('proprietario', 'admin', 'gerente', 'vendedor', 'caixa') && (
            <button
              type="button"
              onClick={() => onNavigate('/admin/pdv')}
              className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MonitorSmartphone className="w-4 h-4" /> Abrir PDV
            </button>
          )}
          {hasRole('proprietario', 'admin', 'gerente', 'estoquista') && (
            <button
              type="button"
              onClick={() => onSelectModule('produtos')}
              className="h-10 px-4 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-4 h-4" /> Novo Produto
            </button>
          )}
        </div>
      </div>

      {/* Cards KPI */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Vendas Hoje', value: formatBRL(kpis.sales_today_cents), sub: `${kpis.sales_today_count} vendas`, icon: DollarSign },
          { label: 'Faturamento Mês', value: formatBRL(kpis.sales_month_cents), sub: `${kpis.sales_month_count} vendas`, icon: TrendingUp },
          { label: 'Acumulado Ano', value: formatBRL(kpis.sales_year_cents ?? kpis.sales_month_cents), sub: 'Loja + PDV', icon: TrendingUp },
          { label: 'Ticket Médio', value: formatBRL(kpis.avg_ticket_cents), sub: `Margem estimada catálogo ${kpis.avg_margin_percent ?? 0}%`, icon: ArrowUpRight },
          { label: 'Pedidos Pendentes', value: String(kpis.pending_orders), sub: 'A separar/pagar', icon: ShoppingBag, click: () => onSelectModule('pedidos') },
          { label: 'Entregas Ativas', value: String(kpis.pending_deliveries ?? 0), sub: 'Em fila ou rota', icon: Truck, click: () => onSelectModule('entregas') },
          { label: 'Contas a Vencer', value: formatBRL(kpis.bills_due_cents), sub: `${kpis.bills_due_count} títulos (5d)`, icon: AlertTriangle, click: () => onSelectModule('financeiro') },
          { label: 'Estoque Baixo', value: String(kpis.low_stock_count), sub: 'Abaixo do mínimo', icon: Boxes, click: () => onSelectModule('estoque') },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              role={kpi.click?'button':undefined} tabIndex={kpi.click?0:undefined} onKeyDown={e=>{if(kpi.click&&(e.key==='Enter'||e.key===' ')){e.preventDefault();kpi.click()}}}
              onClick={kpi.click}
              className={`analytics-kpi bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-3 sm:p-3.5 ${
                kpi.click ? 'cursor-pointer hover:border-[var(--cor-primaria)] transicao-padrao' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--cor-texto-suave)] mb-1.5">
                <span className="truncate">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[var(--cor-primaria)] shrink-0" />
              </div>
              <div className="text-base sm:text-lg font-bold text-[var(--cor-texto)] tabular-nums truncate">{kpi.value}</div>
              <div className="text-[11px] text-[var(--cor-texto-suave)] mt-1 truncate">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Gráficos: Faturamento no Período (Loja x PDV) + Canal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-bold">Faturamento Últimos {periodDays} Dias (Loja Online × PDV)</h2>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[var(--cor-primaria)] inline-block" /> Loja Online ({formatBRL(onlinePeriod)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#4BC4E6] inline-block" /> PDV ({formatBRL(pdvPeriod)})
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[340px] h-52 flex items-end gap-1 pt-4 border-b border-[var(--cor-borda)]">
              {series.map((d) => {
                const onlineH = Math.round((d.online_cents / maxDayVal) * 165);
                const pdvH = Math.round((d.pdv_cents / maxDayVal) * 165);
                return (
                  <div
                    key={d.date}
                    title={`${d.date.split('-').reverse().join('/')}${d.end!==d.date?' – '+d.end.split('-').reverse().join('/'):''}\nOnline: ${formatBRL(d.online_cents)}\nPDV: ${formatBRL(d.pdv_cents)}`}
                    className="flex-1 flex flex-col justify-end items-center gap-0.5 h-full group"
                  >
                    <div className="w-full max-w-[14px] flex flex-col justify-end">
                      {onlineH > 0 && <div style={{ height: `${Math.max(3, onlineH)}px` }} className="w-full bg-[var(--cor-primaria)] rounded-t-[2px]" />}
                      {pdvH > 0 && <div style={{ height: `${Math.max(3, pdvH)}px` }} className="w-full bg-[#4BC4E6]" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex justify-between text-[10px] text-[var(--cor-texto-suave)] mt-2 tabular-nums">
            <span>Início do recorte</span>
            <span>{bucketSize===1?'Evolução diária':`Agrupado em ${bucketSize} dias`}</span>
            <span>Hoje</span>
          </div>
        </div>

        {/* Formas de Pagamento */}
        <div className="lg:col-span-4 bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <h2 className="text-sm font-bold mb-4">Recebimentos no período por pagamento</h2>
          <div className="space-y-3">
            {data.payment_breakdown.map((pm) => {
              const totalAll = data.payment_breakdown.reduce((a, b) => a + b.total_cents, 0) || 1;
              const pct = Math.round((pm.total_cents / totalAll) * 100);
              return (
                <div key={pm.method} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{PAYMENT_METHOD_LABELS[pm.method] || pm.method}</span>
                    <span className="font-bold tabular-nums">
                      {formatBRL(pm.total_cents)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--cor-fundo)] overflow-hidden">
                    <div className="h-full bg-[var(--cor-primaria)]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-xs text-[var(--cor-texto-suave)]">Gráficos por período. Categorias exibem valores dos itens antes dos descontos gerais do pedido. Indicadores de hoje, mês e ano mantêm os períodos indicados.</p>
      {/* Categorias + Rankings + Estoque Parado */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <h2 className="text-sm font-bold mb-4">Itens por categoria · loja + PDV</h2>
          <div className="space-y-2.5">
            {data.category_sales.map((c) => {
              const pct = Math.round((c.total_cents / maxCatVal) * 100);
              return (
                <div key={c.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="truncate">{c.name}</span>
                    <span className="font-semibold tabular-nums">{formatBRL(c.total_cents)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--cor-fundo)] overflow-hidden">
                    <div className="h-full bg-[var(--cor-grafite)]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <h2 className="text-sm font-bold mb-4">Produtos com maior giro registrado</h2>
          <div className="divide-y divide-[var(--cor-borda)]">
            {data.top_products.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{p.name}</div>
                  <div className="text-[var(--cor-texto-suave)]">SKU {p.sku} · Estoque: {p.stock_qty}</div>
                </div>
                <span className="font-bold text-[var(--cor-primaria)] tabular-nums shrink-0">{p.sales_count} vendas</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <h2 className="text-sm font-bold mb-4">Estoque Parado (Menor Giro)</h2>
          <div className="divide-y divide-[var(--cor-borda)]">
            {(data.stagnant_products || []).map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{p.name}</div>
                  <div className="text-[var(--cor-texto-suave)]">SKU {p.sku} · {p.sales_count} venda(s)</div>
                </div>
                <span className="font-bold text-[#B45309] tabular-nums shrink-0">{formatQtyBR(p.stock_qty)} {p.unit}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <h2 className="text-sm font-bold mb-4">Desempenho por Operador / Vendedor</h2>
          <div className="divide-y divide-[var(--cor-borda)]">
            {data.top_operators.map((op) => (
              <div key={op.name} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{op.name}</div>
                  <div className="text-[var(--cor-texto-suave)]">{op.count} vendas no PDV</div>
                </div>
                <span className="font-bold tabular-nums">{formatBRL(op.total_cents)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

