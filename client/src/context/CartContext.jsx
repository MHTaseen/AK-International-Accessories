import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { getProductDisplayTitle } from '../utils/whatsapp.js';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingProduct, setPendingProduct] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 3200);
  }, []);

  const recordCartTrack = useCallback(async (product, guestInfo = null) => {
    const title = getProductDisplayTitle(product);
    try {
      const res = await fetch('/api/cart/track', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          productId: product.id,
          productTitle: title,
          categoryName: product.categoryName || '',
          customerName: guestInfo?.name || user?.name || '',
          customerEmail: guestInfo?.email || user?.email || '',
          customerPhone: guestInfo?.phone || user?.phone || '',
          customerAddress: guestInfo?.address || user?.address || '',
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: data.error || 'Could not record booking.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach server.' };
    }
  }, [user]);

  const addLocalItem = useCallback((product) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [{ product, quantity: 1 }, ...prev];
    });
  }, []);

  const bookProduct = useCallback(
    async (product) => {
      if (!user) {
        // Prompt guest for name & WhatsApp phone so Admin Tracker can contact them directly
        setPendingProduct(product);
        return;
      }
      addLocalItem(product);
      await recordCartTrack(product);
      showToast(`"${getProductDisplayTitle(product)}" added to your Cart & booked!`);
    },
    [user, addLocalItem, recordCartTrack, showToast]
  );

  const confirmGuestBooking = useCallback(
    async (guestInfo) => {
      if (!pendingProduct) return { ok: false, error: 'No product selected.' };
      const result = await recordCartTrack(pendingProduct, guestInfo);
      if (!result.ok) return result;
      addLocalItem(pendingProduct);
      const title = getProductDisplayTitle(pendingProduct);
      setPendingProduct(null);
      showToast(`"${title}" added to your Cart & booked!`);
      return { ok: true };
    },
    [pendingProduct, recordCartTrack, addLocalItem, showToast]
  );

  const removeFromCart = useCallback((productId) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      totalCount,
      drawerOpen,
      setDrawerOpen,
      pendingProduct,
      setPendingProduct,
      toastMessage,
      bookProduct,
      confirmGuestBooking,
      removeFromCart,
    }),
    [
      items,
      totalCount,
      drawerOpen,
      pendingProduct,
      toastMessage,
      bookProduct,
      confirmGuestBooking,
      removeFromCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
