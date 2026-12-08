import React, { createContext, useContext, useState } from 'react';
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

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  const addItem = (product: Product, qty = 1, openDrawer = true) => {
    const cleanQty = product.allow_fraction
      ? Math.max(0.1, Math.round(qty * 100) / 100)
      : Math.max(1, Math.round(qty));
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        const maxQty = product.allow_negative_stock ? 9999 : product.available_stock;
        const newQty = Math.min(maxQty, Math.round((next[idx].qty + cleanQty) * 100) / 100);
        next[idx] = { ...next[idx], qty: Math.max(product.allow_fraction ? 0.1 : 1, newQty) };
        return next;
      }
      const safeQty = product.allow_negative_stock ? cleanQty : Math.min(product.available_stock, cleanQty);
      if (safeQty <= 0) return prev;
      return [...prev, { product, qty: safeQty }];
    });
    if (openDrawer) setDrawerOpen(true);
  };

  const updateQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      removeItem(productId);
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.product.id !== productId) return i;
        const max = i.product.allow_negative_stock ? 9999 : i.product.available_stock;
        const clamped = Math.min(max, i.product.allow_fraction ? Math.round(qty * 100) / 100 : Math.round(qty));
        return { ...i, qty: Math.max(i.product.allow_fraction ? 0.1 : 1, clamped) };
      })
    );
  };

  const removeItem = (productId: number) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const clearCart = () => setItems([]);

  const toggleFavorite = (productId: number) => {
    setFavorites((prev) => (prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]));
  };

  const totalItemsCount = items.reduce((acc, i) => acc + (i.product.allow_fraction ? 1 : Math.round(i.qty)), 0);
  const subtotalCents = items.reduce((acc, i) => acc + Math.round(i.product.effective_price_cents * i.qty), 0);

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
