import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type Order } from '../api';
import { BookGrid } from '../components/BookList';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { OrderCard } from '../components/OrderCard';
import { Pagination } from '../components/Pagination';
import { PageSpinner } from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../lib/useAsync';

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const orders = useAsync(() => api.orders(page, 10), [page]);
  const recs = useAsync(() => api.recommendations(6), []);
  const toast = useToast();
  const nav = useNavigate();
  const { setServerCart } = useCart();
  const { refreshUser } = useAuth();
  const [confirm, setConfirm] = useState<Order | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [cancelError, setCancelError] = useState('');

  const buyAgain = async (o: Order) => {
    setBusyId(o.id);
    try {
      const r = await api.buyAgain(o.id);
      setServerCart(r.cart);
      if (r.skipped.length) toast.show(`${r.skipped.length} item(s) could not be added (out of stock)`, 'error');
      else toast.show('Items added to your cart', 'success');
      nav('/cart');
    } catch (e) {
      toast.show((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const doCancel = async () => {
    if (!confirm) return;
    setBusyId(confirm.id);
    setCancelError('');
    try {
      await api.cancelOrder(confirm.id);
      toast.show(`Order #${confirm.id} cancelled`, 'success');
      setConfirm(null);
      orders.reload();
      void refreshUser();
    } catch (e) {
      setCancelError((e as Error).message);
      orders.reload();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-4 lg:p-6">
      <h1 className="mb-6 text-2xl font-light">My Orders</h1>
      {orders.loading ? <PageSpinner label="Loading orders" /> : orders.error ? <ErrorState message={orders.error} onRetry={orders.reload} /> : !orders.data || orders.data.items.length === 0 ? (
        <EmptyState title="No orders yet" message="When you place an order it will show up here." action={<Link to="/" className="btn-primary">Start shopping</Link>} />
      ) : (
        <>
          <ul className="space-y-5">
            {orders.data.items.map((o) => <OrderCard key={o.id} order={o} busy={busyId === o.id} onBuyAgain={buyAgain} onCancel={(x) => { setCancelError(''); setConfirm(x); }} />)}
          </ul>
          <Pagination page={orders.data.page} totalPages={orders.data.totalPages} onChange={setPage} />
        </>
      )}
      {recs.data && recs.data.items.length > 0 && (
        <section className="mt-12" aria-labelledby="order-recs">
          <h2 id="order-recs" className="mb-5 text-2xl font-light">Recommended for You</h2>
          <BookGrid books={recs.data.items} />
        </section>
      )}
      <Modal open={!!confirm} title={`Cancel order #${confirm?.id ?? ''}?`} onClose={() => setConfirm(null)}
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setConfirm(null)}>Keep order</button>
          <button type="button" className="btn-danger" onClick={doCancel} disabled={busyId !== null}>Yes, cancel order</button>
        </>}>
        <p>Orders can be cancelled within 48 hours of placing. Your stock reservation is released, gift points are returned and any payment is refunded to your wallet.</p>
        {cancelError && <p role="alert" className="mt-3 text-badge">{cancelError}</p>}
      </Modal>
    </div>
  );
}
