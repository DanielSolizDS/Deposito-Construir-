import React, { useEffect, useState } from 'react';
import { Check, Plus, Truck } from 'lucide-react';
import { apiFetch } from '../../utils/api.ts';
import { formatBRL, formatDateBR } from '../../utils/format.ts';
import { Modal, SkeletonTable } from '../../components/UI.tsx';

export function AdminPurchasesView() {
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string; cnpj: string; phone: string; email: string }>>([]);
  const [orders, setOrders] = useState<Array<{ id: number; supplier_name: string; status: string; total_cents: number; notes: string; created_at: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: number; name: string; cost_cents: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [supModal, setSupModal] = useState(false);
  const [poModal, setPoModal] = useState(false);

  const [supName, setSupName] = useState('');
  const [supCnpj, setSupCnpj] = useState('');
  const [supPhone, setSupPhone] = useState('');

  const [poSupId, setPoSupId] = useState(0);
  const [poProdId, setPoProdId] = useState(0);
  const [poQty, setPoQty] = useState('10');
  const [poCost, setPoCost] = useState('25.00');
  const [poNotes, setPoNotes] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [pRes, prodRes] = await Promise.all([
        apiFetch<{ suppliers: typeof suppliers; orders: typeof orders }>('/api/admin/purchases'),
        apiFetch<{ products: typeof products }>('/api/admin/products'),
      ]);
      setSuppliers(pRes.suppliers);
      setOrders(pRes.orders);
      setProducts(prodRes.products);
      if (pRes.suppliers[0] && !poSupId) setPoSupId(pRes.suppliers[0].id);
      if (prodRes.products[0] && !poProdId) setPoProdId(prodRes.products[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/suppliers', {
      method: 'POST',
      body: JSON.stringify({ name: supName, cnpj: supCnpj, phone: supPhone }),
    });
    setSupModal(false);
    setSupName('');
    setSupCnpj('');
    setSupPhone('');
    load();
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === poProdId);
    await apiFetch('/api/admin/purchases', {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: poSupId,
        notes: poNotes,
        items: [
          {
            product_id: poProdId,
            name: prod?.name || 'Item',
            qty: Number(poQty) || 1,
            cost_cents: Math.round((Number(poCost.replace(',', '.')) || 0) * 100),
          },
        ],
      }),
    });
    setPoModal(false);
    load();
  };

  const handleReceivePO = async (id: number) => {
    await apiFetch(`/api/admin/purchases/${id}/receive`, { method: 'POST' });
    load();
  };

  if (loading) return <SkeletonTable />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Fornecedores e Compras</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Ao receber um pedido de compra, o estoque e o custo médio são atualizados automaticamente</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setSupModal(true)} className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] hover:bg-[var(--cor-fundo)] text-xs font-semibold cursor-pointer">
            + Fornecedor
          </button>
          <button type="button" onClick={() => setPoModal(true)} className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold cursor-pointer">
            + Novo Pedido de Compra
          </button>
        </div>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
              <th className="py-3 px-4">#</th>
              <th className="py-3 px-3">Fornecedor</th>
              <th className="py-3 px-3">Data</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Total</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cor-borda)]">
            {orders.map((po) => (
              <tr key={po.id}>
                <td className="py-3 px-4 font-mono-num font-bold">#{po.id}</td>
                <td className="py-3 px-3">
                  <div className="font-semibold">{po.supplier_name}</div>
                  <div className="text-[11px] text-[var(--cor-texto-suave)]">{po.notes}</div>
                </td>
                <td className="py-3 px-3 tabular-nums">{formatDateBR(po.created_at)}</td>
                <td className="py-3 px-3 uppercase font-semibold">{po.status}</td>
                <td className="py-3 px-3 text-right font-bold tabular-nums">{formatBRL(po.total_cents)}</td>
                <td className="py-3 px-4 text-right">
                  {po.status !== 'recebido' && (
                    <button
                      type="button"
                      onClick={() => handleReceivePO(po.id)}
                      className="h-8 px-3 rounded-[6px] bg-[var(--cor-sucesso)] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Dar Entrada no Estoque
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
        <h2 className="text-sm font-bold mb-3">Fornecedores Cadastrados ({suppliers.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {suppliers.map((s) => (
            <div key={s.id} className="p-3 rounded-[8px] border border-[var(--cor-borda)]">
              <div className="font-bold">{s.name}</div>
              <div className="text-[var(--cor-texto-suave)] font-mono-num">{s.cnpj}</div>
              <div className="mt-1">{s.phone} · {s.email}</div>
            </div>
          ))}
        </div>
      </div>

      <Modal open={supModal} onClose={() => setSupModal(false)} title="Novo Fornecedor">
        <form onSubmit={handleCreateSupplier} className="space-y-3 text-xs">
          <input required value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Razão Social" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <input required value={supCnpj} onChange={(e) => setSupCnpj(e.target.value)} placeholder="CNPJ" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <input required value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Telefone" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Cadastrar</button>
        </form>
      </Modal>

      <Modal open={poModal} onClose={() => setPoModal(false)} title="Novo Pedido de Compra">
        <form onSubmit={handleCreatePO} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Fornecedor</label>
            <select value={poSupId} onChange={(e) => setPoSupId(Number(e.target.value))} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Produto</label>
            <select value={poProdId} onChange={(e) => setPoProdId(Number(e.target.value))} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Quantidade</label>
              <input type="number" required value={poQty} onChange={(e) => setPoQty(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Custo Unitário (R$)</label>
              <input required value={poCost} onChange={(e) => setPoCost(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
          </div>
          <input value={poNotes} onChange={(e) => setPoNotes(e.target.value)} placeholder="Observações / NF prevista" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Gerar Pedido de Compra</button>
        </form>
      </Modal>
    </div>
  );
}

export function AdminDeliveriesView() {
  const [deliveries, setDeliveries] = useState<
    Array<{
      id: number;
      order_id: number | null;
      customer_name: string;
      phone: string;
      address_json: string;
      driver_name: string;
      vehicle: string;
      route_name: string;
      status: string;
      receiver_name: string | null;
      scheduled_date?: string | null;
      scheduled_window?: string;
      vehicle_id?: number | null;
      driver_id?: number | null;
    }>
  >([]);
  const [freightRules, setFreightRules] = useState<
    Array<{
      id: number;
      name: string;
      cep_start: string;
      cep_end: string;
      neighborhood: string;
      fee_cents: number;
      estimated_days: number;
      active: number;
      fee_per_kg_cents?: number;
      max_weight_kg?: number;
      bulk_fee_cents?: number;
    }>
  >([]);
  const [vehicles, setVehicles] = useState<Array<{ id: number; plate: string; model: string; vehicle_type: string; capacity_kg: number; capacity_m3: number }>>([]);
  const [drivers, setDrivers] = useState<Array<{ id: number; name: string; phone: string; license_category: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [editDel, setEditDel] = useState<(typeof deliveries)[0] | null>(null);

  const [driver, setDriver] = useState('');
  const [driverId, setDriverId] = useState<string>('');
  const [vehicle, setVehicle] = useState('');
  const [vehicleId, setVehicleId] = useState<string>('');
  const [routeName, setRouteName] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledWindow, setScheduledWindow] = useState('');
  const [occurrenceNote, setOccurrenceNote] = useState('');
  const [status, setStatus] = useState('aguardando');
  const [receiver, setReceiver] = useState('');

  // Frota & Fretes modais
  const [fleetOpen, setFleetOpen] = useState<'vehicle' | 'driver' | 'freight' | null>(null);
  const [vPlate, setVPlate] = useState('');
  const [vModel, setVModel] = useState('');
  const [vType, setVType] = useState('Caminhão Toco');
  const [vCapKg, setVCapKg] = useState('4000');
  const [vCapM3, setVCapM3] = useState('8');

  const [dName, setDName] = useState('');
  const [dPhone, setDPhone] = useState('');
  const [dCnh, setDCnh] = useState('C');

  const [fName, setFName] = useState('');
  const [fCepStart, setFCepStart] = useState('');
  const [fCepEnd, setFCepEnd] = useState('');
  const [fNeighborhood, setFNeighborhood] = useState('');
  const [fFeeReais, setFFeeReais] = useState('35.00');
  const [fDays, setFDays] = useState('1');
  const [fPerKgReais, setFPerKgReais] = useState('0.00');
  const [fBulkReais, setFBulkReais] = useState('0.00');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        deliveries: typeof deliveries;
        freightRules: typeof freightRules;
        vehicles?: typeof vehicles;
        drivers?: typeof drivers;
      }>('/api/admin/deliveries');
      setDeliveries(res.deliveries);
      setFreightRules(res.freightRules);
      setVehicles(res.vehicles || []);
      setDrivers(res.drivers || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openEdit = (d: (typeof deliveries)[0]) => {
    setEditDel(d);
    setDriver(d.driver_name || drivers[0]?.name || 'Rodrigo Motorista');
    setDriverId(d.driver_id ? String(d.driver_id) : '');
    setVehicle(d.vehicle || (vehicles[0] ? `${vehicles[0].model} (${vehicles[0].plate})` : 'Caminhão HR Baú'));
    setVehicleId(d.vehicle_id ? String(d.vehicle_id) : '');
    setRouteName(d.route_name || 'Rota Dia');
    setScheduledDate(d.scheduled_date || '');
    setScheduledWindow(d.scheduled_window || '08h - 12h');
    setOccurrenceNote('');
    setStatus(d.status);
    setReceiver(d.receiver_name || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDel) return;
    await apiFetch(`/api/admin/deliveries/${editDel.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        driver_name: driver,
        driver_id: driverId ? Number(driverId) : null,
        vehicle,
        vehicle_id: vehicleId ? Number(vehicleId) : null,
        route_name: routeName,
        scheduled_date: scheduledDate || null,
        scheduled_window: scheduledWindow,
        occurrence_note: occurrenceNote,
        status,
        receiver_name: receiver,
      }),
    });
    setEditDel(null);
    load();
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/vehicles', {
      method: 'POST',
      body: JSON.stringify({
        plate: vPlate,
        model: vModel,
        vehicle_type: vType,
        capacity_kg: Number(vCapKg) || 4000,
        capacity_m3: Number(vCapM3) || 8,
      }),
    });
    setFleetOpen(null);
    setVPlate('');
    setVModel('');
    load();
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/drivers', {
      method: 'POST',
      body: JSON.stringify({ name: dName, phone: dPhone, license_category: dCnh }),
    });
    setFleetOpen(null);
    setDName('');
    setDPhone('');
    load();
  };

  const handleAddFreight = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/freight-rules', {
      method: 'POST',
      body: JSON.stringify({
        name: fName,
        cep_start: fCepStart,
        cep_end: fCepEnd,
        neighborhood: fNeighborhood,
        fee_cents: Math.round((Number(fFeeReais.replace(',', '.')) || 0) * 100),
        estimated_days: Number(fDays) || 1,
        fee_per_kg_cents: Math.round((Number(fPerKgReais.replace(',', '.')) || 0) * 100),
        bulk_fee_cents: Math.round((Number(fBulkReais.replace(',', '.')) || 0) * 100),
      }),
    });
    setFleetOpen(null);
    setFName('');
    setFCepStart('');
    setFCepEnd('');
    load();
  };

  if (loading) return <SkeletonTable />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Entregas, Frota, Motoristas e Frete</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Agendamento de entregas, veículos, motoristas e regras de frete por CEP, peso e volume</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFleetOpen('vehicle')} className="h-9 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs font-semibold cursor-pointer">
            + Veículo
          </button>
          <button type="button" onClick={() => setFleetOpen('driver')} className="h-9 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-xs font-semibold cursor-pointer">
            + Motorista
          </button>
          <button type="button" onClick={() => setFleetOpen('freight')} className="h-9 px-3 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold cursor-pointer">
            + Regra de Frete
          </button>
        </div>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
        <table className="w-full min-w-[660px] text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
              <th className="py-3 px-4">Entrega / Cliente</th>
              <th className="py-3 px-3">Endereço</th>
              <th className="py-3 px-3">Motorista / Frota</th>
              <th className="py-3 px-3">Status / Agenda</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cor-borda)]">
            {deliveries.map((d) => {
              const addr = JSON.parse(d.address_json || '{}');
              return (
                <tr key={d.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold">#{d.id} · {d.customer_name}</div>
                    <div className="text-[11px] text-[var(--cor-texto-suave)]">{d.phone}</div>
                  </td>
                  <td className="py-3 px-3 text-[var(--cor-texto-suave)]">
                    {addr.street ? `${addr.street}, ${addr.number} - ${addr.neighborhood}` : 'Endereço padrão'}
                  </td>
                  <td className="py-3 px-3">
                    <div>{d.driver_name || 'A definir'}</div>
                    <div className="text-[11px] text-[var(--cor-texto-suave)]">{d.vehicle} {d.route_name && `· ${d.route_name}`}</div>
                  </td>
                  <td className="py-3 px-3 uppercase font-bold">
                    <span className={d.status === 'entregue' ? 'text-[var(--cor-sucesso)]' : d.status === 'em_rota' ? 'text-[var(--cor-primaria)]' : 'text-[var(--cor-texto-suave)]'}>
                      {d.status.replace('_', ' ')}
                    </span>
                    {d.scheduled_date && (
                      <div className="text-[10px] font-normal text-[var(--cor-texto-suave)] normal-case">
                        {formatDateBR(d.scheduled_date)} {d.scheduled_window && `(${d.scheduled_window})`}
                      </div>
                    )}
                    {d.receiver_name && <div className="text-[10px] font-normal text-[var(--cor-texto-suave)]">Rec.: {d.receiver_name}</div>}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button type="button" onClick={() => openEdit(d)} className="h-8 px-3 rounded-[6px] bg-[var(--cor-grafite)] text-white font-semibold inline-flex items-center gap-1 cursor-pointer">
                      <Truck className="w-3.5 h-3.5" /> Rota / Baixa
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Frota e Motoristas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <h2 className="text-sm font-bold mb-3">Veículos Cadastrados ({vehicles.length})</h2>
          {vehicles.length === 0 ? (
            <p className="text-xs text-[var(--cor-texto-suave)]">Nenhum veículo cadastrado.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {vehicles.map((v) => (
                <div key={v.id} className="p-2.5 rounded-[8px] border border-[var(--cor-borda)] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{v.model} · <span className="font-mono-num text-[var(--cor-primaria)]">{v.plate}</span></div>
                    <div className="text-[var(--cor-texto-suave)]">{v.vehicle_type} · Cap.: {v.capacity_kg} kg / {v.capacity_m3} m³</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/vehicles/${v.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-[var(--cor-erro)] font-semibold cursor-pointer"
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
          <h2 className="text-sm font-bold mb-3">Motoristas ({drivers.length})</h2>
          {drivers.length === 0 ? (
            <p className="text-xs text-[var(--cor-texto-suave)]">Nenhum motorista cadastrado.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {drivers.map((dr) => (
                <div key={dr.id} className="p-2.5 rounded-[8px] border border-[var(--cor-borda)] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{dr.name}</div>
                    <div className="text-[var(--cor-texto-suave)]">{dr.phone} · CNH Cat. {dr.license_category}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/drivers/${dr.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-[var(--cor-erro)] font-semibold cursor-pointer"
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tabela de Fretes */}
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-5">
        <h2 className="text-sm font-bold mb-3">Tabela de Fretes por Faixa de CEP, Peso e Granel</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {freightRules.map((f) => (
            <div key={f.id} className="p-3 rounded-[8px] border border-[var(--cor-borda)] flex flex-col justify-between gap-2">
              <div>
                <div className="font-bold">{f.name}</div>
                <div className="text-[var(--cor-texto-suave)] font-mono-num">CEP {f.cep_start} até {f.cep_end}</div>
                <div className="mt-1 font-bold text-[var(--cor-primaria)] tabular-nums">{formatBRL(f.fee_cents)} · {f.estimated_days}d</div>
                {((f.fee_per_kg_cents || 0) > 0 || (f.bulk_fee_cents || 0) > 0) && (
                  <div className="text-[11px] text-[var(--cor-texto-suave)] mt-0.5 tabular-nums">
                    +{formatBRL(f.fee_per_kg_cents || 0)}/kg · Granel: +{formatBRL(f.bulk_fee_cents || 0)}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/admin/freight-rules/${f.id}`, { method: 'DELETE' });
                  load();
                }}
                className="text-left text-[11px] text-[var(--cor-erro)] font-semibold cursor-pointer"
              >
                Excluir regra
              </button>
            </div>
          ))}
        </div>
      </div>

      <Modal open={Boolean(editDel)} onClose={() => setEditDel(null)} title={`Atualizar Entrega #${editDel?.id || ''}`}>
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          {drivers.length > 0 && (
            <select
              value={driverId}
              onChange={(e) => {
                setDriverId(e.target.value);
                const found = drivers.find((dr) => String(dr.id) === e.target.value);
                if (found) setDriver(found.name);
              }}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm"
            >
              <option value="">Selecionar motorista cadastrado...</option>
              {drivers.map((dr) => (
                <option key={dr.id} value={dr.id}>{dr.name} ({dr.phone})</option>
              ))}
            </select>
          )}
          <input value={driver} onChange={(e) => setDriver(e.target.value)} placeholder="Nome do Motorista" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          {vehicles.length > 0 && (
            <select
              value={vehicleId}
              onChange={(e) => {
                setVehicleId(e.target.value);
                const found = vehicles.find((v) => String(v.id) === e.target.value);
                if (found) setVehicle(`${found.model} (${found.plate})`);
              }}
              className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm"
            >
              <option value="">Selecionar veículo da frota...</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.model} - {v.plate}</option>
              ))}
            </select>
          )}
          <input value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="Veículo / Placa" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
            <input value={scheduledWindow} onChange={(e) => setScheduledWindow(e.target.value)} placeholder="Janela (ex: 08h - 12h)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          </div>
          <input value={routeName} onChange={(e) => setRouteName(e.target.value)} placeholder="Nome da Rota" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
            <option value="aguardando">Aguardando Despacho</option>
            <option value="em_rota">Em Rota de Entrega</option>
            <option value="entregue">Entregue</option>
            <option value="problema">Ocorrência / Problema</option>
          </select>
          <input value={occurrenceNote} onChange={(e) => setOccurrenceNote(e.target.value)} placeholder="Observação / Ocorrência de rota (opcional)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          {status === 'entregue' && (
            <input required value={receiver} onChange={(e) => setReceiver(e.target.value)} placeholder="Nome de quem recebeu no local *" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          )}
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Salvar Atualização</button>
        </form>
      </Modal>

      <Modal open={fleetOpen === 'vehicle'} onClose={() => setFleetOpen(null)} title="Cadastrar Veículo">
        <form onSubmit={handleAddVehicle} className="space-y-3 text-xs">
          <input required value={vPlate} onChange={(e) => setVPlate(e.target.value.toUpperCase())} placeholder="Placa (ex.: ABC1D23)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm uppercase" />
          <input required value={vModel} onChange={(e) => setVModel(e.target.value)} placeholder="Modelo (ex.: VW Delivery 9.170)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <input value={vType} onChange={(e) => setVType(e.target.value)} placeholder="Tipo (Basculante / Baú / Toco)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" value={vCapKg} onChange={(e) => setVCapKg(e.target.value)} placeholder="Capacidade kg" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
            <input type="number" step="0.5" value={vCapM3} onChange={(e) => setVCapM3(e.target.value)} placeholder="Capacidade m³" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          </div>
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Salvar Veículo</button>
        </form>
      </Modal>

      <Modal open={fleetOpen === 'driver'} onClose={() => setFleetOpen(null)} title="Cadastrar Motorista">
        <form onSubmit={handleAddDriver} className="space-y-3 text-xs">
          <input required value={dName} onChange={(e) => setDName(e.target.value)} placeholder="Nome completo" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <input required value={dPhone} onChange={(e) => setDPhone(e.target.value)} placeholder="Telefone / WhatsApp" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <select value={dCnh} onChange={(e) => setDCnh(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-sm">
            <option value="B">CNH B</option>
            <option value="C">CNH C</option>
            <option value="D">CNH D</option>
            <option value="E">CNH E</option>
          </select>
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Salvar Motorista</button>
        </form>
      </Modal>

      <Modal open={fleetOpen === 'freight'} onClose={() => setFleetOpen(null)} title="Nova Regra de Frete por Faixa de CEP">
        <form onSubmit={handleAddFreight} className="space-y-3 text-xs">
          <input required value={fName} onChange={(e) => setFName(e.target.value)} placeholder="Nome da Região (ex.: Zona Sul)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input required value={fCepStart} onChange={(e) => setFCepStart(e.target.value)} placeholder="CEP Inicial (8 dígitos)" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
            <input required value={fCepEnd} onChange={(e) => setFCepEnd(e.target.value)} placeholder="CEP Final (8 dígitos)" className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          </div>
          <input value={fNeighborhood} onChange={(e) => setFNeighborhood(e.target.value)} placeholder="Bairros cobertos" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block font-semibold mb-1">Taxa Fixa (R$)</label>
              <input value={fFeeReais} onChange={(e) => setFFeeReais(e.target.value)} className="w-full h-10 px-2.5 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Prazo (dias)</label>
              <input type="number" value={fDays} onChange={(e) => setFDays(e.target.value)} className="w-full h-10 px-2.5 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Adic./kg (R$)</label>
              <input value={fPerKgReais} onChange={(e) => setFPerKgReais(e.target.value)} className="w-full h-10 px-2.5 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Granel m³ (R$)</label>
              <input value={fBulkReais} onChange={(e) => setFBulkReais(e.target.value)} className="w-full h-10 px-2.5 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
          </div>
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Cadastrar Regra</button>
        </form>
      </Modal>
    </div>
  );
}

export function AdminFinancialView() {
  const [data, setData] = useState<{
    accounts: Array<{ id: number; type: 'receber' | 'pagar'; description: string; category: string; amount_cents: number; paid_cents: number; due_date: string; status: string; payment_method: string }>;
    summary: { gross_revenue_cents: number; received_cents: number; pending_receivable_cents: number; payable_total_cents: number; paid_expenses_cents: number; pending_payable_cents: number; net_result_cents: number; overdue_count: number };
  } | null>(null);
  const [filterType, setFilterType] = useState<'all' | 'receber' | 'pagar'>('all');
  const [loading, setLoading] = useState(true);
  const [newOpen, setNewOpen] = useState(false);

  const [newType, setNewType] = useState<'pagar' | 'receber'>('pagar');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState('Despesas Operacionais');
  const [newVal, setNewVal] = useState('');
  const [newDue, setNewDue] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<NonNullable<typeof data>>('/api/admin/financial');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSettle = async (id: number, remainingCents: number) => {
    await apiFetch(`/api/admin/financial/${id}/settle`, {
      method: 'POST',
      body: JSON.stringify({ amount_cents: remainingCents }),
    });
    load();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/financial', {
      method: 'POST',
      body: JSON.stringify({
        type: newType,
        description: newDesc,
        category: newCat,
        amount_cents: Math.round((Number(newVal.replace(',', '.')) || 0) * 100),
        due_date: newDue,
      }),
    });
    setNewOpen(false);
    setNewDesc('');
    setNewVal('');
    load();
  };

  if (loading || !data) return <SkeletonTable />;

  const list = data.accounts.filter((a) => filterType === 'all' || a.type === filterType);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Financeiro, Fluxo de Caixa e DRE Simplificado</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Contas a receber, contas a pagar, conciliação e inadimplência</p>
        </div>
        <button type="button" onClick={() => setNewOpen(true)} className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
          <Plus className="w-4 h-4" /> Novo Lançamento
        </button>
      </div>

      {/* Cards DRE / Fluxo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-[var(--cor-texto-suave)]">Receita Realizada (Entradas)</div>
          <div className="text-lg sm:text-xl font-bold text-[var(--cor-sucesso)] tabular-nums mt-1">{formatBRL(data.summary.received_cents)}</div>
          <div className="text-[11px] text-[var(--cor-texto-suave)] tabular-nums">A receber: {formatBRL(data.summary.pending_receivable_cents)}</div>
        </div>
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-[var(--cor-texto-suave)]">Despesas Pagas (Saídas)</div>
          <div className="text-lg sm:text-xl font-bold text-[var(--cor-erro)] tabular-nums mt-1">{formatBRL(data.summary.paid_expenses_cents)}</div>
          <div className="text-[11px] text-[var(--cor-texto-suave)] tabular-nums">A pagar: {formatBRL(data.summary.pending_payable_cents)}</div>
        </div>
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-[var(--cor-texto-suave)]">Resultado Líquido de Caixa</div>
          <div className={`text-lg sm:text-xl font-bold tabular-nums mt-1 ${data.summary.net_result_cents >= 0 ? 'text-[var(--cor-sucesso)]' : 'text-[var(--cor-erro)]'}`}>
            {formatBRL(data.summary.net_result_cents)}
          </div>
          <div className="text-[11px] text-[var(--cor-texto-suave)]">DRE Operacional</div>
        </div>
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-[var(--cor-texto-suave)]">Inadimplência em Aberto</div>
          <div className="text-lg sm:text-xl font-bold text-[#B45309] tabular-nums mt-1">{data.summary.overdue_count} título(s)</div>
          <div className="text-[11px] text-[var(--cor-texto-suave)]">Vencidos antes de hoje</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'receber', 'pagar'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilterType(t)}
            className={`h-9 px-4 rounded-[8px] text-xs font-semibold cursor-pointer ${
              filterType === t ? 'bg-[var(--cor-grafite)] text-white' : 'bg-white text-[var(--cor-texto)] border border-[var(--cor-borda)]'
            }`}
          >
            {t === 'all' ? 'Todos' : t === 'receber' ? 'Contas a Receber' : 'Contas a Pagar'}
          </button>
        ))}
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
              <th className="py-3 px-4">Tipo</th>
              <th className="py-3 px-3">Descrição</th>
              <th className="py-3 px-3">Vencimento</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Valor</th>
              <th className="py-3 px-4 text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cor-borda)]">
            {list.map((acc) => {
              const rem = acc.amount_cents - acc.paid_cents;
              return (
                <tr key={acc.id}>
                  <td className="py-2.5 px-4 font-bold uppercase">
                    <span className={acc.type === 'receber' ? 'text-[var(--cor-sucesso)]' : 'text-[var(--cor-erro)]'}>
                      {acc.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold">{acc.description}</div>
                    <div className="text-[11px] text-[var(--cor-texto-suave)]">{acc.category} · {acc.payment_method}</div>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums">{formatDateBR(acc.due_date)}</td>
                  <td className="py-2.5 px-3 uppercase font-semibold">{acc.status}</td>
                  <td className="py-2.5 px-3 text-right font-bold tabular-nums">{formatBRL(acc.amount_cents)}</td>
                  <td className="py-2.5 px-4 text-right">
                    {['pendente', 'parcial', 'vencido'].includes(acc.status) && rem > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSettle(acc.id, rem)}
                        className="h-8 px-3 rounded-[6px] bg-[var(--cor-sucesso)] text-white font-semibold cursor-pointer"
                      >
                        Dar Baixa
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Novo Lançamento Financeiro">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <select value={newType} onChange={(e) => setNewType(e.target.value as any)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
            <option value="pagar">Conta a Pagar (Despesa)</option>
            <option value="receber">Conta a Receber (Receita)</option>
          </select>
          <input required value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Descrição" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Categoria" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required value={newVal} onChange={(e) => setNewVal(e.target.value)} placeholder="Valor (R$)" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            <input type="date" required value={newDue} onChange={(e) => setNewDue(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          </div>
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">Salvar Lançamento</button>
        </form>
      </Modal>
    </div>
  );
}
