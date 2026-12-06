import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, type Book, type Cart } from '../api';
import { buildCart } from '../lib/cartSummary';
import { useAuth } from './AuthContext';

interface GuestLine { book: Book; quantity: number }
interface CartCtx {
  cart: Cart;
  count: number;
  loading: boolean;
  busyBookId: number | null;
  addItem: (book: Book, quantity?: number) => Promise<void>;
  setQuantity: (bookId: number, quantity: number) => Promise<void>;
  removeItem: (bookId: number) => Promise<void>;
  applyCoupon: (code: string | null) => Promise<void>;
  /** Replace local state with a cart returned by the server (e.g. after buy-again). */
  setServerCart: (cart: Cart) => void;
  reload: () => Promise<void>;
  clearLocal: () => void;
}
const Ctx = createContext<CartCtx | null>(null);
const GUEST_KEY = 'bw_guest_cart';

function readGuest(): GuestLine[] {
  try { return JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]') as GuestLine[]; } catch { return []; }
}
const MAX_QTY = 20;

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [guest, setGuest] = useState<GuestLine[]>(readGuest);
  const [serverCart, setServerCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyBookId, setBusy] = useState<number | null>(null);
  const syncedFor = useRef<number | null>(null);

  useEffect(() => {
    try { localStorage.setItem(GUEST_KEY, JSON.stringify(guest)); } catch { /* ignore */ }
  }, [guest]);

  // Load / merge the server cart when a user logs in; drop it on logout.
  useEffect(() => {
    if (authLoading) return;
    if (!user) { syncedFor.current = null; setServerCart(null); return; }
    if (syncedFor.current === user.id) return;
    syncedFor.current = user.id;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        let cart = await api.getCart();
        const local = readGuest();
        if (local.length) {
          const merged = new Map<number, number>();
          cart.items.forEach((i) => merged.set(i.book.id, i.quantity));
          local.forEach((l) => merged.set(l.book.id, Math.min(MAX_QTY, (merged.get(l.book.id) ?? 0) + l.quantity)));
          cart = await api.replaceCart(
            [...merged].map(([bookId, quantity]) => ({ bookId, quantity })),
            cart.summary.couponCode ?? null,
          );
          setGuest([]);
        }
        if (!cancelled) setServerCart(cart);
      } catch {
        /* cart stays empty; pages show their own errors */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user, authLoading]);

  const guestCart = useMemo(() => buildCart(guest, null), [guest]);
  const cart: Cart = useMemo(
    () => (user ? serverCart ?? { items: [], summary: buildCart([]).summary } : guestCart),
    [user, serverCart, guestCart],
  );

  const addItem = useCallback(async (book: Book, quantity = 1) => {
    if (!user) {
      setGuest((g) => {
        const line = g.find((l) => l.book.id === book.id);
        if (line) return g.map((l) => (l === line ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + quantity) } : l));
        return [...g, { book, quantity }];
      });
      return;
    }
    setBusy(book.id);
    try { setServerCart(await api.addCartItem(book.id, quantity)); } finally { setBusy(null); }
  }, [user]);

  const setQuantity = useCallback(async (bookId: number, quantity: number) => {
    const q = Math.min(MAX_QTY, Math.max(1, quantity));
    if (!user) { setGuest((g) => g.map((l) => (l.book.id === bookId ? { ...l, quantity: q } : l))); return; }
    setBusy(bookId);
    try { setServerCart(await api.updateCartItem(bookId, q)); } finally { setBusy(null); }
  }, [user]);

  const removeItem = useCallback(async (bookId: number) => {
    if (!user) { setGuest((g) => g.filter((l) => l.book.id !== bookId)); return; }
    setBusy(bookId);
    try { setServerCart(await api.removeCartItem(bookId)); } finally { setBusy(null); }
  }, [user]);

  const applyCoupon = useCallback(async (code: string | null) => {
    if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Please log in to apply a coupon');
    const current = serverCart ?? (await api.getCart());
    setServerCart(await api.replaceCart(
      current.items.map((i) => ({ bookId: i.book.id, quantity: i.quantity })),
      code,
    ));
  }, [user, serverCart]);

  const reload = useCallback(async () => {
    if (user) setServerCart(await api.getCart());
  }, [user]);
  const clearLocal = useCallback(() => {
    setGuest([]);
    setServerCart((c) => (c ? { items: [], summary: buildCart([]).summary } : c));
  }, []);

  const value = useMemo<CartCtx>(() => ({
    cart, count: cart.summary.itemCount, loading, busyBookId, addItem, setQuantity, removeItem,
    applyCoupon, setServerCart, reload, clearLocal,
  }), [cart, loading, busyBookId, addItem, setQuantity, removeItem, applyCoupon, reload, clearLocal]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCart must be used inside CartProvider');
  return c;
}
