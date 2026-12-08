export type UserRole =
  | 'proprietario'
  | 'admin'
  | 'gerente'
  | 'financeiro'
  | 'vendedor'
  | 'caixa'
  | 'estoquista'
  | 'entregador'
  | 'cliente';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active?: number;
}

export interface Address {
  id?: string;
  label?: string;
  cep: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  is_default?: boolean;
}

export interface Customer {
  id: number;
  user_id?: number | null;
  type: 'PF' | 'PJ';
  name: string;
  document: string;
  phone: string;
  email: string;
  addresses_json?: string;
  credit_limit_cents: number;
  debt_balance_cents: number;
  birth_date?: string | null;
  notes?: string;
  active: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon: string;
  parent_id?: number | null;
  sort_order: number;
  active: number;
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  active: number;
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  brand_id: number;
  brand_name: string;
  description: string;
  specs: Record<string, string>;
  images: string[];
  unit: string;
  conversion_factor: number;
  conversion_label: string;
  price_cents: number;
  promo_price_cents: number | null;
  effective_price_cents: number;
  weight_kg: number;
  volume_m3?: number;
  available_stock: number;
  min_stock: number;
  allow_fraction: boolean;
  allow_negative_stock: boolean;
  featured: boolean;
  is_new: boolean;
  sales_count: number;
  ncm?: string;
  cfop?: string;
  cest?: string;
  csosn?: string;
  origin?: number;
}

export interface CartItem {
  product: Product;
  qty: number;
}

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  image_url: string;
  sort_order: number;
  active?: number;
}

export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  sku: string;
  unit: string;
  qty: number;
  unit_price_cents: number;
  total_cents: number;
}

export interface Order {
  id: number;
  order_number: string;
  customer_name: string;
  customer_document: string;
  customer_phone: string;
  customer_email: string;
  status: string;
  payment_method: 'pix' | 'cartao' | 'boleto' | 'retirada';
  payment_status: string;
  delivery_type: 'entrega' | 'retirada';
  address: Address;
  subtotal_cents: number;
  discount_cents: number;
  coupon_code?: string | null;
  shipping_cents: number;
  total_cents: number;
  installments: number;
  payment_code?: string | null;
  expires_at?: string | null;
  lookup_token?: string | null;
  gateway_provider?: string | null;
  gateway_tx_id?: string | null;
  shipping_weight_kg?: number;
  fiscal_status?: string | null;
  history: Array<{ status: string; date: string; note: string }>;
  items: OrderItem[];
  created_at: string;
}

export interface PdvProduct {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  unit: string;
  price_cents: number;
  effective_price_cents: number;
  available_stock: number;
  allow_fraction: boolean;
  allow_negative_stock: boolean;
  category_name: string;
  brand_name: string;
}

export interface Vehicle {
  id: number;
  plate: string;
  model: string;
  vehicle_type?: string;
  capacity_kg: number;
  capacity_m3: number;
  active: number;
}

export interface Driver {
  id: number;
  name: string;
  phone: string;
  license_category?: string;
  cnh?: string;
  active: number;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'novo' | 'em_atendimento' | 'respondido' | 'arquivado';
  admin_notes?: string;
  created_at: string;
}

export interface StockAlert {
  id: number;
  product_id: number;
  product_name?: string;
  sku?: string;
  stock_qty?: number;
  email: string;
  phone: string;
  notified_at?: string | null;
  created_at: string;
}

export interface FiscalDocument {
  id: number;
  ref_type: 'order' | 'pdv_sale';
  ref_id: number;
  doc_type: 'NF-e' | 'NFC-e' | 'CUPOM_NAO_FISCAL';
  number: string;
  series: string;
  access_key?: string | null;
  status: string;
  provider: string;
  total_cents: number;
  error_message?: string | null;
  created_at: string;
}


