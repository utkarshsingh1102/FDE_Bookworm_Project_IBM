import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { BookGrid } from '../components/BookList';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { CartLine } from '../components/CartLine';
import { EmptyState } from '../components/EmptyState';
import { PageSpinner } from '../components/Spinner';
import { SummaryPanel } from '../components/SummaryPanel';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../lib/useAsync';

export default function CartPage() {
  const { user } = useAuth();
  const { cart, loading, busyBookId, setQuantity, removeItem, applyCoupon } = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const [couponError, setCouponError] = useState('');
  const recs = useAsync(() => (user ? api.recommendations(6) : Promise.resolve(null)), [user?.id]);

  const guard = async (fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { toast.show((e as Error).message, 'error'); }
  };

  const coupon = async (code: string | null) => {
    setCouponError('');
    try { await applyCoupon(code); if (code) toast.show('Coupon applied', 'success'); } catch (e) {
      const msg = (e as Error).message;
      setCouponError(msg);
      throw e;
    }
  };

  const checkout = () => (user ? nav('/checkout') : nav('/login', { state: { from: '/checkout' } }));

  if (loading) return <PageSpinner label="Loading your cart" />;

  return (
    <div className="mx-auto max-w-[1400px] p-4 lg:p-6">
      <Breadcrumbs trail={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
      <h1 className="mb-4 text-2xl font-light">Shopping Cart</h1>
      {cart.items.length === 0 ? (
        <EmptyState title="Your cart is empty" message="Add some books and they will show up here." action={<Link to="/" className="btn-primary">Continue your Shopping</Link>} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_520px]">
          <ul className="grid content-start gap-8 bg-surface p-6 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2" aria-label="Items in your cart">
            {cart.items.map((it) => (
              <CartLine key={it.book.id} item={it} busy={busyBookId === it.book.id}
                onQuantity={(q) => guard(() => setQuantity(it.book.id, q))}
                onRemove={() => guard(() => removeItem(it.book.id))} />
            ))}
          </ul>
          <div className="space-y-4">
            <SummaryPanel summary={cart.summary}
              onApplyCoupon={user ? (c) => coupon(c) : undefined}
              onRemoveCoupon={user ? () => coupon(null) : undefined}
              couponError={couponError}>
              {!user && <p className="mb-3 text-xs text-muted">Log in to apply a coupon and check out.</p>}
              <button type="button" className="btn-primary w-full justify-between" onClick={checkout}>
                {user ? 'Proceed to Checkout' : 'Log in to Checkout'}
              </button>
            </SummaryPanel>
          </div>
        </div>
      )}
      {user && recs.data && recs.data.items.length > 0 && (
        <section className="mt-12" aria-labelledby="cart-recs">
          <h2 id="cart-recs" className="mb-5 text-2xl font-light">{recs.data.basedOn === 'ORDER_HISTORY' ? 'Recommended based on your orders' : 'Popular right now'}</h2>
          <BookGrid books={recs.data.items} />
        </section>
      )}
    </div>
  );
}
