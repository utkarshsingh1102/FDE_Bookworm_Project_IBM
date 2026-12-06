import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, type PaymentMethod } from '../api';
import { ErrorState } from '../components/EmptyState';
import { PaymentPanel, type PaymentDetails } from '../components/PaymentPanel';
import { PageSpinner } from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useAsync } from '../lib/useAsync';

export default function PaymentPage() {
  const orderId = Number(useParams().orderId);
  const nav = useNavigate();
  const { refreshUser } = useAuth();
  const { reload } = useCart();
  const order = useAsync(() => api.order(orderId), [orderId]);
  const methods = useAsync(() => api.paymentMethods(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (order.loading || methods.loading) return <PageSpinner label="Loading payment" />;
  if (order.error || !order.data) return <ErrorState message={order.error ?? 'Order not found'} onRetry={order.reload} />;
  if (order.data.status !== 'PLACED') return <Navigate to={order.data.status === 'CANCELLED' ? '/orders' : `/confirmation/${orderId}`} replace />;

  const pay = async (method: PaymentMethod, details?: PaymentDetails) => {
    setBusy(true);
    setError('');
    try {
      await api.pay({ orderId, method, details });
      await Promise.all([refreshUser(), reload()]);
      nav(`/confirmation/${orderId}`, { replace: true });
    } catch (e) {
      const err = e as ApiError;
      if (err.code === 'PAYMENT_DECLINED') setError(`Payment declined: ${err.message}. Your order is still on hold, so you can try another method.`);
      else if (err.code === 'INVALID_STATE') nav(`/confirmation/${orderId}`, { replace: true });
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-books flex min-h-[calc(100vh-49px)] items-center justify-center p-4">
      <PaymentPanel amount={order.data.total} walletBalance={methods.data?.walletBalance ?? 0} busy={busy} error={error} onPay={pay} onMethodChange={() => setError('')} />
    </div>
  );
}
