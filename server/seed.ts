import bcrypt from 'bcryptjs';
import { db } from './db.ts';

const PRODUCT_PHOTO_BY_CATEGORY: Record<string, string> = {
  'cimento-argamassas': '/src/assets/images/prod_cimento_argamassa_1795455643951.jpg',
  'pisos-revestimentos': '/src/assets/images/prod_porcelanato_piso_1795455644176.jpg',
  'tintas-acabamentos': '/src/assets/images/prod_tinta_balde_1795455645280.jpg',
  'ferramentas-eletricas': '/src/assets/images/prod_ferramenta_eletrica_1795455645030.jpg',
  'ferramentas-manuais': '/src/assets/images/prod_ferramenta_manual_1795455645124.jpg',
  hidraulica: '/src/assets/images/prod_tubos_hidraulica_1795455645114.jpg',
  eletrica: '/src/assets/images/prod_cabo_eletrico_1795455645103.jpg',
  'ferragens-fixacao': '/src/assets/images/prod_ferragens_fixacao_1795455644990.jpg',
  'telhas-coberturas': '/src/assets/images/prod_telha_cobertura_1795455644876.jpg',
  'loucas-metais': '/src/assets/images/prod_loucas_metais_1795455645165.jpg',
  'madeiras-esquadrias': '/src/assets/images/prod_madeira_esquadria_1795455644838.jpg',
  'seguranca-epi': '/src/assets/images/prod_epi_seguranca_1795455648448.jpg',
};

function resolveProductPhoto(categorySlug: string, sku: string): string {
  const upperSku = sku.toUpperCase();
  if (upperSku.startsWith('ARE-')) return '/src/assets/images/prod_areia_construcao_1795455645268.jpg';
  if (upperSku.startsWith('PED-')) return '/src/assets/images/prod_pedra_brita_1795455645527.jpg';
  return PRODUCT_PHOTO_BY_CATEGORY[categorySlug] || '/src/assets/images/prod_cimento_argamassa_1795455643951.jpg';
}

interface SeedProduct {
  name: string;
  sku: string;
  barcode: string;
  cat: string;
  brand: string;
  unit: string;
  conv?: number;
  convLabel?: string;
  cost: number;
  price: number;
  promo?: number;
  weight: number;
  stock: number;
  minStock?: number;
  frac?: boolean;
  featured?: boolean;
  isNew?: boolean;
  desc: string;
  specs: Record<string, string>;
}

const BULK_AGGREGATE_PRODUCTS: SeedProduct[] = [
  {
    name: 'Areia Lavada Média (Metro Cúbico)',
    sku: 'ARE-0001',
    barcode: '7891000090015',
    cat: 'cimento-argamassas',
    brand: 'votorantim',
    unit: 'm³',
    conv: 1,
    convLabel: 'Venda fracionada a partir de 0,5 m³ · Escolha quantos m³ precisa',
    cost: 8500,
    price: 13990,
    promo: 12490,
    weight: 1500,
    stock: 150,
    minStock: 15,
    frac: true,
    featured: true,
    isNew: true,
    desc: 'Areia média lavada de rio, livre de impurezas e torrões. Vendida por metro cúbico (m³) com seleção livre da quantidade desejada (ex.: 0,5 m³, 1,5 m³, 3 m³).',
    specs: { Unidade: 'Metro Cúbico (m³)', 'Venda mínima': '0,5 m³', Aplicação: 'Reboco, assentamento e concreto', Densidade: '~1.500 kg/m³' },
  },
  {
    name: 'Areia Fina Lavada para Acabamento (Metro Cúbico)',
    sku: 'ARE-0002',
    barcode: '7891000090022',
    cat: 'cimento-argamassas',
    brand: 'votorantim',
    unit: 'm³',
    conv: 1,
    convLabel: 'Venda fracionada a partir de 0,5 m³',
    cost: 9200,
    price: 14990,
    weight: 1450,
    stock: 110,
    minStock: 12,
    frac: true,
    isNew: true,
    desc: 'Granulometria fina selecionada para reboco liso, massa fina e assentamento delicado. Escolha exatamente quantos metros cúbicos deseja.',
    specs: { Unidade: 'Metro Cúbico (m³)', 'Venda mínima': '0,5 m³', Aplicação: 'Reboco fino e acabamento liso' },
  },
  {
    name: 'Areia Grossa para Concreto e Contrapiso (Metro Cúbico)',
    sku: 'ARE-0003',
    barcode: '7891000090039',
    cat: 'cimento-argamassas',
    brand: 'votorantim',
    unit: 'm³',
    conv: 1,
    convLabel: 'Venda fracionada a partir de 0,5 m³',
    cost: 8900,
    price: 14490,
    weight: 1550,
    stock: 130,
    minStock: 15,
    frac: true,
    desc: 'Alta resistência mecânica ideal para concreto estrutural, fundações, lajes, vigas e contrapisos. Venda sob medida por m³.',
    specs: { Unidade: 'Metro Cúbico (m³)', 'Venda mínima': '0,5 m³', Aplicação: 'Concreto estrutural e contrapiso' },
  },
  {
    name: 'Pedra Brita Nº 1 para Concreto (Metro Cúbico)',
    sku: 'PED-0001',
    barcode: '7891000091012',
    cat: 'cimento-argamassas',
    brand: 'votorantim',
    unit: 'm³',
    conv: 1,
    convLabel: 'Venda fracionada a partir de 0,5 m³ · Escolha quantos m³ precisa',
    cost: 9800,
    price: 15990,
    promo: 14490,
    weight: 1480,
    stock: 160,
    minStock: 20,
    frac: true,
    featured: true,
    isNew: true,
    desc: 'Brita nº 1 (9,5 a 19 mm) de granito britado lavado para fabricação de concreto em colunas, vigas, lajes, sapatas e pisos.',
    specs: { Unidade: 'Metro Cúbico (m³)', Granulometria: '9,5 a 19 mm (Brita 1)', 'Venda mínima': '0,5 m³', Aplicação: 'Concreto armado e fundações' },
  },
  {
    name: 'Pedra Brita Nº 0 / Pedrisco (Metro Cúbico)',
    sku: 'PED-0002',
    barcode: '7891000091029',
    cat: 'cimento-argamassas',
    brand: 'votorantim',
    unit: 'm³',
    conv: 1,
    convLabel: 'Venda fracionada a partir de 0,5 m³',
    cost: 10200,
    price: 16490,
    weight: 1460,
    stock: 120,
    minStock: 15,
    frac: true,
    isNew: true,
    desc: 'Pedrisco fino (4,8 a 9,5 mm) ideal para concreto de lajes treliçadas, blocos pré-moldados, calçadas, pisos intertravados e drenagem.',
    specs: { Unidade: 'Metro Cúbico (m³)', Granulometria: '4,8 a 9,5 mm (Pedrisco)', 'Venda mínima': '0,5 m³', Aplicação: 'Pré-moldados, lajes e drenagem' },
  },
];

export function runSeeds(): void {
  db.prepare("UPDATE banners SET image_url = ? WHERE image_url LIKE '%Placa_CONSTRUIR%'").run(
    '/src/assets/images/hero_brand_showcase_1795455254099.jpg'
  );

  // Migração idempotente para bases existentes: categoria Areia/Pedra, novos agregados em m³ e fotos reais dos produtos
  db.prepare("UPDATE categories SET name = 'Cimento, Areia e Pedra' WHERE slug = 'cimento-argamassas'").run();

  const catRow = db.prepare("SELECT id FROM categories WHERE slug = 'cimento-argamassas'").get() as { id: number } | undefined;
  const brandRow = db.prepare("SELECT id FROM brands WHERE slug = 'votorantim'").get() as { id: number } | undefined;
  if (catRow && brandRow) {
    const insertAgg = db.prepare(`
      INSERT OR IGNORE INTO products (
        name, sku, barcode, category_id, brand_id, description, specs_json, images_json,
        unit, conversion_factor, conversion_label, cost_cents, price_cents, promo_price_cents,
        promo_start, promo_end, weight_kg, stock_qty, reserved_qty, min_stock,
        allow_fraction, allow_negative_stock, featured, is_new, active, sell_online, sell_pdv, sales_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, 0, ?, ?, 1, 1, 1, 18)
    `);
    const pStart = new Date(Date.now() - 7 * 86400000).toISOString();
    const pEnd = new Date(Date.now() + 30 * 86400000).toISOString();
    for (const p of BULK_AGGREGATE_PRODUCTS) {
      insertAgg.run(
        p.name,
        p.sku,
        p.barcode,
        catRow.id,
        brandRow.id,
        p.desc,
        JSON.stringify(p.specs),
        JSON.stringify([resolveProductPhoto(p.cat, p.sku)]),
        p.unit,
        p.conv || 1,
        p.convLabel || '',
        p.cost,
        p.price,
        p.promo || null,
        p.promo ? pStart : null,
        p.promo ? pEnd : null,
        p.weight,
        p.stock,
        p.minStock || 10,
        p.featured ? 1 : 0,
        p.isNew ? 1 : 0
      );
    }
  }

  const existingProds = db
    .prepare(
      `SELECT p.id, p.sku, p.images_json, c.slug as category_slug
       FROM products p JOIN categories c ON c.id = p.category_id`
    )
    .all() as Array<{ id: number; sku: string; images_json: string; category_slug: string }>;
  const updateImgStmt = db.prepare('UPDATE products SET images_json = ? WHERE id = ?');
  for (const pr of existingProds) {
    if (!pr.images_json || pr.images_json === '[]' || pr.images_json.includes('svg-cat:')) {
      updateImgStmt.run(JSON.stringify([resolveProductPhoto(pr.category_slug, pr.sku)]), pr.id);
    }
  }

  const existingUsers = db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number };
  if (existingUsers.c > 0) return;

  const seedTx = db.transaction(() => {
    // 1. Usuários de teste (todos com hash bcrypt)
    const usersData = [
      { name: 'Carlos Eduardo Silva', email: 'admin@depositoconstruir.com.br', pass: 'Admin@123', role: 'admin' },
      { name: 'Mariana Oliveira', email: 'gerente@depositoconstruir.com.br', pass: 'Gerente@123', role: 'gerente' },
      { name: 'Rafael Mendes', email: 'vendedor@depositoconstruir.com.br', pass: 'Vendedor@123', role: 'vendedor' },
      { name: 'Juliana Costa', email: 'caixa@depositoconstruir.com.br', pass: 'Caixa@123', role: 'caixa' },
      { name: 'Anderson Pereira', email: 'estoquista@depositoconstruir.com.br', pass: 'Estoque@123', role: 'estoquista' },
      { name: 'João Pedro Ferreira', email: 'cliente@exemplo.com.br', pass: 'Cliente@123', role: 'cliente' },
    ];

    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)'
    );
    const userIds: Record<string, number> = {};
    for (const u of usersData) {
      const hash = bcrypt.hashSync(u.pass, 10);
      const res = insertUser.run(u.name, u.email, hash, u.role);
      userIds[u.role] = Number(res.lastInsertRowid);
    }

    // 2. Configurações da empresa
    const defaultSettings: Record<string, unknown> = {
      company: {
        name: 'Depósito Construir',
        slogan: 'Da fundação ao acabamento',
        headline: 'SUA OBRA, nossa solução.',
        cnpj: '12.345.678/0001-90',
        ie: '110.220.330.440',
        phone: '(11) 4002-8922',
        whatsapp: '5511912848698',
        email: 'contato@depositoconstruir.com.br',
        address: 'Av. Brasil, 1450 — Distrito Industrial, São Paulo - SP, CEP 01000-000',
        hours: 'Seg a Sex: 07h30 às 18h30 | Sáb: 08h00 às 14h00',
      },
      topbar_notice: 'Frete grátis em compras acima de R$ 499,00 para toda a região · Retire na loja em até 2 horas',
      free_shipping_min_cents: 49900,
      default_waste_percent: 10,
      max_installments: 10,
      min_installment_cents: 5000,
      pix_discount_percent: 5,
      order_expiry_minutes: 60,
      overdue_block_days: 15,
      discount_limits: {
        vendedor: 5,
        caixa: 5,
        gerente: 20,
        admin: 50,
      },
      payment_gateway: {
        mode: 'sandbox',
        provider: 'Mercado Pago / PIX Direto',
        pix_enabled: true,
        card_enabled: true,
        boleto_enabled: true,
        pickup_pay_enabled: true,
      },
    };
    const insertSetting = db.prepare('INSERT INTO settings (key, value_json) VALUES (?, ?)');
    for (const [k, v] of Object.entries(defaultSettings)) {
      insertSetting.run(k, JSON.stringify(v));
    }

    // 3. 12 Categorias
    const categoriesData = [
      { name: 'Cimento, Areia e Pedra', slug: 'cimento-argamassas', icon: 'Layers', order: 1 },
      { name: 'Pisos e Revestimentos', slug: 'pisos-revestimentos', icon: 'Grid', order: 2 },
      { name: 'Tintas e Acabamentos', slug: 'tintas-acabamentos', icon: 'Paintbrush', order: 3 },
      { name: 'Ferramentas Elétricas', slug: 'ferramentas-eletricas', icon: 'Drill', order: 4 },
      { name: 'Ferramentas Manuais', slug: 'ferramentas-manuais', icon: 'Hammer', order: 5 },
      { name: 'Hidráulica', slug: 'hidraulica', icon: 'Droplets', order: 6 },
      { name: 'Elétrica', slug: 'eletrica', icon: 'Zap', order: 7 },
      { name: 'Ferragens e Fixação', slug: 'ferragens-fixacao', icon: 'Wrench', order: 8 },
      { name: 'Telhas e Coberturas', slug: 'telhas-coberturas', icon: 'Home', order: 9 },
      { name: 'Louças e Metais', slug: 'loucas-metais', icon: 'Bath', order: 10 },
      { name: 'Madeiras e Esquadrias', slug: 'madeiras-esquadrias', icon: 'DoorOpen', order: 11 },
      { name: 'Segurança e EPI', slug: 'seguranca-epi', icon: 'HardHat', order: 12 },
    ];
    const insertCat = db.prepare('INSERT INTO categories (name, slug, icon, sort_order, active) VALUES (?, ?, ?, ?, 1)');
    const catIds: Record<string, number> = {};
    for (const c of categoriesData) {
      const r = insertCat.run(c.name, c.slug, c.icon, c.order);
      catIds[c.slug] = Number(r.lastInsertRowid);
    }

    // 4. 10 Marcas
    const brandsData = [
      { name: 'Votorantim', slug: 'votorantim' },
      { name: 'Quartzolit', slug: 'quartzolit' },
      { name: 'Suvinil', slug: 'suvinil' },
      { name: 'Bosch', slug: 'bosch' },
      { name: 'Makita', slug: 'makita' },
      { name: 'Tigre', slug: 'tigre' },
      { name: 'Lorenzetti', slug: 'lorenzetti' },
      { name: 'Deca', slug: 'deca' },
      { name: 'Tramontina', slug: 'tramontina' },
      { name: 'Schneider', slug: 'schneider' },
      { name: 'Portinari', slug: 'portinari' },
      { name: 'Brasilit', slug: 'brasilit' },
    ];
    const insertBrand = db.prepare('INSERT INTO brands (name, slug, active) VALUES (?, ?, 1)');
    const brandIds: Record<string, number> = {};
    for (const b of brandsData) {
      const r = insertBrand.run(b.name, b.slug);
      brandIds[b.slug] = Number(r.lastInsertRowid);
    }

    // 5. Produtos realistas do catálogo + agregados por metro cúbico
    const productsList: SeedProduct[] = [
      // Cimento e Argamassas (6)
      {
        name: 'Cimento CP-II-E-32 Todas as Obras 50kg',
        sku: 'CIM-5001',
        barcode: '7891000050011',
        cat: 'cimento-argamassas',
        brand: 'votorantim',
        unit: 'sc',
        cost: 2650,
        price: 3690,
        promo: 3390,
        weight: 50,
        stock: 340,
        minStock: 60,
        featured: true,
        desc: 'Cimento Portland composto indicado para fundações, lajes, vigas, pilares, rebocos e contrapisos.',
        specs: { Peso: '50 kg', Norma: 'NBR 16697', Secagem: 'Padrão', Rendimento: 'Até 0,25 m³ por saco' },
      },
      {
        name: 'Cimento CP-V ARI Alta Resistência Inicial 50kg',
        sku: 'CIM-5002',
        barcode: '7891000050028',
        cat: 'cimento-argamassas',
        brand: 'votorantim',
        unit: 'sc',
        cost: 2990,
        price: 4190,
        weight: 50,
        stock: 120,
        minStock: 30,
        desc: 'Ideal para pré-moldados, blocos estruturais e concretagem com desforma rápida.',
        specs: { Peso: '50 kg', Norma: 'CP-V ARI', Aplicação: 'Estrutural' },
      },
      {
        name: 'Argamassa Colante AC-III Flexível Cinza 20kg',
        sku: 'ARG-2001',
        barcode: '7891000020014',
        cat: 'cimento-argamassas',
        brand: 'quartzolit',
        unit: 'sc',
        conv: 4,
        convLabel: '1 saco rende até 4,0 m²',
        cost: 2450,
        price: 3790,
        promo: 3290,
        weight: 20,
        stock: 185,
        minStock: 40,
        featured: true,
        desc: 'Argamassa de alta aderência e flexibilidade para porcelanatos internos, externos, fachadas e piscinas.',
        specs: { Peso: '20 kg', Classificação: 'AC-III NBR 14081', Consumo: '5 kg/m²', Cor: 'Cinza' },
      },
      {
        name: 'Argamassa Colante AC-II Uso Externo 20kg',
        sku: 'ARG-2002',
        barcode: '7891000020021',
        cat: 'cimento-argamassas',
        brand: 'quartzolit',
        unit: 'sc',
        conv: 4,
        convLabel: '1 saco rende até 4,0 m²',
        cost: 1680,
        price: 2590,
        weight: 20,
        stock: 210,
        minStock: 35,
        desc: 'Para assentamento de cerâmicas em pisos e paredes internos e externos.',
        specs: { Peso: '20 kg', Classificação: 'AC-II', Consumo: '4,5 kg/m²' },
      },
      {
        name: 'Rejunte Acrílico Impermeável Cinza Platina 1kg',
        sku: 'REJ-1001',
        barcode: '7891000010015',
        cat: 'cimento-argamassas',
        brand: 'quartzolit',
        unit: 'un',
        conv: 3,
        convLabel: '1 pote rende até 3,0 m²',
        cost: 1120,
        price: 1890,
        weight: 1,
        stock: 95,
        minStock: 20,
        desc: 'Rejunte pronto para uso com acabamento liso, antimofo e alta resistência à água.',
        specs: { Peso: '1 kg', Juntas: '1 a 4 mm', Cor: 'Cinza Platina' },
      },
      {
        name: 'Cal Hidratada CH-III Especial 20kg',
        sku: 'CAL-2003',
        barcode: '7891000020038',
        cat: 'cimento-argamassas',
        brand: 'votorantim',
        unit: 'sc',
        cost: 1150,
        price: 1790,
        weight: 20,
        stock: 150,
        minStock: 25,
        desc: 'Liga e plasticidade superior para argamassas de assentamento e reboco.',
        specs: { Peso: '20 kg', Tipo: 'CH-III' },
      },

      // Pisos e Revestimentos (6)
      {
        name: 'Porcelanato Acetinado Concreto Urbano 60x60cm',
        sku: 'PIS-6001',
        barcode: '7892000060018',
        cat: 'pisos-revestimentos',
        brand: 'portinari',
        unit: 'cx',
        conv: 2.16,
        convLabel: 'Caixa com 2,16 m² (6 peças)',
        cost: 8900,
        price: 13990,
        promo: 11990,
        weight: 38,
        stock: 140,
        minStock: 25,
        featured: true,
        desc: 'Porcelanato retificado de alto tráfego com borda reta (junta 1,5mm) e acabamento acetinado.',
        specs: { Dimensão: '60x60 cm', Acabamento: 'Acetinado Retificado', 'Área/Caixa': '2,16 m²', PEI: '5 - Alto Tráfego' },
      },
      {
        name: 'Porcelanato Polido Mármore Carrara 84x84cm',
        sku: 'PIS-8402',
        barcode: '7892000084021',
        cat: 'pisos-revestimentos',
        brand: 'portinari',
        unit: 'cx',
        conv: 2.12,
        convLabel: 'Caixa com 2,12 m² (3 peças)',
        cost: 13200,
        price: 19990,
        promo: 17490,
        weight: 42,
        stock: 72,
        minStock: 15,
        featured: true,
        isNew: true,
        desc: 'Elegância marmorizada com brilho espelhado para salas, suítes e halls.',
        specs: { Dimensão: '84x84 cm', Acabamento: 'Polido Retificado', 'Área/Caixa': '2,12 m²', Absorção: '< 0,5%' },
      },
      {
        name: 'Piso Cerâmico Amadeirado Carvalho 57x57cm',
        sku: 'PIS-5703',
        barcode: '7892000057032',
        cat: 'pisos-revestimentos',
        brand: 'portinari',
        unit: 'cx',
        conv: 2.30,
        convLabel: 'Caixa com 2,30 m² (7 peças)',
        cost: 4900,
        price: 7890,
        weight: 32,
        stock: 110,
        minStock: 20,
        desc: 'Textura natural amadeirada com resistência para áreas internas e varandas cobertas.',
        specs: { Dimensão: '57x57 cm', Acabamento: 'Granilhado Leve', 'Área/Caixa': '2,30 m²', PEI: '4' },
      },
      {
        name: 'Revestimento Subway Tile Branco Brilho 10x20cm',
        sku: 'REV-1020',
        barcode: '7892000010204',
        cat: 'pisos-revestimentos',
        brand: 'portinari',
        unit: 'cx',
        conv: 1.00,
        convLabel: 'Caixa com 1,00 m² (50 peças)',
        cost: 4200,
        price: 6890,
        weight: 14,
        stock: 88,
        minStock: 15,
        isNew: true,
        desc: 'Azulejo bisotado estilo metrô ideal para cozinhas, banheiros e áreas gourmet.',
        specs: { Dimensão: '10x20 cm', Acabamento: 'Brilho Bisotado', 'Área/Caixa': '1,00 m²' },
      },
      {
        name: 'Porcelanato Externo Antiderrapante Pedra Basalto 60x60cm',
        sku: 'PIS-6005',
        barcode: '7892000060056',
        cat: 'pisos-revestimentos',
        brand: 'portinari',
        unit: 'cx',
        conv: 2.16,
        convLabel: 'Caixa com 2,16 m²',
        cost: 8400,
        price: 12990,
        weight: 39,
        stock: 64,
        minStock: 15,
        desc: 'Superfície aderente indicada para rampas, garagens, calçadas e bordas de piscina.',
        specs: { Dimensão: '60x60 cm', Coeficiente: 'EXT Antiderrapante', 'Área/Caixa': '2,16 m²' },
      },
      {
        name: 'Rodapé Poliestireno Branco 10cm Barra 2,40m',
        sku: 'ROD-1024',
        barcode: '7892000010242',
        cat: 'pisos-revestimentos',
        brand: 'portinari',
        unit: 'un',
        conv: 2.4,
        convLabel: 'Barra de 2,40 metros lineares',
        cost: 2400,
        price: 3990,
        weight: 1.8,
        stock: 130,
        minStock: 25,
        desc: 'Resistente à umidade e cupins, pronto para instalar com cola ou fita dupla face.',
        specs: { Altura: '10 cm', Comprimento: '2,40 m', Material: 'Poliestireno reciclado' },
      },

      // Tintas e Acabamentos (6)
      {
        name: 'Tinta Acrílica Fosca Toque de Seda Branco Neve 18L',
        sku: 'TIN-1801',
        barcode: '7893000018015',
        cat: 'tintas-acabamentos',
        brand: 'suvinil',
        unit: 'gl',
        conv: 110,
        convLabel: 'Lata 18L rende até 110 m² acabados',
        cost: 29500,
        price: 42990,
        promo: 37990,
        weight: 24,
        stock: 46,
        minStock: 10,
        featured: true,
        desc: 'Tinta acrílica premium lavável, sem cheiro em 3 horas e alta cobertura para interior e exterior.',
        specs: { Volume: '18 Litros', Acabamento: 'Fosco Completo', Rendimento: 'Até 110 m²/demão', Secagem: '2h ao toque' },
      },
      {
        name: 'Tinta Acrílica Semibrilho Cinza Elefante 3,6L',
        sku: 'TIN-0362',
        barcode: '7893000003622',
        cat: 'tintas-acabamentos',
        brand: 'suvinil',
        unit: 'gl',
        conv: 22,
        convLabel: 'Galão 3,6L rende até 22 m² acabados',
        cost: 8900,
        price: 13490,
        weight: 4.8,
        stock: 52,
        minStock: 12,
        desc: 'Brilho suave que facilita a limpeza de corredores, quartos infantis e fachadas.',
        specs: { Volume: '3,6 Litros', Cor: 'Cinza Elefante', Acabamento: 'Semibrilho' },
      },
      {
        name: 'Massa Corrida PVA Interior Balde 25kg',
        sku: 'MAS-2501',
        barcode: '7893000025013',
        cat: 'tintas-acabamentos',
        brand: 'suvinil',
        unit: 'un',
        conv: 35,
        convLabel: 'Balde 25kg rende até 35 m²',
        cost: 4900,
        price: 7990,
        promo: 6990,
        weight: 25,
        stock: 80,
        minStock: 15,
        desc: 'Fácil de aplicar e lixar para nivelamento de superfícies internas secas.',
        specs: { Peso: '25 kg', Base: 'PVA Interior' },
      },
      {
        name: 'Selador Acrílico Pigmentado Branco 18L',
        sku: 'SEL-1804',
        barcode: '7893000018046',
        cat: 'tintas-acabamentos',
        brand: 'suvinil',
        unit: 'gl',
        conv: 95,
        convLabel: 'Lata 18L rende até 95 m²',
        cost: 11200,
        price: 16990,
        weight: 22,
        stock: 34,
        minStock: 8,
        desc: 'Uniformiza a absorção do reboco novo, economizando na tinta de acabamento.',
        specs: { Volume: '18 Litros', Aplicação: 'Reboco e concreto novos' },
      },
      {
        name: 'Impermeabilizante Acrílico Manta Líquida Branca 12kg',
        sku: 'IMP-1205',
        barcode: '7893000012051',
        cat: 'tintas-acabamentos',
        brand: 'quartzolit',
        unit: 'un',
        conv: 12,
        convLabel: 'Balde 12kg rende até 12 m²',
        cost: 14500,
        price: 21990,
        weight: 12,
        stock: 28,
        minStock: 6,
        isNew: true,
        desc: 'Proteção flexível contra chuvas e raios UV para lajes, telhados e marquises.',
        specs: { Peso: '12 kg', Elasticidade: 'Alta', Cor: 'Branca (reduz calor)' },
      },
      {
        name: 'Rolo de Lã Antigota 23cm + Suporte Metálico',
        sku: 'ROL-0231',
        barcode: '7893000002311',
        cat: 'tintas-acabamentos',
        brand: 'tramontina',
        unit: 'un',
        cost: 1650,
        price: 2890,
        weight: 0.4,
        stock: 115,
        minStock: 20,
        desc: 'Acabamento uniforme sem respingos para tintas látex, acrílica e esmalte.',
        specs: { Largura: '23 cm', Pelo: '9 mm microfibra' },
      },

      // Ferramentas Elétricas (5)
      {
        name: 'Furadeira de Impacto Bosch GSB 13 RE 750W 220V',
        sku: 'FER-7501',
        barcode: '7894000075011',
        cat: 'ferramentas-eletricas',
        brand: 'bosch',
        unit: 'un',
        cost: 31500,
        price: 46990,
        promo: 41990,
        weight: 2.1,
        stock: 22,
        minStock: 5,
        featured: true,
        desc: 'Potência profissional de 750W com mandril metálico 1/2" e velocidade variável reversível.',
        specs: { Potência: '750 W', Tensão: '220 V', Mandril: '13 mm (1/2")', Peso: '1,8 kg' },
      },
      {
        name: 'Parafusadeira/Furadeira a Bateria 12V Li-Ion com Maleta',
        sku: 'FER-1202',
        barcode: '7894000012023',
        cat: 'ferramentas-eletricas',
        brand: 'makita',
        unit: 'un',
        cost: 42000,
        price: 59990,
        promo: 54990,
        weight: 2.4,
        stock: 18,
        minStock: 4,
        featured: true,
        isNew: true,
        desc: 'Acompanha 2 baterias 12V, carregador bivolt, bits e maleta rígida reforçada.',
        specs: { Bateria: '12V 2.0Ah Li-Ion', Torque: '30 Nm', Velocidades: '2 mecânicas' },
      },
      {
        name: 'Esmerilhadeira Angular 4.1/2" 850W 220V',
        sku: 'FER-8503',
        barcode: '7894000085034',
        cat: 'ferramentas-eletricas',
        brand: 'makita',
        unit: 'un',
        cost: 26500,
        price: 38990,
        weight: 2.2,
        stock: 25,
        minStock: 5,
        desc: 'Compacta e robusta para corte e desbaste em metais, alvenaria e serralheria.',
        specs: { Disco: '115 mm (4.1/2")', Potência: '850 W', Rotação: '11.000 rpm' },
      },
      {
        name: 'Serra Mármore Makita 4100NH3Z 1300W 220V',
        sku: 'FER-1304',
        barcode: '7894000013044',
        cat: 'ferramentas-eletricas',
        brand: 'makita',
        unit: 'un',
        cost: 34900,
        price: 49990,
        weight: 3.1,
        stock: 14,
        minStock: 4,
        desc: 'Alta performance no corte de porcelanatos, mármores, granitos e telhas.',
        specs: { Potência: '1.300 W', Disco: '110 mm', 'Corte 90°': '32,5 mm' },
      },
      {
        name: 'Martelete Perfurador Rompedor SDS-Plus 800W 220V',
        sku: 'FER-8005',
        barcode: '7894000080053',
        cat: 'ferramentas-eletricas',
        brand: 'bosch',
        unit: 'un',
        cost: 59000,
        price: 84990,
        weight: 4.5,
        stock: 9,
        minStock: 3,
        desc: '3 funções: perfuração com/sem impacto e rompimento leve em concreto armado.',
        specs: { Energia: '2,7 Joules', Encaixe: 'SDS-Plus', Potência: '800 W' },
      },

      // Ferramentas Manuais (5)
      {
        name: 'Martelo Unha Forjado Cabo Fibra 27mm',
        sku: 'MAN-2701',
        barcode: '7895000027014',
        cat: 'ferramentas-manuais',
        brand: 'tramontina',
        unit: 'un',
        cost: 2900,
        price: 4990,
        weight: 0.7,
        stock: 60,
        minStock: 10,
        desc: 'Cabeça em aço carbono temperado e cabo anatômico em fibra de vidro antivibração.',
        specs: { Diâmetro: '27 mm', Cabo: 'Fibra emborrachada' },
      },
      {
        name: 'Trena Profissional Emborrachada 5 Metros x 25mm',
        sku: 'MAN-0502',
        barcode: '7895000005029',
        cat: 'ferramentas-manuais',
        brand: 'tramontina',
        unit: 'un',
        cost: 1600,
        price: 2990,
        weight: 0.25,
        stock: 110,
        minStock: 20,
        desc: 'Fita larga com revestimento em nylon, trava dupla e ponta magnética.',
        specs: { Comprimento: '5 m', Largura: '25 mm', Classe: 'II' },
      },
      {
        name: 'Nível de Alumínio Magnético 60cm 3 Bolhas',
        sku: 'MAN-0603',
        barcode: '7895000006033',
        cat: 'ferramentas-manuais',
        brand: 'tramontina',
        unit: 'un',
        cost: 3400,
        price: 5890,
        weight: 0.55,
        stock: 38,
        minStock: 8,
        desc: 'Leituras 0°, 45° e 90° de alta precisão com base imantada.',
        specs: { Tamanho: '60 cm', Material: 'Alumínio reforçado' },
      },
      {
        name: 'Colher de Pedreiro Canto Oval 9" Aço Especial',
        sku: 'MAN-0904',
        barcode: '7895000009041',
        cat: 'ferramentas-manuais',
        brand: 'tramontina',
        unit: 'un',
        cost: 1850,
        price: 3490,
        weight: 0.4,
        stock: 75,
        minStock: 15,
        desc: 'Lâmina soldada de alta resistência e cabo de madeira envernizado.',
        specs: { Tamanho: '9 polegadas', Formato: 'Canto Oval' },
      },
      {
        name: 'Jogo de Chaves Combinadas 6 a 22mm 12 Peças',
        sku: 'MAN-1205',
        barcode: '7895000012058',
        cat: 'ferramentas-manuais',
        brand: 'tramontina',
        unit: 'un',
        cost: 9500,
        price: 15990,
        promo: 13990,
        weight: 1.9,
        stock: 28,
        minStock: 6,
        desc: 'Aço cromo-vanádio com suporte organizador para oficina e manutenção.',
        specs: { Peças: '12 unidades', Medidas: '6 a 22 mm', Material: 'Cr-V' },
      },

      // Hidráulica (6)
      {
        name: 'Tubo PVC Soldável Marrom 25mm Barra 6 Metros',
        sku: 'HID-2501',
        barcode: '7896000025019',
        cat: 'hidraulica',
        brand: 'tigre',
        unit: 'un',
        cost: 1750,
        price: 2790,
        weight: 1.6,
        stock: 220,
        minStock: 40,
        desc: 'Tubulação para água fria predial e residencial com encaixe soldável padrão NBR 5648.',
        specs: { Bitola: '25 mm (3/4")', Comprimento: '6 metros', Pressão: '7,5 kgf/cm²' },
      },
      {
        name: 'Tubo PVC Esgoto Série Normal 100mm Barra 6 Metros',
        sku: 'HID-1002',
        barcode: '7896000010022',
        cat: 'hidraulica',
        brand: 'tigre',
        unit: 'un',
        cost: 4900,
        price: 7890,
        weight: 5.4,
        stock: 135,
        minStock: 25,
        desc: 'Para ramais de esgoto sanitário e águas pluviais com junta elástica.',
        specs: { Bitola: '100 mm (4")', Comprimento: '6 metros', Cor: 'Branco' },
      },
      {
        name: 'Caixa D\'Água Polietileno 1.000 Litros com Tampa Click',
        sku: 'HID-1003',
        barcode: '7896000010039',
        cat: 'hidraulica',
        brand: 'tigre',
        unit: 'un',
        cost: 34500,
        price: 49990,
        promo: 45990,
        weight: 19,
        stock: 16,
        minStock: 4,
        featured: true,
        desc: 'Camada interna antimicrobiana e fechamento hermético contra insetos e poeira.',
        specs: { Capacidade: '1.000 Litros', Material: 'Polietileno PEAD', Garantia: '5 anos' },
      },
      {
        name: 'Registro de Gaveta Bruto 3/4" Latão Forjado',
        sku: 'HID-0344',
        barcode: '7896000003445',
        cat: 'hidraulica',
        brand: 'deca',
        unit: 'un',
        cost: 3600,
        price: 5890,
        weight: 0.45,
        stock: 64,
        minStock: 12,
        desc: 'Controle geral de passagem d\'água em sub-ramais com vedação durável.',
        specs: { Bitola: '3/4" (DN20)', Material: 'Liga de Cobre' },
      },
      {
        name: 'Adesivo Plástico para PVC Frasco com Pincel 175g',
        sku: 'HID-1755',
        barcode: '7896000017557',
        cat: 'hidraulica',
        brand: 'tigre',
        unit: 'un',
        cost: 1450,
        price: 2490,
        weight: 0.22,
        stock: 92,
        minStock: 20,
        desc: 'Soldagem química rápida de tubos e conexões de PVC rígido.',
        specs: { Peso: '175 g', Aplicador: 'Pincel na tampa' },
      },
      {
        name: 'Joelho 90° Soldável 25mm Marrom',
        sku: 'HID-0256',
        barcode: '7896000002561',
        cat: 'hidraulica',
        brand: 'tigre',
        unit: 'un',
        cost: 95,
        price: 240,
        weight: 0.04,
        stock: 680,
        minStock: 100,
        desc: 'Conexão em PVC para mudança de direção de 90° em instalações de água fria.',
        specs: { Bitola: '25 mm', Ângulo: '90°' },
      },

      // Elétrica (6)
      {
        name: 'Cabo Flexível 2,5mm² 750V Rolo 100 Metros Preto',
        sku: 'ELE-2501',
        barcode: '7897000025016',
        cat: 'eletrica',
        brand: 'schneider',
        unit: 'un',
        cost: 13800,
        price: 19990,
        promo: 17990,
        weight: 2.9,
        stock: 54,
        minStock: 12,
        featured: true,
        desc: 'Cobre eletrolítico antichama BWF-B certificado pelo INMETRO para tomadas e circuitos gerais.',
        specs: { Bitola: '2,5 mm²', Metragem: '100 m', Tensão: '450/750 V', Norma: 'NBR NM 247-3' },
      },
      {
        name: 'Cabo Flexível 4,0mm² 750V Fracionado por Metro Azul',
        sku: 'ELE-4002',
        barcode: '7897000040026',
        cat: 'eletrica',
        brand: 'schneider',
        unit: 'mt',
        frac: true,
        cost: 240,
        price: 390,
        weight: 0.05,
        stock: 480,
        minStock: 80,
        desc: 'Venda fracionada por metro para circuitos de chuveiro, ar-condicionado e alimentação.',
        specs: { Bitola: '4,0 mm²', Unidade: 'Metro linear', Cor: 'Azul' },
      },
      {
        name: 'Disjuntor DIN Monopolar 20A Curva C',
        sku: 'ELE-2003',
        barcode: '7897000020035',
        cat: 'eletrica',
        brand: 'schneider',
        unit: 'un',
        cost: 980,
        price: 1690,
        weight: 0.12,
        stock: 160,
        minStock: 30,
        desc: 'Proteção termomagnética confiável para circuitos de iluminação e tomadas.',
        specs: { Corrente: '20 A', Curva: 'C', Capacidade: '3 kA' },
      },
      {
        name: 'Quadro de Distribuição Embutir 12/16 Disjuntores Branco',
        sku: 'ELE-1204',
        barcode: '7897000012047',
        cat: 'eletrica',
        brand: 'tigre',
        unit: 'un',
        cost: 6200,
        price: 9890,
        weight: 1.4,
        stock: 31,
        minStock: 8,
        desc: 'Acompanha barramento neutro/terra opcional e porta reversível com visor fumê.',
        specs: { Capacidade: 'Até 16 módulos DIN', Instalação: 'Embutir alvenaria/drywall' },
      },
      {
        name: 'Conjunto Tomada Dupla 2P+T 10A com Placa 4x2',
        sku: 'ELE-1005',
        barcode: '7897000010050',
        cat: 'eletrica',
        brand: 'schneider',
        unit: 'un',
        cost: 1250,
        price: 2190,
        weight: 0.15,
        stock: 190,
        minStock: 40,
        desc: 'Acabamento branco acetinado anti-UV que não amarela com o tempo.',
        specs: { Corrente: '10 A', Padrão: 'NBR 14136', Placa: '4x2 inclusa' },
      },
      {
        name: 'Eletroduto Corrugado Flexível 25mm Rolo 50 Metros Amarelo',
        sku: 'ELE-2506',
        barcode: '7897000025061',
        cat: 'eletrica',
        brand: 'tigre',
        unit: 'un',
        cost: 6800,
        price: 10990,
        weight: 3.8,
        stock: 42,
        minStock: 10,
        desc: 'Conduíte antichama de alta resistência ao esmagamento para paredes em alvenaria.',
        specs: { Diâmetro: '25 mm (3/4")', Comprimento: '50 m' },
      },

      // Ferragens e Fixação (5)
      {
        name: 'Arame Recozido Torcido nº 18 Rolo 1kg',
        sku: 'FX-1801',
        barcode: '7898000018012',
        cat: 'ferragens-fixacao',
        brand: 'votorantim',
        unit: 'kg',
        frac: true,
        cost: 1350,
        price: 2290,
        weight: 1,
        stock: 140,
        minStock: 25,
        desc: 'Maleabilidade ideal para amarração de armaduras de aço, vigas e caixarias.',
        specs: { Bitola: 'BWG 18 (1,24mm)', Peso: '1 kg' },
      },
      {
        name: 'Prego com Cabeça Polido 18x27 Pacote 1kg',
        sku: 'FX-1827',
        barcode: '7898000018272',
        cat: 'ferragens-fixacao',
        brand: 'votorantim',
        unit: 'kg',
        cost: 1180,
        price: 1990,
        weight: 1,
        stock: 170,
        minStock: 30,
        desc: 'Indicado para madeiramentos de telhado, fôrmas de concreto e caixarias.',
        specs: { Medida: '18x27', Peso: '1 kg' },
      },
      {
        name: 'Kit Parafuso + Bucha S8 Nylon 100 Unidades',
        sku: 'FX-0803',
        barcode: '7898000008037',
        cat: 'ferragens-fixacao',
        brand: 'bosch',
        unit: 'cx',
        cost: 1890,
        price: 3290,
        weight: 0.65,
        stock: 85,
        minStock: 15,
        desc: 'Fixação firme em alvenaria e concreto para armários, prateleiras e suportes.',
        specs: { Bucha: '8 mm Nylon', Quantidade: '100 pares' },
      },
      {
        name: 'Fechadura Interna Maçaneta Alavanca Inox Polido',
        sku: 'FX-4004',
        barcode: '7898000040044',
        cat: 'ferragens-fixacao',
        brand: 'tramontina',
        unit: 'un',
        cost: 6900,
        price: 11490,
        weight: 0.9,
        stock: 44,
        minStock: 8,
        desc: 'Máquina de 40mm com espelhos em aço inox e 2 chaves.',
        specs: { Máquina: '40 mm', Acabamento: 'Inox Polido', Aplicação: 'Portas de giro internas' },
      },
      {
        name: 'Disco de Corte Diamantado Turbo 110mm Porcelanato',
        sku: 'FX-1105',
        barcode: '7898000011051',
        cat: 'ferragens-fixacao',
        brand: 'bosch',
        unit: 'un',
        cost: 2100,
        price: 3690,
        weight: 0.14,
        stock: 96,
        minStock: 20,
        desc: 'Corte limpo e sem lascas em porcelanatos, mármores e cerâmicas esmaltadas.',
        specs: { Diâmetro: '110 mm', Furo: '20 mm', Tipo: 'Contínuo/Turbo Extra Fino' },
      },

      // Telhas e Coberturas (5)
      {
        name: 'Telha Ondulada Fibrocimento 6mm 2,44 x 1,10m',
        sku: 'TEL-2441',
        barcode: '7899000024415',
        cat: 'telhas-coberturas',
        brand: 'brasilit',
        unit: 'un',
        conv: 2.2,
        convLabel: 'Cobre aprox. 2,20 m² úteis',
        cost: 4200,
        price: 6490,
        promo: 5790,
        weight: 34,
        stock: 190,
        minStock: 35,
        featured: true,
        desc: 'Telha sem amianto (CRFS) de alta resistência mecânica e durabilidade contra intempéries.',
        specs: { Espessura: '6 mm', Dimensão: '2,44 x 1,10 m', Peso: '34 kg' },
      },
      {
        name: 'Cumeeira Normal Fibrocimento 6mm 1,10m',
        sku: 'TEL-1102',
        barcode: '7899000011026',
        cat: 'telhas-coberturas',
        brand: 'brasilit',
        unit: 'un',
        cost: 2900,
        price: 4690,
        weight: 6.5,
        stock: 68,
        minStock: 15,
        desc: 'Acabamento superior do encontro entre águas do telhado ondulado.',
        specs: { Inclinação: '15°', Largura: '1,10 m' },
      },
      {
        name: 'Manta Térmica Subcobertura Dupla Face Rolo 50m²',
        sku: 'TEL-5003',
        barcode: '7899000050035',
        cat: 'telhas-coberturas',
        brand: 'brasilit',
        unit: 'un',
        conv: 50,
        convLabel: 'Rolo cobre 50 m²',
        cost: 16500,
        price: 24990,
        weight: 7.5,
        stock: 22,
        minStock: 5,
        desc: 'Reduz em até 8°C a temperatura interna e protege contra goteiras e umidade.',
        specs: { Área: '50 m²', Dimensão: '1,20 x 41,6m', Faces: 'Aluminizada dupla' },
      },
      {
        name: 'Calha Galvanizada Beiral Corte 28cm Barra 3m',
        sku: 'TEL-0284',
        barcode: '7899000002840',
        cat: 'telhas-coberturas',
        brand: 'brasilit',
        unit: 'un',
        cost: 5400,
        price: 8490,
        weight: 4.8,
        stock: 48,
        minStock: 10,
        desc: 'Chapa nº 26 resistente à corrosão para captação eficiente de águas pluviais.',
        specs: { Chapa: '#26 (0,50mm)', Comprimento: '3,00 m' },
      },
      {
        name: 'Parafuso Telheiro Sextavado 5/16 x 110mm c/ Arruela EPDM (10 un)',
        sku: 'TEL-1105',
        barcode: '7899000011057',
        cat: 'telhas-coberturas',
        brand: 'brasilit',
        unit: 'cx',
        cost: 1200,
        price: 2190,
        weight: 0.45,
        stock: 95,
        minStock: 20,
        desc: 'Conjunto com vedação em borracha EPDM anti-vazamento para fixação de telhas.',
        specs: { Medida: '5/16 x 110 mm', Embalagem: '10 conjuntos' },
      },

      // Louças e Metais (6)
      {
        name: 'Chuveiro Elétrico Acqua Duo Ultra 7800W 220V Preto/Cromado',
        sku: 'LOU-7801',
        barcode: '7891100078010',
        cat: 'loucas-metais',
        brand: 'lorenzetti',
        unit: 'un',
        cost: 29500,
        price: 43990,
        promo: 38990,
        weight: 2.3,
        stock: 26,
        minStock: 5,
        featured: true,
        isNew: true,
        desc: 'Design ultrafino com opção de jato dirigido (ducha) ou espalhado (chuveiro) e comando eletrônico.',
        specs: { Potência: '7.800 W', Tensão: '220 V', Resistência: 'Loren Ultra' },
      },
      {
        name: 'Bacia Sanitária com Caixa Acoplada Dual Flux Branco',
        sku: 'LOU-0002',
        barcode: '7891100000028',
        cat: 'loucas-metais',
        brand: 'deca',
        unit: 'un',
        cost: 41000,
        price: 62990,
        promo: 56990,
        weight: 34,
        stock: 19,
        minStock: 4,
        featured: true,
        desc: 'Sistema econômico com descarga dupla 3L/6L, sifão esmaltado e anel de vedação incluso.',
        specs: { Acionamento: 'Dual Flush 3/6L', Saída: 'Vertical 30cm', Cor: 'Branco Gelo' },
      },
      {
        name: 'Torneira Gourmet Cozinha Parede Bica Móvel Cromada',
        sku: 'LOU-0003',
        barcode: '7891100000035',
        cat: 'loucas-metais',
        brand: 'deca',
        unit: 'un',
        cost: 12900,
        price: 19990,
        weight: 1.1,
        stock: 34,
        minStock: 8,
        desc: 'Mecanismo 1/4 de volta cerâmico e arejador articulável com 2 jatos.',
        specs: { Instalação: 'Parede 1/2"', Mecanismo: '1/4 de volta' },
      },
      {
        name: 'Cuba de Apoio Retangular Cerâmica Branca 45x35cm',
        sku: 'LOU-4504',
        barcode: '7891100045043',
        cat: 'loucas-metais',
        brand: 'deca',
        unit: 'un',
        cost: 18500,
        price: 28990,
        weight: 8.5,
        stock: 21,
        minStock: 5,
        desc: 'Linhas minimalistas para bancadas de banheiro e lavabo.',
        specs: { Dimensão: '45x35x13 cm', Material: 'Louça sanitária' },
      },
      {
        name: 'Sifão Sanfonado Universal Branco 72cm',
        sku: 'LOU-0725',
        barcode: '7891100007259',
        cat: 'loucas-metais',
        brand: 'tigre',
        unit: 'un',
        cost: 950,
        price: 1690,
        weight: 0.25,
        stock: 130,
        minStock: 25,
        desc: 'Compatível com válvulas 7/8", 1.1/4" e 1.1/2", evita retorno de mau cheiro.',
        specs: { Comprimento: 'Até 72 cm', Saída: 'DN38 / 40 / 48 / 50' },
      },
      {
        name: 'Assento Sanitário Soft Close Universal Branco',
        sku: 'LOU-0006',
        barcode: '7891100000066',
        cat: 'loucas-metais',
        brand: 'deca',
        unit: 'un',
        cost: 7900,
        price: 12490,
        weight: 1.6,
        stock: 36,
        minStock: 8,
        desc: 'Fechamento suave antivandalismo com proteção bacteriana.',
        specs: { Material: 'Polipropileno alta densidade', Fechamento: 'Soft Close' },
      },

      // Madeiras e Esquadrias (5)
      {
        name: 'Folha de Porta Lisa Semi-Oca 80x210cm Padrão Imbuia',
        sku: 'MAD-8021',
        barcode: '7891200080210',
        cat: 'madeiras-esquadrias',
        brand: 'tramontina',
        unit: 'un',
        cost: 16800,
        price: 25990,
        weight: 18,
        stock: 24,
        minStock: 5,
        desc: 'Capa HDF prensada pronta para verniz ou pintura em ambientes internos.',
        specs: { Medida: '80 x 210 x 3,5 cm', Uso: 'Interno' },
      },
      {
        name: 'Janela Basculante Alumínio Branco 60x60cm c/ Vidro',
        sku: 'MAD-6060',
        barcode: '7891200060601',
        cat: 'madeiras-esquadrias',
        brand: 'tramontina',
        unit: 'un',
        cost: 18900,
        price: 28990,
        weight: 6.2,
        stock: 15,
        minStock: 4,
        desc: 'Pintura eletrostática branca com vidro mini-boreal instalado de fábrica.',
        specs: { Dimensão: '60 x 60 cm', Linha: 'Suprema Econômica', Vidro: '4mm Mini-Boreal' },
      },
      {
        name: 'Viga de Madeira Cambará Aparelhada 6x12cm (Metro Linear)',
        sku: 'MAD-0612',
        barcode: '7891200006128',
        cat: 'madeiras-esquadrias',
        brand: 'tramontina',
        unit: 'mt',
        frac: true,
        cost: 1950,
        price: 3190,
        weight: 4.5,
        stock: 180,
        minStock: 30,
        desc: 'Madeira de lei seca e tratada para estruturas de telhado e pergolados.',
        specs: { Seção: '6 x 12 cm', Unidade: 'Metro linear' },
      },
      {
        name: 'Compensado Naval Plastificado 18mm 2,20x1,10m',
        sku: 'MAD-1822',
        barcode: '7891200018220',
        cat: 'madeiras-esquadrias',
        brand: 'tramontina',
        unit: 'un',
        cost: 14500,
        price: 21990,
        weight: 26,
        stock: 40,
        minStock: 10,
        desc: 'Alta reutilização em fôrmas de concreto aparente e lajes.',
        specs: { Espessura: '18 mm', Chapa: '2,20 x 1,10 m' },
      },
      {
        name: 'Kit Batente + Guarnição Regulado 14cm Pinus Tratado',
        sku: 'MAD-1405',
        barcode: '7891200014055',
        cat: 'madeiras-esquadrias',
        brand: 'tramontina',
        unit: 'un',
        cost: 12500,
        price: 18990,
        weight: 11,
        stock: 20,
        minStock: 5,
        desc: 'Conjunto completo com borracha amortecedora para portas de 60 a 90cm.',
        specs: { Parede: '14 cm', Material: 'Pinus Finger Joint' },
      },

      // Segurança e EPI (5)
      {
        name: 'Capacete de Segurança Classe B Aba Frontal Amarelo c/ Jugular',
        sku: 'EPI-0001',
        barcode: '7891300000011',
        cat: 'seguranca-epi',
        brand: 'tramontina',
        unit: 'un',
        cost: 1650,
        price: 2990,
        weight: 0.35,
        stock: 85,
        minStock: 15,
        featured: true,
        desc: 'Casco em polietileno de alta densidade com suspensão de 6 pontos e CA vigente.',
        specs: { Classe: 'B (isolamento elétrico)', Cor: 'Amarelo Obra', CA: '31.469' },
      },
      {
        name: 'Botina de Segurança Bico Composite Solado PU Bidensidade',
        sku: 'EPI-0002',
        barcode: '7891300000028',
        cat: 'seguranca-epi',
        brand: 'tramontina',
        unit: 'un',
        cost: 7900,
        price: 12990,
        weight: 1.1,
        stock: 32,
        minStock: 8,
        desc: 'Couro vaqueta hidrofugado com absorção de impacto no calcanhar.',
        specs: { Biqueira: 'Composite leve', Numeração: '39 ao 44' },
      },
      {
        name: 'Luva Tátil Látex Corrugado Palma Antiderrapante Par',
        sku: 'EPI-0003',
        barcode: '7891300000035',
        cat: 'seguranca-epi',
        brand: 'tramontina',
        unit: 'un',
        cost: 680,
        price: 1290,
        weight: 0.1,
        stock: 210,
        minStock: 40,
        desc: 'Excelente aderência no manuseio de tijolos, ferragens, ferramentas e vidros.',
        specs: { Tamanho: 'G (9)', Revestimento: 'Látex vulcanizado' },
      },
      {
        name: 'Óculos de Proteção Ampla Visão Incolor Antirrisco',
        sku: 'EPI-0004',
        barcode: '7891300000042',
        cat: 'seguranca-epi',
        brand: 'bosch',
        unit: 'un',
        cost: 890,
        price: 1590,
        weight: 0.08,
        stock: 120,
        minStock: 20,
        desc: 'Lente em policarbonato com proteção UV 99,9% e hastes ajustáveis.',
        specs: { Lente: 'Incolor antiembaçante', CA: '11.268' },
      },
      {
        name: 'Cinto Paraquedista 5 Pontos + Talabarte Y com Absorvedor',
        sku: 'EPI-0005',
        barcode: '7891300000059',
        cat: 'seguranca-epi',
        brand: 'bosch',
        unit: 'un',
        cost: 19500,
        price: 29990,
        weight: 2.3,
        stock: 14,
        minStock: 4,
        desc: 'Conjunto completo certificado para trabalho em altura conforme NR-35.',
        specs: { Norma: 'NR-35 / NBR 15836', Pontos: '5 argolas aço' },
      },

      // + 4 Produtos adicionais para passar de 60+ itens (total 64!)
      {
        name: 'Tinta Esmalte Sintético Base Água Branco 3,6L',
        sku: 'TIN-3608',
        barcode: '7893000036088',
        cat: 'tintas-acabamentos',
        brand: 'suvinil',
        unit: 'gl',
        conv: 45,
        convLabel: 'Galão 3,6L rende até 45 m²',
        cost: 9200,
        price: 14490,
        weight: 4.5,
        stock: 30,
        minStock: 6,
        desc: 'Secagem ultrarrápida para madeiras e metais sem amarelar.',
        specs: { Volume: '3,6L', Acabamento: 'Brilhante' },
      },
      {
        name: 'Torneira Boia Vazão Total 3/4" Alta Pressão',
        sku: 'HID-0349',
        barcode: '7896000003490',
        cat: 'hidraulica',
        brand: 'tigre',
        unit: 'un',
        cost: 2100,
        price: 3590,
        weight: 0.3,
        stock: 52,
        minStock: 10,
        desc: 'Enchimento rápido e silencioso para caixas d\'água residenciais.',
        specs: { Bitola: '1/2" e 3/4" adaptável', Haste: 'Aço inox' },
      },
      {
        name: 'Lâmpada LED Bulbo 15W 6500K Luz Branca Bivolt',
        sku: 'ELE-1508',
        barcode: '7897000015088',
        cat: 'eletrica',
        brand: 'schneider',
        unit: 'un',
        cost: 720,
        price: 1390,
        weight: 0.09,
        stock: 260,
        minStock: 40,
        desc: 'Fluxo luminoso de 1.350 lúmens com vida útil de 25.000 horas.',
        specs: { Potência: '15 W', Temperatura: '6500K Branca Fria', Base: 'E27' },
      },
      {
        name: 'Carrinho de Mão Reforçado Caçamba Chapa 18 65 Litros',
        sku: 'MAN-6509',
        barcode: '7895000065092',
        cat: 'ferramentas-manuais',
        brand: 'tramontina',
        unit: 'un',
        cost: 17500,
        price: 26990,
        promo: 23990,
        weight: 14.5,
        stock: 17,
        minStock: 4,
        featured: true,
        desc: 'Caçamba metálica profunda com pneu com câmara 3.25x8 para obra pesada.',
        specs: { Capacidade: '65 Litros', Chapa: '18 (1,2mm)', Pneu: 'Com câmara' },
      },
      ...BULK_AGGREGATE_PRODUCTS,
    ];

    const insertProd = db.prepare(`
      INSERT INTO products (
        name, sku, barcode, category_id, brand_id, description, specs_json, images_json,
        unit, conversion_factor, conversion_label, cost_cents, price_cents, promo_price_cents,
        promo_start, promo_end, weight_kg, stock_qty, reserved_qty, min_stock,
        allow_fraction, allow_negative_stock, featured, is_new, active, sell_online, sell_pdv, sales_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, ?, 1, 1, 1, ?)
    `);

    const productIds: number[] = [];
    const promoStart = new Date(Date.now() - 7 * 86400000).toISOString();
    const promoEnd = new Date(Date.now() + 30 * 86400000).toISOString();

    for (let i = 0; i < productsList.length; i++) {
      const p = productsList[i];
      const photoUrl = resolveProductPhoto(p.cat, p.sku);
      const res = insertProd.run(
        p.name,
        p.sku,
        p.barcode,
        catIds[p.cat],
        brandIds[p.brand],
        p.desc,
        JSON.stringify(p.specs),
        JSON.stringify([photoUrl]),
        p.unit,
        p.conv || 1,
        p.convLabel || '',
        p.cost,
        p.price,
        p.promo || null,
        p.promo ? promoStart : null,
        p.promo ? promoEnd : null,
        p.weight,
        p.stock,
        p.minStock || 5,
        p.frac ? 1 : 0,
        p.featured ? 1 : 0,
        p.isNew ? 1 : 0,
        Math.floor(Math.random() * 85) + 5
      );
      productIds.push(Number(res.lastInsertRowid));
    }

    // 6. 15 Clientes (PF e PJ)
    const customersData = [
      { type: 'PF', name: 'João Pedro Ferreira', doc: '345.678.910-11', phone: '(11) 98765-4321', email: 'cliente@exemplo.com.br', limit: 300000, debt: 45000, userId: userIds['cliente'], birth: '1988-05-14' },
      { type: 'PJ', name: 'Construtora Horizonte Ltda', doc: '23.456.789/0001-12', phone: '(11) 3344-5566', email: 'compras@horizonte.com.br', limit: 1500000, debt: 320000, userId: null, birth: null },
      { type: 'PF', name: 'Marcos Antônio Souza', doc: '112.233.445-56', phone: '(11) 99123-4567', email: 'marcos.obra@email.com', limit: 200000, debt: 0, userId: null, birth: '1979-11-23' },
      { type: 'PJ', name: 'Reforma Fácil Engenharia ME', doc: '34.567.890/0001-23', phone: '(11) 3222-1100', email: 'obras@reformafacil.com.br', limit: 1000000, debt: 185000, userId: null, birth: null },
      { type: 'PF', name: 'Fernanda Lima Campos', doc: '223.344.556-67', phone: '(11) 97654-3210', email: 'fernanda.lima@email.com', limit: 150000, debt: 0, userId: null, birth: '1992-03-08' },
      { type: 'PF', name: 'Roberto Carlos Almeida', doc: '334.455.667-78', phone: '(11) 96543-2109', email: 'roberto.pedreiro@email.com', limit: 250000, debt: 92000, userId: null, birth: '1981-07-19' },
      { type: 'PJ', name: 'Arquitetura & Obra Studio', doc: '45.678.901/0001-34', phone: '(11) 3888-7766', email: 'contato@arquestudio.com.br', limit: 800000, debt: 0, userId: null, birth: null },
      { type: 'PF', name: 'Luciana Beatriz Gomes', doc: '445.566.778-89', phone: '(11) 95432-1098', email: 'luciana.gomes@email.com', limit: 100000, debt: 0, userId: null, birth: '1995-11-23' },
      { type: 'PF', name: 'Paulo Henrique Costa', doc: '556.677.889-90', phone: '(11) 94321-0987', email: 'paulo.costa@email.com', limit: 180000, debt: 0, userId: null, birth: '1985-09-02' },
      { type: 'PJ', name: 'Elétrica Paulista Serviços Ltda', doc: '56.789.012/0001-45', phone: '(11) 3999-4455', email: 'compras@eletricapaulista.com.br', limit: 600000, debt: 74000, userId: null, birth: null },
      { type: 'PF', name: 'Camila Rodrigues Dias', doc: '667.788.990-01', phone: '(11) 93210-9876', email: 'camila.dias@email.com', limit: 120000, debt: 0, userId: null, birth: '1990-01-27' },
      { type: 'PF', name: 'Sérgio Ricardo Nogueira', doc: '778.899.001-12', phone: '(11) 92109-8765', email: 'sergio.nogueira@email.com', limit: 200000, debt: 0, userId: null, birth: '1975-04-11' },
      { type: 'PJ', name: 'Condomínio Parque das Flores', doc: '67.890.123/0001-56', phone: '(11) 3111-2233', email: 'sindico@parqueflores.com.br', limit: 500000, debt: 0, userId: null, birth: null },
      { type: 'PF', name: 'Tiago Augusto Martins', doc: '889.900.112-23', phone: '(11) 91098-7654', email: 'tiago.martins@email.com', limit: 150000, debt: 28000, userId: null, birth: '1989-12-05' },
      { type: 'PF', name: 'Patrícia Helena Duarte', doc: '990.011.223-34', phone: '(11) 99887-7665', email: 'patricia.duarte@email.com', limit: 100000, debt: 0, userId: null, birth: '1993-08-22' },
    ];

    const insertCustomer = db.prepare(`
      INSERT INTO customers (user_id, type, name, document, phone, email, addresses_json, credit_limit_cents, debt_balance_cents, birth_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const customerIds: number[] = [];
    for (let i = 0; i < customersData.length; i++) {
      const c = customersData[i];
      const addr = [{
        id: 'addr-1',
        label: 'Principal',
        cep: `0100${i % 9}-000`,
        street: `Rua das Obras, ${100 + i * 25}`,
        number: `${100 + i * 25}`,
        complement: i % 2 === 0 ? 'Casa' : 'Galpão B',
        neighborhood: ['Centro', 'Vila Industrial', 'Jardim América', 'Mooca', 'Santana'][i % 5],
        city: 'São Paulo',
        state: 'SP',
      }];
      const r = insertCustomer.run(c.userId, c.type, c.name, c.doc, c.phone, c.email, JSON.stringify(addr), c.limit, c.debt, c.birth, '');
      customerIds.push(Number(r.lastInsertRowid));
    }

    // 7. 3 Fornecedores e 3 Pedidos de Compra
    const suppliersData = [
      { name: 'Distribuidora Nacional de Cimentos S.A.', cnpj: '71.222.333/0001-80', phone: '(11) 3003-4000', email: 'vendas@nacionalcimentos.com.br', addr: 'Rod. Anhanguera Km 22, SP' },
      { name: 'Cerâmicas & Revestimentos Brasil Ltda', cnpj: '82.333.444/0001-91', phone: '(19) 3541-8800', email: 'pedidos@ceramicasbrasil.com.br', addr: 'Polo Cerâmico, Santa Gertrudes - SP' },
      { name: 'Ferramentas & Elétrica Atacadista', cnpj: '93.444.555/0001-02', phone: '(11) 2100-9900', email: 'atacado@ferramentaseletrica.com.br', addr: 'Av. das Nações Unidas, 4500, SP' },
    ];
    const insertSup = db.prepare('INSERT INTO suppliers (name, cnpj, phone, email, address) VALUES (?, ?, ?, ?, ?)');
    const supIds: number[] = [];
    for (const s of suppliersData) {
      const r = insertSup.run(s.name, s.cnpj, s.phone, s.email, s.addr);
      supIds.push(Number(r.lastInsertRowid));
    }

    const insertPO = db.prepare('INSERT INTO purchase_orders (supplier_id, status, total_cents, items_json, notes, user_id, received_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insertPO.run(supIds[0], 'recebido', 530000, JSON.stringify([{ product_id: productIds[0], name: productsList[0].name, qty: 200, cost_cents: 2650 }]), 'Reposição mensal cimento', userIds['estoquista'], new Date(Date.now() - 5 * 86400000).toISOString());
    insertPO.run(supIds[1], 'enviado', 445000, JSON.stringify([{ product_id: productIds[6], name: productsList[6].name, qty: 50, cost_cents: 8900 }]), 'Lote porcelanato 60x60', userIds['admin'], null);
    insertPO.run(supIds[2], 'rascunho', 315000, JSON.stringify([{ product_id: productIds[18], name: productsList[18].name, qty: 10, cost_cents: 31500 }]), 'Pedido furadeiras Bosch', userIds['estoquista'], null);

    // 8. Regras de frete
    const freightData = [
      { name: 'Centro e Região (Mesmo Dia)', cepStart: '01000000', cepEnd: '01999999', neighborhood: 'Centro / Bela Vista / Liberdade', fee: 1990, days: 1 },
      { name: 'Zona Leste e Mooca', cepStart: '02000000', cepEnd: '03999999', neighborhood: 'Mooca / Tatuapé / Santana', fee: 2990, days: 1 },
      { name: 'Zona Sul e Oeste', cepStart: '04000000', cepEnd: '05999999', neighborhood: 'Pinheiros / Vila Mariana / Brooklin', fee: 3490, days: 2 },
      { name: 'Grande São Paulo', cepStart: '06000000', cepEnd: '09999999', neighborhood: 'ABC / Guarulhos / Osasco', fee: 4990, days: 2 },
    ];
    const insertFreight = db.prepare('INSERT INTO freight_rules (name, cep_start, cep_end, neighborhood, fee_cents, estimated_days) VALUES (?, ?, ?, ?, ?, ?)');
    for (const f of freightData) {
      insertFreight.run(f.name, f.cepStart, f.cepEnd, f.neighborhood, f.fee, f.days);
    }

    // 9. Cupons de exemplo
    const insertCoupon = db.prepare('INSERT INTO coupons (code, type, value, min_order_cents, max_uses, used_count, valid_from, valid_until, category_ids_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const fromDate = new Date(Date.now() - 10 * 86400000).toISOString();
    const untilDate = new Date(Date.now() + 90 * 86400000).toISOString();
    insertCoupon.run('BEMVINDO10', 'percent', 10, 10000, 500, 14, fromDate, untilDate, '[]');
    insertCoupon.run('OBRA50', 'fixed', 5000, 50000, 200, 6, fromDate, untilDate, '[]');
    insertCoupon.run('PISO15', 'percent', 15, 30000, 100, 3, fromDate, untilDate, JSON.stringify([catIds['pisos-revestimentos']]));

    // 10. Banners
    const insertBanner = db.prepare('INSERT INTO banners (title, subtitle, cta_text, cta_link, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    insertBanner.run('SUA OBRA, nossa solução.', 'Do cimento ao porcelanato: mais de 60 itens em estoque imediato com entrega expressa e retirada em 2h.', 'Explorar Catálogo', '/catalogo', '/src/assets/images/hero_brand_showcase_1795455254099.jpg', 1);
    insertBanner.run('OFERTAS DA SEMANA na Construir', 'Porcelanatos retificados, tintas Suvinil 18L e ferramentas Bosch com condições especiais.', 'Ver Ofertas', '/catalogo?promo=1', '', 2);

    // 11. Caixa anterior fechado + Caixa atual aberto ou pronto
    const insertReg = db.prepare('INSERT INTO cash_registers (operator_id, operator_name, opened_at, closed_at, initial_cents, expected_cents, counted_cents, difference_cents, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    const yesterdayEnd = new Date(Date.now() - 86400000 + 8 * 3600000).toISOString();
    const reg1 = Number(insertReg.run(userIds['caixa'], 'Juliana Costa', yesterday, yesterdayEnd, 30000, 185400, 185400, 0, 'fechado').lastInsertRowid);

    // 12. 16 Vendas PDV fictícias distribuídas nos últimos 28 dias
    const insertPdv = db.prepare(`
      INSERT INTO pdv_sales (sale_number, register_id, operator_id, operator_name, customer_id, customer_name, status, subtotal_cents, discount_cents, total_cents, change_cents, payments_json, items_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `);
    const insertFin = db.prepare(`
      INSERT INTO financial_accounts (type, description, category, amount_cents, paid_cents, due_date, paid_at, status, customer_id, supplier_id, ref_type, ref_id, payment_method, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const payMethods = ['dinheiro', 'pix', 'debito', 'credito'];
    for (let i = 0; i < 16; i++) {
      const daysAgo = (i * 2) % 28;
      const dt = new Date(Date.now() - daysAgo * 86400000 - (i * 3600000)).toISOString();
      const pIdx = i % 20;
      const prod = productsList[pIdx];
      const pid = productIds[pIdx];
      const qty = (i % 4) + 1;
      const unitPrice = prod.promo || prod.price;
      const subtotal = unitPrice * qty;
      const discount = i % 5 === 0 ? Math.round(subtotal * 0.05) : 0;
      const total = subtotal - discount;
      const pm = payMethods[i % payMethods.length];
      const custIdx = i % customersData.length;
      const status = i === 15 ? 'orcamento' : 'concluida';

      const saleRes = insertPdv.run(
        1001 + i,
        reg1,
        userIds['caixa'],
        'Juliana Costa',
        customerIds[custIdx],
        customersData[custIdx].name,
        status,
        subtotal,
        discount,
        total,
        JSON.stringify([{ method: pm, amount_cents: total }]),
        JSON.stringify([{ product_id: pid, name: prod.name, sku: prod.sku, unit: prod.unit, qty, unit_price_cents: unitPrice, discount_cents: 0, total_cents: subtotal }]),
        dt
      );
      if (status === 'concluida') {
        insertFin.run('receber', `Venda PDV #${1001 + i}`, 'Vendas PDV', total, total, dt.slice(0, 10), dt, 'pago', customerIds[custIdx], null, 'pdv_sale', Number(saleRes.lastInsertRowid), pm, dt);
      }
    }

    // 13. 18 Pedidos Online em vários status nos últimos 28 dias
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, customer_id, user_id, customer_name, customer_document, customer_phone, customer_email,
        status, payment_method, payment_status, delivery_type, address_json,
        subtotal_cents, discount_cents, coupon_code, shipping_cents, total_cents, installments,
        stock_deducted, history_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, product_name, sku, unit, qty, unit_price_cents, total_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertDelivery = db.prepare(`
      INSERT INTO deliveries (order_id, customer_name, phone, address_json, driver_name, vehicle, route_name, fee_cents, status, receiver_name, delivered_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const orderStatuses: Array<{ s: string; ps: string; pm: string; del: string }> = [
      { s: 'entregue', ps: 'aprovado', pm: 'pix', del: 'entrega' },
      { s: 'entregue', ps: 'aprovado', pm: 'cartao', del: 'entrega' },
      { s: 'enviado', ps: 'aprovado', pm: 'pix', del: 'entrega' },
      { s: 'em_separacao', ps: 'aprovado', pm: 'cartao', del: 'entrega' },
      { s: 'pronto_retirada', ps: 'aprovado', pm: 'pix', del: 'retirada' },
      { s: 'pago', ps: 'aprovado', pm: 'cartao', del: 'entrega' },
      { s: 'aguardando_pagamento', ps: 'pendente', pm: 'pix', del: 'entrega' },
      { s: 'aguardando_pagamento', ps: 'pendente', pm: 'boleto', del: 'retirada' },
      { s: 'cancelado', ps: 'estornado', pm: 'pix', del: 'entrega' },
    ];

    for (let i = 0; i < 18; i++) {
      const daysAgo = Math.floor((i * 1.5) % 27);
      const dt = new Date(Date.now() - daysAgo * 86400000).toISOString();
      const st = orderStatuses[i % orderStatuses.length];
      const cIdx = i % customersData.length;
      const cust = customersData[cIdx];
      const pIdx1 = (i * 3) % productsList.length;
      const pIdx2 = (i * 3 + 7) % productsList.length;
      const prod1 = productsList[pIdx1];
      const prod2 = productsList[pIdx2];
      const q1 = (i % 3) + 2;
      const q2 = 1;
      const up1 = prod1.promo || prod1.price;
      const up2 = prod2.promo || prod2.price;
      const sub = up1 * q1 + up2 * q2;
      const ship = st.del === 'retirada' || sub >= 49900 ? 0 : 2990;
      const disc = i % 4 === 0 ? Math.round(sub * 0.1) : 0;
      const tot = sub - disc + ship;
      const addrObj = { cep: '01310-100', street: 'Av. Paulista', number: `${500 + i * 10}`, neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' };
      const orderNum = `DC-${String(2026001 + i)}`;

      const ordRes = insertOrder.run(
        orderNum,
        customerIds[cIdx],
        cust.userId,
        cust.name,
        cust.doc,
        cust.phone,
        cust.email || 'cliente@exemplo.com.br',
        st.s,
        st.pm,
        st.ps,
        st.del,
        JSON.stringify(addrObj),
        sub,
        disc,
        disc > 0 ? 'BEMVINDO10' : null,
        ship,
        tot,
        st.pm === 'cartao' ? 3 : 1,
        st.s === 'entregue' || st.s === 'enviado' ? 1 : 0,
        JSON.stringify([
          { status: 'aguardando_pagamento', date: dt, note: 'Pedido registrado na loja virtual' },
          ...(st.s !== 'aguardando_pagamento' ? [{ status: st.s, date: dt, note: 'Atualizado automaticamente' }] : []),
        ]),
        dt
      );
      const oid = Number(ordRes.lastInsertRowid);
      insertOrderItem.run(oid, productIds[pIdx1], prod1.name, prod1.sku, prod1.unit, q1, up1, up1 * q1);
      insertOrderItem.run(oid, productIds[pIdx2], prod2.name, prod2.sku, prod2.unit, q2, up2, up2 * q2);

      if (st.ps === 'aprovado') {
        insertFin.run('receber', `Pedido Online ${orderNum}`, 'E-commerce', tot, tot, dt.slice(0, 10), dt, 'pago', customerIds[cIdx], null, 'order', oid, st.pm, dt);
      } else if (st.ps === 'pendente') {
        insertFin.run('receber', `Pedido Online ${orderNum}`, 'E-commerce', tot, 0, dt.slice(0, 10), null, 'pendente', customerIds[cIdx], null, 'order', oid, st.pm, dt);
      }

      if (st.del === 'entrega' && st.s !== 'cancelado') {
        const delStatus = st.s === 'entregue' ? 'entregue' : st.s === 'enviado' ? 'em_rota' : 'aguardando';
        insertDelivery.run(
          oid,
          cust.name,
          cust.phone,
          JSON.stringify(addrObj),
          delStatus === 'aguardando' ? '' : 'Rodrigo Motorista',
          delStatus === 'aguardando' ? '' : 'Caminhão HR Baú (ABC-1234)',
          'Rota Centro-Sul',
          ship,
          delStatus,
          delStatus === 'entregue' ? cust.name.split(' ')[0] : null,
          delStatus === 'entregue' ? dt : null,
          dt
        );
      }
    }

    // 14. Contas a Pagar de exemplo
    const todayStr = new Date().toISOString().slice(0, 10);
    const in3Days = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const ago2Days = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    insertFin.run('pagar', 'NF 45120 - Distribuidora Nacional de Cimentos', 'Compra de Mercadorias', 530000, 530000, todayStr, todayStr, 'pago', null, supIds[0], 'purchase_order', 1, 'boleto', todayStr);
    insertFin.run('pagar', 'NF 8841 - Cerâmicas & Revestimentos Brasil', 'Compra de Mercadorias', 445000, 0, in3Days, null, 'pendente', null, supIds[1], 'purchase_order', 2, 'boleto', todayStr);
    insertFin.run('pagar', 'Energia Elétrica Galpão e Loja', 'Despesas Operacionais', 185000, 0, ago2Days, null, 'vencido', null, null, 'despesa', null, 'boleto', ago2Days);
    insertFin.run('pagar', 'Aluguel Galpão Av. Brasil 1450', 'Despesas Operacionais', 650000, 0, in3Days, null, 'pendente', null, null, 'despesa', null, 'transferencia', todayStr);

    // 15. Avaliações de produtos
    const insertReview = db.prepare('INSERT INTO reviews (product_id, author_name, rating, comment) VALUES (?, ?, ?, ?)');
    insertReview.run(productIds[0], 'Mestre de Obras Ricardo', 5, 'Cimento fresco de lote recente, pega excelente e entrega pontual no canteiro.');
    insertReview.run(productIds[6], 'Arq. Camila Mendes', 5, 'Porcelanato com junta mínima de 1,5mm, esquadro perfeito e acabamento acetinado muito elegante.');
    insertReview.run(productIds[18], 'Marceneiro Antônio', 5, 'Furadeira Bosch original, ótima potência para alvenaria e concreto.');
    insertReview.run(productIds[12], 'Pintor Sérgio Alves', 4, 'Cobertura excelente em duas demãos sobre massa corrida.');

    // 16. Log inicial de auditoria
    db.prepare('INSERT INTO audit_logs (user_id, user_name, action, entity, entity_id, after_json, ip) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      userIds['admin'],
      'Carlos Eduardo Silva',
      'SEED_SISTEMA',
      'sistema',
      '1',
      JSON.stringify({ categorias: 12, produtos: productsList.length, clientes: customersData.length }),
      '127.0.0.1'
    );
  });

  seedTx();
}
