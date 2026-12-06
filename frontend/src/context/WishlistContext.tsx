import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Book } from '../api';

interface WishCtx {
  items: Book[];
  has: (id: number) => boolean;
  toggle: (book: Book) => boolean;
  remove: (id: number) => void;
}
const Ctx = createContext<WishCtx | null>(null);
const KEY = 'bw_wishlist';

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Book[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Book[]; } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ignore */ }
  }, [items]);
  const has = useCallback((id: number) => items.some((b) => b.id === id), [items]);
  const toggle = useCallback((book: Book) => {
    const exists = items.some((b) => b.id === book.id);
    setItems((l) => (exists ? l.filter((b) => b.id !== book.id) : [...l, book]));
    return !exists;
  }, [items]);
  const remove = useCallback((id: number) => setItems((l) => l.filter((b) => b.id !== id)), []);
  const value = useMemo(() => ({ items, has, toggle, remove }), [items, has, toggle, remove]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useWishlist() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useWishlist must be used inside WishlistProvider');
  return c;
}
