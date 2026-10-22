import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { useAuth } from './AuthContext';
import type { Cart } from './types';

type CartContextValue = {
  cart: Cart | null;
  loading: boolean;
  refresh: () => Promise<Cart>;
  addItem: (productId: string, quantity: number) => Promise<Cart>;
  updateItem: (productId: string, quantity: number) => Promise<Cart>;
  removeItem: (productId: string) => Promise<Cart>;
  clearLocal: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const data = await api<{ cart: Cart }>('/cart');
      setCart(data.cart);
      return data.cart;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user) {
      setCart(null);
      return;
    }
    refresh().catch(() => setCart(null));
  }, [user]);

  async function addItem(productId: string, quantity: number) {
    const data = await api<{ cart: Cart }>('/cart/items', {
      method: 'POST',
      body: { productId, quantity },
    });
    setCart(data.cart);
    return data.cart;
  }

  async function updateItem(productId: string, quantity: number) {
    const data = await api<{ cart: Cart }>(`/cart/items/${productId}`, {
      method: 'PATCH',
      body: { quantity },
    });
    setCart(data.cart);
    return data.cart;
  }

  async function removeItem(productId: string) {
    const data = await api<{ cart: Cart }>(`/cart/items/${productId}`, { method: 'DELETE' });
    setCart(data.cart);
    return data.cart;
  }

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        refresh,
        addItem,
        updateItem,
        removeItem,
        clearLocal: () =>
          setCart({ items: [], itemCount: 0, subtotalCents: 0, hasIssues: false, expiresAt: null }),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart deve ser usado dentro de CartProvider.');
  return context;
}
