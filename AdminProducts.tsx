import React, { useEffect, useState } from 'react';
import { Barcode, Copy, Download, Edit, Plus, Printer, Upload } from 'lucide-react';
import type { Brand, Category } from '../../types.ts';
import { apiFetch } from '../../utils/api.ts';
import { exportToCSV, formatBRL, formatQtyBR } from '../../utils/format.ts';
import { downloadPrintPdf, triggerPrint, type PrintableDoc } from '../../utils/print.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { ProductArtwork } from '../../components/BrandMark.tsx';
import { EmptyState, ErrorState, Modal, SkeletonTable } from '../../components/UI.tsx';

const PHOTO_PRESETS: Array<{ slug: string; label: string; url: string }> = [
  { slug: 'areia', label: 'Areia (m³)', url: '/src/assets/images/prod_areia_construcao_1795455645268.jpg' },
  { slug: 'pedra', label: 'Pedra Brita (m³)', url: '/src/assets/images/prod_pedra_brita_1795455645527.jpg' },
  { slug: 'cimento-argamassas', label: 'Cimento / Argamassa', url: '/src/assets/images/prod_cimento_argamassa_1795455643951.jpg' },
  { slug: 'pisos-revestimentos', label: 'Pisos e Porcelanatos', url: '/src/assets/images/prod_porcelanato_piso_1795455644176.jpg' },
  { slug: 'tintas-acabamentos', label: 'Tintas e Acabamentos', url: '/src/assets/images/prod_tinta_balde_1795455645280.jpg' },
  { slug: 'ferramentas-eletricas', label: 'Ferramentas Elétricas', url: '/src/assets/images/prod_ferramenta_eletrica_1795455645030.jpg' },
  { slug: 'ferramentas-manuais', label: 'Ferramentas Manuais', url: '/src/assets/images/prod_ferramenta_manual_1795455645124.jpg' },
  { slug: 'hidraulica', label: 'Tubos e Hidráulica', url: '/src/assets/images/prod_tubos_hidraulica_1795455645114.jpg' },
  { slug: 'eletrica', label: 'Cabos e Elétrica', url: '/src/assets/images/prod_cabo_eletrico_1795455645103.jpg' },
  { slug: 'ferragens-fixacao', label: 'Ferragens e Fixação', url: '/src/assets/images/prod_ferragens_fixacao_1795455644990.jpg' },
  { slug: 'telhas-coberturas', label: 'Telhas e Coberturas', url: '/src/assets/images/prod_telha_cobertura_1795455644876.jpg' },
  { slug: 'loucas-metais', label: 'Louças e Metais', url: '/src/assets/images/prod_loucas_metais_1795455645165.jpg' },
  { slug: 'madeiras-esquadrias', label: 'Madeiras e Esquadrias', url: '/src/assets/images/prod_madeira_esquadria_1795455644838.jpg' },
  { slug: 'seguranca-epi', label: 'EPI e Segurança', url: '/src/assets/images/prod_epi_seguranca_1795455648448.jpg' },
];

interface AdminProductRow {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category_id: number;
  category_name: string;
  brand_id: number;
  brand_name: string;
  description: string;
  unit: string;
  conversion_factor: number;
  conversion_label: string;
  cost_cents: number;
  price_cents: number;
  promo_price_cents: number | null;
  stock_qty: number;
  reserved_qty: number;
  min_stock: number;
  allow_fraction: number;
  allow_negative_stock: number;
  featured: number;
  active: number;
  sell_online: number;
  sell_pdv: number;
  images_json?: string;
  weight_kg?: number;
  volume_m3?: number;
  ncm?: string;
  cfop?: string;
  csosn?: string;
}

export function AdminProducts({
  categories,
  brands,
  globalSearch,
}: {
  categories: Category[];
  brands: Brand[];
  globalSearch: string;
}) {
  const { hasRole } = useAuth();
  const canEdit = hasRole('proprietario', 'admin', 'gerente', 'estoquista');

  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminProductRow | null>(null);
  const [labelProd, setLabelProd] = useState<AdminProductRow | null>(null);
  const [labelNotice, setLabelNotice] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('nome;sku;unidade;custo;preco;estoque\nCimento Especial Teste;CIM-999;sc;25.00;38.90;50');
  const [importReport, setImportReport] = useState<{ imported: number; errors: Array<{ line: number; message: string }> } | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id || 1);
  const [brandId, setBrandId] = useState<number>(brands[0]?.id || 1);
  const [unit, setUnit] = useState('un');
  const [convFactor, setConvFactor] = useState('1');
  const [costReais, setCostReais] = useState('');
  const [priceReais, setPriceReais] = useState('');
  const [promoReais, setPromoReais] = useState('');
  const [stockQty, setStockQty] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [allowFraction, setAllowFraction] = useState(false);
  const [allowNegative, setAllowNegative] = useState(false);
  const [sellOnline, setSellOnline] = useState(true);
  const [sellPdv, setSellPdv] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [extraImages, setExtraImages] = useState('');
  const [weightKg, setWeightKg] = useState('1');
  const [volumeM3, setVolumeM3] = useState('0');
  const [ncm, setNcm] = useState('68109900');
  const [cfop, setCfop] = useState('5102');
  const [csosn, setCsosn] = useState('102');
  const [description, setDescription] = useState('');
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const defaultPhotoForCategory = (catId: number) => {
    const slug = categories.find((c) => c.id === catId)?.slug || 'cimento-argamassas';
    return PHOTO_PRESETS.find((p) => p.slug === slug)?.url || PHOTO_PRESETS[2].url;
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams();
      if (globalSearch) sp.set('q', globalSearch);
      if (catFilter) sp.set('category_id', catFilter);
      const res = await apiFetch<{ products: AdminProductRow[] }>(`/api/admin/products?${sp.toString()}`);
      setProducts(res.products);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar produtos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [globalSearch, catFilter]);

  const openCreate = () => {
    const defaultCatId = categories[0]?.id || 1;
    setEditing(null);
    setName('');
    setSku('');
    setBarcode('');
    setCategoryId(defaultCatId);
    setBrandId(brands[0]?.id || 1);
    setUnit('un');
    setConvFactor('1');
    setCostReais('');
    setPriceReais('');
    setPromoReais('');
    setStockQty('0');
    setMinStock('5');
    setAllowFraction(false);
    setAllowNegative(false);
    setSellOnline(true);
    setSellPdv(true);
    setImageUrl(defaultPhotoForCategory(defaultCatId));
    setExtraImages('');
    setWeightKg('1');
    setVolumeM3('0');
    setNcm('68109900');
    setCfop('5102');
    setCsosn('102');
    setDescription('');
    setFormErr('');
    setModalOpen(true);
  };

  const openEdit = (p: AdminProductRow) => {
    let parsedImgs: string[] = [];
    try {
      parsedImgs = p.images_json ? JSON.parse(p.images_json) : [];
    } catch {
      parsedImgs = [];
    }
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setBarcode(p.barcode);
    setCategoryId(p.category_id);
    setBrandId(p.brand_id);
    setUnit(p.unit);
    setConvFactor(String(p.conversion_factor));
    setCostReais((p.cost_cents / 100).toFixed(2));
    setPriceReais((p.price_cents / 100).toFixed(2));
    setPromoReais(p.promo_price_cents ? (p.promo_price_cents / 100).toFixed(2) : '');
    setStockQty(String(p.stock_qty));
    setMinStock(String(p.min_stock));
    setAllowFraction(Boolean(p.allow_fraction));
    setAllowNegative(Boolean(p.allow_negative_stock));
    setSellOnline(Boolean(p.sell_online));
    setSellPdv(Boolean(p.sell_pdv));
    setImageUrl(parsedImgs[0] && !parsedImgs[0].startsWith('svg-cat:') ? parsedImgs[0] : defaultPhotoForCategory(p.category_id));
    setExtraImages(parsedImgs.slice(1).join(', '));
    setWeightKg(String(p.weight_kg ?? 1));
    setVolumeM3(String(p.volume_m3 ?? 0));
    setNcm(p.ncm || '68109900');
    setCfop(p.cfop || '5102');
    setCsosn(p.csosn || '102');
    setDescription(p.description || '');
    setFormErr('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    setSaving(true);
    try {
      const mainImg = imageUrl.trim() || defaultPhotoForCategory(categoryId);
      const extras = extraImages
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        name,
        sku,
        barcode,
        category_id: categoryId,
        brand_id: brandId,
        unit,
        conversion_factor: Number(convFactor) || 1,
        cost_cents: Math.round((Number(costReais.replace(',', '.')) || 0) * 100),
        price_cents: Math.round((Number(priceReais.replace(',', '.')) || 0) * 100),
        promo_price_cents: promoReais ? Math.round((Number(promoReais.replace(',', '.')) || 0) * 100) : null,
        stock_qty: Number(String(stockQty).replace(',', '.')) || 0,
        min_stock: Number(minStock) || 5,
        weight_kg: Number(String(weightKg).replace(',', '.')) || 1,
        volume_m3: Number(String(volumeM3).replace(',', '.')) || 0,
        ncm: ncm.trim() || '68109900',
        cfop: cfop.trim() || '5102',
        csosn: csosn.trim() || '102',
        allow_fraction: allowFraction,
        allow_negative_stock: allowNegative,
        sell_online: sellOnline,
        sell_pdv: sellPdv,
        images: [mainImg, ...extras].slice(0, 8),
        description,
      };
      if (editing) {
        await apiFetch(`/api/admin/products/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: AdminProductRow) => {
    await apiFetch(`/api/admin/products/${p.id}`, {
      method: 'PUT',
      body: JSON.stringify({ active: !p.active }),
    });
    load();
  };

  const handleDuplicate = async (id: number) => {
    await apiFetch(`/api/admin/products/${id}/duplicate`, { method: 'POST' });
    load();
  };

  const handleImportCsv = async () => {
    const lines = csvText.trim().split('\n').slice(1);
    const rows = lines.map((l) => {
      const [n, s, u, c, p, st] = l.split(';');
      return { name: n, sku: s, unit: u, cost: c, price: p, stock: st };
    });
    const res = await apiFetch<{ imported: number; errors: Array<{ line: number; message: string }> }>('/api/admin/products/import-csv', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
    setImportReport(res);
    load();
  };

  const costNum = Number(costReais.replace(',', '.')) || 0;
  const priceNum = Number(priceReais.replace(',', '.')) || 0;
  const calcMargin = priceNum > 0 ? (((priceNum - costNum) / priceNum) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Catálogo de Produtos</h1>
          <p className="text-xs text-[var(--cor-texto-suave)]">Preços, margem automática, etiquetas e sincronização Loja/PDV</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              exportToCSV(
                'produtos-deposito-construir',
                ['ID', 'SKU', 'Produto', 'Categoria', 'Unidade', 'Custo', 'Venda', 'Estoque', 'Status'],
                products.map((p) => [
                  p.id,
                  p.sku,
                  p.name,
                  p.category_name,
                  p.unit,
                  (p.cost_cents / 100).toFixed(2),
                  (p.price_cents / 100).toFixed(2),
                  p.stock_qty,
                  p.active ? 'Ativo' : 'Inativo',
                ])
              )
            }
            className="h-10 px-3.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] hover:bg-[var(--cor-fundo)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Exportar CSV
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setImportReport(null);
                  setImportOpen(true);
                }}
                className="h-10 px-3.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] hover:bg-[var(--cor-fundo)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" /> Importar Planilha
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="h-10 px-4 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Novo Produto
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-3 flex flex-wrap items-center gap-3">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs font-medium"
        >
          <option value="">Todas as Categorias</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <span className="text-xs text-[var(--cor-texto-suave)] tabular-nums ml-auto">{products.length} registros</span>
      </div>

      {loading ? (
        <SkeletonTable />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : products.length === 0 ? (
        <EmptyState title="Nenhum produto encontrado" description="Cadastre um novo produto ou limpe os filtros de busca." />
      ) : (
        <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)] text-[var(--cor-texto-suave)] uppercase">
                <th className="py-3 px-4">Produto / SKU</th>
                <th className="py-3 px-3">Categoria</th>
                <th className="py-3 px-3 text-right">Custo</th>
                <th className="py-3 px-3 text-right">Venda</th>
                <th className="py-3 px-3 text-right">Margem</th>
                <th className="py-3 px-3 text-right">Disp. / Res.</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cor-borda)]">
              {products.map((p) => {
                const margin = p.price_cents > 0 ? (((p.price_cents - p.cost_cents) / p.price_cents) * 100).toFixed(1) : '0';
                const avail = p.stock_qty - p.reserved_qty;
                return (
                  <tr key={p.id} className="hover:bg-[var(--cor-fundo)]/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--cor-texto)]">{p.name}</div>
                      <div className="text-[11px] text-[var(--cor-texto-suave)] font-mono-num">
                        {p.sku} · EAN {p.barcode} · {p.unit}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[var(--cor-texto-suave)]">{p.category_name}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatBRL(p.cost_cents)}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold">
                      {formatBRL(p.promo_price_cents || p.price_cents)}
                      {p.promo_price_cents && (
                        <div className="text-[10px] text-[var(--cor-primaria)]">Promo (de {formatBRL(p.price_cents)})</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">{margin}%</td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span className={avail <= p.min_stock ? 'text-[var(--cor-erro)] font-bold' : 'font-semibold'}>
                        {formatQtyBR(avail)} {p.unit}
                      </span>
                      {p.reserved_qty > 0 && <span className="text-[var(--cor-texto-suave)]"> ({formatQtyBR(p.reserved_qty)} res.)</span>}
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => handleToggleActive(p)}
                        className={`font-semibold cursor-pointer ${
                          p.active ? 'text-[var(--cor-sucesso)]' : 'text-[var(--cor-erro)]'
                        }`}
                      >
                        {p.active ? 'Ativo' : 'Inativo'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => setLabelProd(p)}
                        title="Imprimir Etiqueta Código de Barras"
                        className="p-1.5 rounded hover:bg-[var(--cor-fundo)] text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto)] cursor-pointer"
                      >
                        <Barcode className="w-4 h-4" />
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(p.id)}
                            title="Duplicar Produto"
                            className="p-1.5 rounded hover:bg-[var(--cor-fundo)] text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto)] cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Editar Produto"
                            className="p-1.5 rounded hover:bg-[var(--cor-fundo)] text-[var(--cor-primaria)] cursor-pointer"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Cadastro/Edição */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Editar: ${editing.name}` : 'Cadastrar Novo Produto'} maxWidth="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          {formErr && <div className="p-3 rounded bg-[var(--cor-erro)]/10 text-[var(--cor-erro)] font-medium">{formErr}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Nome do Produto *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
            </div>
            <div>
              <label className="block font-semibold mb-1">SKU *</label>
              <input required value={sku} onChange={(e) => setSku(e.target.value.toUpperCase())} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm uppercase" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Código de Barras (EAN)</label>
              <input value={barcode} onChange={(e) => setBarcode(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm font-mono-num" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Categoria *</label>
              <select
                value={categoryId}
                onChange={(e) => {
                  const nextCat = Number(e.target.value);
                  setCategoryId(nextCat);
                  if (!editing) {
                    setImageUrl(defaultPhotoForCategory(nextCat));
                  }
                }}
                className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              >
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Marca *</label>
              <select value={brandId} onChange={(e) => setBrandId(Number(e.target.value))} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm">
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Custo (R$)</label>
              <input value={costReais} onChange={(e) => setCostReais(e.target.value)} placeholder="25.00" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Venda (R$) · Margem {calcMargin}%</label>
              <input required value={priceReais} onChange={(e) => setPriceReais(e.target.value)} placeholder="38.90" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Promocional (R$)</label>
              <input value={promoReais} onChange={(e) => setPromoReais(e.target.value)} placeholder="Opcional" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Unidade</label>
              <select
                value={unit}
                onChange={(e) => {
                  const u = e.target.value;
                  setUnit(u);
                  if (['m³', 'mt', 'm²', 'kg', 'g', 't', 'L'].includes(u)) {
                    setAllowFraction(true);
                  }
                }}
                className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              >
                <option value="un">Unidade (un)</option>
                <option value="sc">Saco (sc)</option>
                <option value="cx">Caixa (cx)</option>
                <option value="pc">Pacote / Peça (pc)</option>
                <option value="mt">Metro Linear (mt)</option>
                <option value="m²">Metro Quadrado (m²)</option>
                <option value="m³">Metro Cúbico (m³)</option>
                <option value="kg">Quilograma (kg)</option>
                <option value="g">Grama (g)</option>
                <option value="t">Tonelada (t)</option>
                <option value="L">Litro (L)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Fator Conversão (m²)</label>
              <input value={convFactor} onChange={(e) => setConvFactor(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Estoque Mínimo</label>
              <input type="number" step="0.5" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            {!editing && (
              <div>
                <label className="block font-semibold mb-1">Estoque Inicial</label>
                <input type="number" step="0.5" value={stockQty} onChange={(e) => setStockQty(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
              </div>
            )}
            <div>
              <label className="block font-semibold mb-1">Peso Unit. (kg)</label>
              <input type="number" step="0.01" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Volume (m³)</label>
              <input type="number" step="0.01" value={volumeM3} onChange={(e) => setVolumeM3(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold mb-1">NCM Fiscal</label>
              <input value={ncm} onChange={(e) => setNcm(e.target.value)} placeholder="68109900" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm font-mono-num" />
            </div>
            <div>
              <label className="block font-semibold mb-1">CFOP</label>
              <input value={cfop} onChange={(e) => setCfop(e.target.value)} placeholder="5102" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm font-mono-num" />
            </div>
            <div>
              <label className="block font-semibold mb-1">CSOSN</label>
              <input value={csosn} onChange={(e) => setCsosn(e.target.value)} placeholder="102" className="w-full h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm font-mono-num" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-1">
            <div className="sm:col-span-9 space-y-2">
              <label className="block font-semibold">Foto Principal e Galeria de Imagens (URLs separadas por vírgula)</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={PHOTO_PRESETS.some((p) => p.url === imageUrl) ? imageUrl : ''}
                  onChange={(e) => {
                    if (e.target.value) setImageUrl(e.target.value);
                  }}
                  className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs bg-white"
                >
                  <option value="">Selecionar foto do catálogo...</option>
                  {PHOTO_PRESETS.map((p) => (
                    <option key={p.slug} value={p.url}>{p.label}</option>
                  ))}
                </select>
                <input
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="/src/assets/images/prod_..."
                  className="h-10 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs font-mono-num"
                />
              </div>
              <input
                value={extraImages}
                onChange={(e) => setExtraImages(e.target.value)}
                placeholder="Fotos extras (opcional, separadas por vírgula)"
                className="w-full h-9 px-3 rounded-[8px] border border-[var(--cor-borda)] text-xs font-mono-num"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <div className="w-24 h-18 rounded-[6px] overflow-hidden border border-[var(--cor-borda)] bg-[var(--cor-fundo)]">
                <ProductArtwork
                  categorySlug={categories.find((c) => c.id === categoryId)?.slug || 'geral'}
                  images={imageUrl ? [imageUrl] : []}
                  alt={name || 'Prévia'}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={allowFraction} onChange={(e) => setAllowFraction(e.target.checked)} className="accent-[var(--cor-primaria)]" />
              Permite fracionar (decimais ex.: 0,5 m³ / 1,5 mt)
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={allowNegative} onChange={(e) => setAllowNegative(e.target.checked)} className="accent-[var(--cor-primaria)]" />
              Permitir venda sem estoque
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={sellOnline} onChange={(e) => setSellOnline(e.target.checked)} className="accent-[var(--cor-primaria)]" />
              Vender na Loja Online
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={sellPdv} onChange={(e) => setSellPdv(e.target.checked)} className="accent-[var(--cor-primaria)]" />
              Vender no PDV
            </label>
          </div>

          <div>
            <label className="block font-semibold mb-1">Descrição</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-2.5 rounded-[8px] border border-[var(--cor-borda)] text-sm" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="h-10 px-6 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">
              {saving ? 'Salvando...' : 'Salvar Produto'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Etiqueta Código de Barras */}
      <Modal
        open={Boolean(labelProd)}
        onClose={() => {
          setLabelProd(null);
          setLabelNotice('');
        }}
        title="Etiqueta de Gôndola / Código de Barras"
        maxWidth="max-w-sm"
      >
        {labelProd && (() => {
          const buildLabelDoc = (p: AdminProductRow): PrintableDoc => ({
            filename: `etiqueta-${p.sku}.pdf`,
            title: `Etiqueta ${p.name}`,
            pageSize: 'label',
            lines: [
              { kind: 'subtitle', text: `DEPÓSITO CONSTRUIR · ${p.sku}`, align: 'center', muted: true },
              { kind: 'title', text: p.name, align: 'center' },
              { kind: 'spacer' },
              {
                kind: 'total',
                left: `Preço / ${p.unit}:`,
                right: formatBRL(p.promo_price_cents || p.price_cents),
                accent: 'primary',
              },
              { kind: 'barcode', text: p.barcode || p.sku },
            ],
          });

          return (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-[var(--cor-grafite)] p-4 rounded-[8px] text-center bg-white text-[var(--cor-texto)]">
                <div className="text-[10px] font-bold uppercase text-[var(--cor-texto-suave)]">Depósito Construir · {labelProd.sku}</div>
                <div className="text-sm font-bold my-1">{labelProd.name}</div>
                <div className="text-2xl font-bold text-[var(--cor-primaria)] tabular-nums my-2">
                  {formatBRL(labelProd.promo_price_cents || labelProd.price_cents)} <span className="text-xs text-[var(--cor-texto)]">/ {labelProd.unit}</span>
                </div>
                <div className="font-mono-num text-xs tracking-widest border-t border-[var(--cor-borda)] pt-2">
                  |||| ||| || |||| | ||| {labelProd.barcode}
                </div>
              </div>
              {labelNotice && (
                <div className="p-2.5 rounded-[8px] bg-[var(--cor-primaria-suave)] border border-[var(--cor-primaria)]/30 text-[11px] font-medium text-[var(--cor-texto)] no-print">
                  {labelNotice}
                </div>
              )}
              <div className="flex gap-2 no-print">
                <button
                  type="button"
                  onClick={() => {
                    const res = triggerPrint(buildLabelDoc(labelProd));
                    setLabelNotice(
                      res.method === 'pdf_fallback'
                        ? `Impressão direta bloqueada neste painel — baixamos "${res.filename}" pronto para imprimir.`
                        : ''
                    );
                  }}
                  className="flex-1 h-10 rounded-[8px] bg-[var(--cor-grafite)] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Imprimir Etiqueta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fname = downloadPrintPdf(buildLabelDoc(labelProd));
                    setLabelNotice(`Etiqueta "${fname}" baixada em PDF.`);
                  }}
                  className="h-10 px-3.5 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> PDF
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Importação em Massa CSV */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Importação em Massa de Produtos (CSV)" maxWidth="max-w-xl">
        <div className="space-y-3 text-xs">
          <p className="text-[var(--cor-texto-suave)]">
            Cole as linhas no formato <code className="bg-[var(--cor-fundo)] px-1 rounded">nome;sku;unidade;custo;preco;estoque</code>:
          </p>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 rounded-[8px] border border-[var(--cor-borda)] font-mono-num text-xs"
          />
          {importReport && (
            <div className="p-3 rounded-[6px] bg-[var(--cor-fundo)] space-y-1">
              <div className="font-bold text-[var(--cor-sucesso)]">{importReport.imported} produto(s) importado(s).</div>
              {importReport.errors.map((e) => (
                <div key={e.line} className="text-[var(--cor-erro)]">
                  Linha {e.line}: {e.message}
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setImportOpen(false)} className="h-10 px-4 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] font-semibold cursor-pointer">
              Fechar
            </button>
            <button type="button" onClick={handleImportCsv} className="h-10 px-5 rounded-[8px] bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer">
              Validar e Importar
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
