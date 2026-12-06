import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { CoverImage } from '../components/CoverImage';
import { ErrorState } from '../components/EmptyState';
import { BookIcon, CheckIcon } from '../components/Icons';
import { PageSpinner } from '../components/Spinner';
import { PriceTag } from '../components/PriceTag';
import { formatDateTime, formatDeliveryDate, formatINR2 } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export default function ConfirmationPage() {
  const orderId = Number(useParams().orderId);
  const { data: order, loading, error, reload } = useAsync(() => api.order(orderId), [orderId]);
  if (loading) return <PageSpinner label="Loading your order" />;
  if (error || !order) return <ErrorState message={error ?? 'Order not found'} onRetry={reload} />;
  const paid = order.status !== 'PLACED' && order.status !== 'CANCELLED';

  return (
    <div className="bg-books flex min-h-[calc(100vh-49px)] items-center justify-center p-4">
      <section className="w-full max-w-3xl bg-surface p-6 text-center shadow-2xl sm:p-10" aria-labelledby="done-h">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#0ae53a] text-black" aria-hidden="true"><CheckIcon width={28} height={28} /></div>
        <h1 id="done-h" className="mx-auto mt-8 max-w-xs text-xl font-light">
          {paid ? 'Your purchase of the following reads is successful' : `Order #${order.id} is ${order.status.toLowerCase()}`}
        </h1>
        <ul className="mt-8 grid gap-6 text-left sm:grid-cols-2" aria-label="Purchased books">
          {order.items.map((it) => (
            <li key={it.bookId} className="flex gap-4 text-sm">
              <CoverImage src={it.book?.coverImageUrl ?? ''} title={it.title} className="w-24 shrink-0 sm:w-28" />
              <div className="min-w-0">
                <h2 className="text-lg font-light">{it.title}</h2>
                {it.book && <p className="mt-1">by <Link to={`/?brand=${it.book.author.id}`} className="link">{it.book.author.name}</Link></p>}
                {it.book && <p className="mt-2 text-muted">{it.book.description}</p>}
                {it.book && <p className="mt-2">{it.book.format}</p>}
                {it.book && <p>{it.book.categories.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link to={`/?category=${c.slug}`} className="link">{c.name}</Link></span>)}</p>}
                <div className="mt-2"><PriceTag price={it.price} deliveryDate={order.expectedDelivery} />{it.quantity > 1 && <span className="text-xs text-muted">Quantity: {it.quantity}</span>}</div>
              </div>
            </li>
          ))}
        </ul>
        <dl className="mx-auto mt-8 grid max-w-md grid-cols-2 gap-x-6 gap-y-2 border-t border-line pt-6 text-left text-sm">
          <dt className="text-muted">Order number</dt><dd className="font-semibold">#{order.id}</dd>
          <dt className="text-muted">Placed on</dt><dd>{formatDateTime(order.placedAt)}</dd>
          <dt className="text-muted">Amount paid</dt><dd className="font-semibold">{formatINR2(order.total)}</dd>
          {order.payment && <><dt className="text-muted">Payment</dt><dd>{order.payment.method.replace('_', ' ').toLowerCase()} {order.payment.maskedReference && order.payment.maskedReference !== 'WALLET' ? order.payment.maskedReference : ''}</dd></>}
          <dt className="text-muted">Expected delivery</dt><dd>{formatDeliveryDate(order.expectedDelivery)}</dd>
          <dt className="text-muted">Ship to</dt><dd>{order.shippingAddress.firstName} {order.shippingAddress.lastName}, {order.shippingAddress.city} {order.shippingAddress.pin}</dd>
          {order.giftPointsEarned > 0 && <><dt className="text-muted">Gift points earned</dt><dd>{order.giftPointsEarned}</dd></>}
        </dl>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn-primary">Continue your Shopping <BookIcon width={18} height={18} /></Link>
          <Link to="/orders" className="btn-secondary">View my orders</Link>
        </div>
      </section>
    </div>
  );
}
