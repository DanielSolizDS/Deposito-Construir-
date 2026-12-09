import React, { createContext, useContext, useState, useEffect } from 'react';
import { minimumQuantity, lineTotalCents } from '../../shared/commerce.ts';
import type { CartItem, Product } from '../types.ts';

interface CartContextValue {
  items: CartItem[];
  favorites: number[];
  isDrawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (product: Product, qty?: number, openDrawer?: boolean) => void;
  updateQty: (productId: number, qty: number) => void;
  removeItem: (productId: number) => void;
  clearCart: () => void;
  toggleFavorite: (productId: number) => void;
  totalItemsCount: number;
  subtotalCents: number;
}

const CartContext = createContext<CartContextValue | null>(null);
function readLocal<T>(key:string,fallback:T):T{try{const value=JSON.parse(localStorage.getItem(key)||'null');return Array.isArray(value)?value as T:fallback}catch{return fallback}}
function normalizeQty(product:Product,qty:number):number {
 if(!Number.isFinite(qty)||qty<=0)return 0;
 const scale=product.allow_fraction?100:1;
 const min=minimumQuantity(product);
 const max=product.allow_negative_stock?9999:Math.floor(Math.max(0,Number(product.available_stock)||0)*scale+1e-8)/scale;
 if(max<min)return 0;
 return Math.min(max,Math.max(min,Math.round(qty*scale)/scale));
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items,setItems]=useState<CartItem[]>(()=>readLocal<CartItem[]>('dc-cart-v1',[]).filter(i=>i?.product&&Number.isSafeInteger(i.product.id)&&Number.isFinite(i.product.effective_price_cents)&&Number.isFinite(i.qty)&&i.qty>0&&i.qty<=999999&&Math.abs(i.qty*100-Math.round(i.qty*100))<1e-6&&Number.isSafeInteger(i.product.effective_price_cents)&&i.product.effective_price_cents>=0));
  const [favorites,setFavorites]=useState<number[]>(()=>readLocal<number[]>('dc-favorites-v1',[]).filter(Number.isSafeInteger));
  useEffect(()=>{try{localStorage.setItem('dc-cart-v1',JSON.stringify(items));localStorage.setItem('dc-favorites-v1',JSON.stringify(favorites));}catch{}},[items,favorites]);
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  const addItem = (product: Product, qty = 1, openDrawer = true) => {
    const cleanQty=normalizeQty(product,qty);
    if(!cleanQty)return;
    setItems(prev=>{
      const idx=prev.findIndex(i=>i.product.id===product.id);
      if(idx<0)return [...prev,{product,qty:cleanQty}];
      const next=normalizeQty(product,prev[idx].qty+cleanQty);
      if(!next)return prev;
      return prev.map((item,i)=>i===idx?{product,qty:next}:item);
    });
    if (openDrawer) setDrawerOpen(true);
  };

  const updateQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      removeItem(productId);
      return;
    }
    setItems(prev=>prev.flatMap(i=>{if(i.product.id!==productId)return [i];const safe=normalizeQty(i.product,qty);return safe?[{...i,qty:safe}]:[];}));
  };

  const removeItem = (productId: number) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const clearCart = () => setItems([]);

  const toggleFavorite = (productId: number) => {
    setFavorites((prev) => (prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]));
  };

  const totalItemsCount = items.reduce((acc, i) => acc + (i.product.allow_fraction ? 1 : Math.round(i.qty)), 0);
  const subtotalCents = items.reduce((acc, i) => acc + lineTotalCents(i.product.effective_price_cents, i.qty), 0);

  return (
    <CartContext.Provider
      value={{
        items,
        favorites,
        isDrawerOpen,
        setDrawerOpen,
        addItem,
        updateQty,
        removeItem,
        clearCart,
        toggleFavorite,
        totalItemsCount,
        subtotalCents,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart deve ser usado dentro de CartProvider');
  return ctx;
}
