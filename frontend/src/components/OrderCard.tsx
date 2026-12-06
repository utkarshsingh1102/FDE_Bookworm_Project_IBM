import { Link } from 'react-router-dom';
import type { Order, OrderStatus } from '../api';
import { formatDateTime, formatDeliveryDate, formatINR2 } from '../lib/format';
import { CoverImage } from './CoverImage';
import { Spinner } from './Spinner';

const statusStyle: Record<OrderStatus, string> = {
  PLACED: 'bg-primary/20 text-link',
  PAID: 'bg-ok/20 text-ok',
  SHIPPED: 'bg-ok/20 text-ok',
  DELIVERED: 'bg-ok/20 text-ok',
  CANCELLED: 'bg-badge/20 text-badge',
};

interface Props {
  order: Order;
  busy?: boolean;
  onBuyAgain: (o: Order) => void;
  onCancel: (o: Order) => void;
}

export function OrderCard({ order, busy, onBuyAgain, onCancel }: Props) {
  return (
    <li className="bg-surface p-5" aria-label={`Order ${order.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3 text-sm">
        <div>
          <p className="text-lg font-light">Order #{order.id}</p>
          <p className="text-muted">Placed on {formatDateTime(order.placedAt)}</p>
        </div>
        <div className="text-right">
          <span className={`inline-block px-2 py-1 text-xs font-semibold ${statusStyle[order.status]}`} data-testid="order-status">{order.status}</span>
          <p className="mt-1 font-semibold">{formatINR2(order.total)}</p>
          {order.status !== 'CANCELLED' && order.expectedDelivery && <p className="text-xs text-muted">Delivery by {formatDeliveryDate(order.expectedDelivery)}</p>}
        </div>
      </div>
      <ul className="my-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {order.items.map((it) => (
          <li key={it.bookId} className="flex gap-3 text-sm">
            <Link to={`/books/${it.bookId}`} aria-label={`View ${it.title}`}><CoverImage src={it.book?.coverImageUrl ?? ''} title={it.title} className="w-16" /></Link>
            <div>
              <Link to={`/books/${it.bookId}`} className="font-semibold hover:underline">{it.title}</Link>
              {it.book && <p className="text-muted">by {it.book.author.name}</p>}
              <p>{formatINR2(it.price)} &times; {it.quantity}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary !py-2" disabled={busy} onClick={() => onBuyAgain(order)}>Buy it again</button>
        {order.status === 'PLACED' && <Link to={`/payment/${order.id}`} className="btn-secondary !py-2">Complete payment</Link>}
        {order.canCancel && (
          <>
            <button type="button" className="btn-danger !py-2" disabled={busy} onClick={() => onCancel(order)}>
              {busy ? <Spinner label="Cancelling" /> : 'Cancel order'}
            </button>
            {order.cancellableUntil && <span className="text-xs text-muted">Cancel until {formatDateTime(order.cancellableUntil)}</span>}
          </>
        )}
        {order.status === 'CANCELLED' && order.cancelledAt && <span className="text-xs text-muted">Cancelled on {formatDateTime(order.cancelledAt)}{order.payment?.status === 'REFUNDED' ? ' (refunded)' : ''}</span>}
      </div>
    </li>
  );
}
