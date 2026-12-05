'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
  useRef,
} from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  addCartItem as addServerCartItem,
  clearServerCart,
  fetchCart,
  mergeGuestCart,
  removeCartItem as removeServerCartItem,
  updateCartItem as updateServerCartItem,
  type CartApiResponse,
} from '@/lib/api';

export interface CartItem {
  id?: number;
  variantId: number;
  productId: number;
  productSlug: string;
  productName: string;
  brandName: string;
  imageUrl: string | null;
  variantLabel: string;
  price: number;
  discountAmount: number;
  discountedSubtotal: number;
  discountPercent: number;
  discountKind: string;
  quantity: number;
  stock: number;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  totalPrice: number;
  totalDiscount: number;
  loading: boolean;
  addItem: (item: Omit<CartItem, 'quantity' | 'id' | 'discountAmount' | 'discountedSubtotal' | 'discountPercent' | 'discountKind'>) => Promise<void>;
  removeItem: (variantId: number) => Promise<void>;
  updateQuantity: (variantId: number, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  refreshCart: () => Promise<void>;
  getQuantityInCart: (variantId: number) => number;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = 'sportshop_cart_v1';

function mapServerCart(data: CartApiResponse): CartItem[] {
  return data.items.map((item) => ({
    id: item.id,
    variantId: item.variant_id,
    productId: 0,
    productSlug: item.product_slug,
    productName: item.product_name,
    brandName: item.brand_name,
    imageUrl: item.image_url,
    variantLabel: item.variant_label,
    price: Number(item.price),
    discountAmount: Number(item.discount_amount ?? 0),
    discountedSubtotal: Number(item.discounted_subtotal ?? Number(item.price) * item.quantity),
    discountPercent: Number(item.discount_percent ?? 0),
    discountKind: item.discount_kind ?? '',
    quantity: item.quantity,
    stock: item.stock,
  }));
}

function readGuestCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): CartItem[] => {
      if (!item || typeof item !== 'object') return [];
      const record = item as Partial<CartItem> & { variant_id?: number | string };
      const variantId = Number(record.variantId ?? record.variant_id);
      const quantity = Number(record.quantity);
      if (!Number.isInteger(variantId) || variantId <= 0 ||
          !Number.isInteger(quantity) || quantity <= 0) return [];
      const price = Number(record.price ?? 0);
      return [{
        ...record,
        variantId,
        quantity,
        price,
        discountAmount: Number(record.discountAmount ?? 0),
        discountedSubtotal: Number(record.discountedSubtotal ?? price * quantity),
        discountPercent: Number(record.discountPercent ?? 0),
        discountKind: record.discountKind ?? '',
      } as CartItem];
    });
  } catch {
    return [];
  }
}

function writeGuestCart(items: CartItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('Could not persist guest cart:', error);
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { token, loading: authLoading } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const previousTokenRef = useRef<string | null>(token);
  const skipGuestPersistRef = useRef(false);

  const refreshServerCart = useCallback(async (authToken: string) => {
    const data = await fetchCart(authToken);
    setItems(mapServerCart(data));
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    if (previousTokenRef.current && !token) {
      skipGuestPersistRef.current = true;
    }
    previousTokenRef.current = token;
    const sync = async () => {
      setLoading(true);
      try {
        if (token) {
          const guestItems = readGuestCart();
          if (guestItems.length) {
            await mergeGuestCart(token, guestItems.map((item) => ({
              variant_id: item.variantId,
              quantity: item.quantity,
            })));
            localStorage.removeItem(STORAGE_KEY);
          }
          const data = await fetchCart(token);
          if (active) setItems(mapServerCart(data));
        } else {
          if (active) setItems(readGuestCart());
        }
      } catch (error) {
        console.error('Cart synchronization failed:', error);
        if (active && !token) setItems(readGuestCart());
      } finally {
        if (active) setLoading(false);
      }
    };
    void sync();
    return () => { active = false; };
  }, [token, authLoading]);

  useEffect(() => {
    if (!token || authLoading) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') {
        void refreshServerCart(token).catch((error) =>
          console.error('Cart refresh failed:', error)
        );
      }
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [token, authLoading, refreshServerCart]);

  useEffect(() => {
    if (skipGuestPersistRef.current) {
      skipGuestPersistRef.current = false;
      return;
    }
    if (loading || token) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, loading, token]);

  const addItem = async (newItem: Omit<CartItem, 'quantity' | 'id' | 'discountAmount' | 'discountedSubtotal' | 'discountPercent' | 'discountKind'>) => {
    if (token) {
      await addServerCartItem(token, newItem.variantId, 1);
      await refreshServerCart(token);
      return;
    }
    const existing = items.find((item) => item.variantId === newItem.variantId);
    const nextItems = existing
      ? items.map((item) => item.variantId === newItem.variantId
          ? { ...item, quantity: Math.min(item.quantity + 1, item.stock), discountAmount: 0, discountedSubtotal: item.price * Math.min(item.quantity + 1, item.stock), discountPercent: 0, discountKind: '' }
          : item)
       : [...items, { ...newItem, discountAmount: 0, discountedSubtotal: newItem.price, discountPercent: 0, discountKind: '', quantity: 1 }];
    writeGuestCart(nextItems);
    setItems(nextItems);
  };

  const removeItem = async (variantId: number) => {
    if (token) {
      const item = items.find((entry) => entry.variantId === variantId);
      if (!item?.id) return;
      await removeServerCartItem(token, item.id);
      await refreshServerCart(token);
      return;
    }
    const nextItems = items.filter((item) => item.variantId !== variantId);
    writeGuestCart(nextItems);
    setItems(nextItems);
  };

  const updateQuantity = async (variantId: number, quantity: number) => {
    if (quantity <= 0) return removeItem(variantId);
    if (token) {
      const item = items.find((entry) => entry.variantId === variantId);
      if (!item?.id) return;
      await updateServerCartItem(token, item.id, quantity);
      await refreshServerCart(token);
      return;
    }
    const nextItems = items.map((item) =>
      item.variantId === variantId ? { ...item, quantity: Math.min(quantity, item.stock), discountedSubtotal: item.price * Math.min(quantity, item.stock), discountAmount: 0, discountPercent: 0, discountKind: '' } : item
    );
    writeGuestCart(nextItems);
    setItems(nextItems);
  };

  const clearCart = async () => {
    if (token) {
      await clearServerCart(token);
      await refreshServerCart(token);
      return;
    }
    writeGuestCart([]);
    setItems([]);
  };

  const refreshCart = useCallback(async () => {
    if (token) await refreshServerCart(token);
  }, [token, refreshServerCart]);

  const getQuantityInCart = (variantId: number) =>
    items.find((item) => item.variantId === variantId)?.quantity ?? 0;

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = items.reduce((sum, item) => sum + item.discountedSubtotal, 0);
  const totalDiscount = items.reduce((sum, item) => sum + item.discountAmount, 0);

  return (
    <CartContext.Provider value={{
      items, totalItems, totalPrice, totalDiscount, loading,
      addItem, removeItem, updateQuantity, clearCart,
      refreshCart,
      getQuantityInCart,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider');
  return context;
}
