import { useState, type FormEvent, type ReactNode } from 'react';
import type { PriceSummary } from '../api';
import { formatINR2 } from '../lib/format';
import { Spinner } from './Spinner';

interface Props {
  summary: PriceSummary;
  /** Extra discount from redeemed gift points. */
  pointsDiscount?: number;
  /** Final amount to show (defaults to summary.total). */
  total?: number;
  onApplyCoupon?: (code: string) => Promise<void>;
  onRemoveCoupon?: () => Promise<void>;
  couponError?: string;
  children?: ReactNode;
  illustration?: boolean;
}

export function SummaryPanel({ summary, pointsDiscount = 0, total, onApplyCoupon, onRemoveCoupon, couponError, children, illustration = true }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !onApplyCoupon) return;
    setBusy(true);
    try { await onApplyCoupon(code.trim()); setCode(''); } catch { /* error surfaced by parent */ } finally { setBusy(false); }
  };
  const discount = summary.couponDiscount + pointsDiscount;
  const row = 'flex items-center justify-between py-2 text-sm';
  return (
    <section aria-labelledby="grand-total" className="flex gap-6 bg-surface p-6">
      {illustration && (
        <div aria-hidden="true" className="hidden w-40 shrink-0 bg-books bg-cover sm:block lg:w-44" style={{ backgroundAttachment: 'scroll', backgroundPosition: '22% center' }} />
      )}
      <div className="min-w-0 flex-1">
        <h2 id="grand-total" className="mb-4 text-xl font-light">Grand Total</h2>
        <dl>
          <div className={row}><dt>Price ({summary.itemCount} {summary.itemCount === 1 ? 'item' : 'items'})</dt><dd>{formatINR2(summary.subtotal)}</dd></div>
          <div className={row}><dt>Tax</dt><dd>{formatINR2(summary.tax)}</dd></div>
          <div className={`${row} border-b border-line`}><dt>Delivery Charges</dt><dd>{summary.deliveryCharge === 0 ? 'Free' : formatINR2(summary.deliveryCharge)}</dd></div>
        </dl>
        {onApplyCoupon && (
          <form onSubmit={submit} className="mt-4 flex items-stretch gap-0" aria-label="Apply coupon">
            <label htmlFor="coupon" className="sr-only">Coupon code</label>
            <input id="coupon" className="min-w-0 flex-1 border-b border-line bg-transparent px-1 text-sm placeholder:text-muted focus:outline focus:outline-2 focus:outline-primary" placeholder="Apply Coupon" value={code} onChange={(e) => setCode(e.target.value)} />
            <button type="submit" className="btn-primary !py-2" disabled={busy || !code.trim()}>{busy ? <Spinner label="Applying" /> : 'Apply'}</button>
          </form>
        )}
        {couponError && <p role="alert" className="mt-1 text-xs text-badge">{couponError}</p>}
        {summary.couponCode && (
          <p className="mt-2 text-xs text-muted">
            Coupon <strong>{summary.couponCode}</strong> applied.{' '}
            {onRemoveCoupon && <button type="button" className="link" onClick={() => void onRemoveCoupon()}>Remove</button>}
          </p>
        )}
        <dl>
          <div className={`${row} mt-2`}><dt>Discount</dt><dd>{formatINR2(discount)}</dd></div>
          <div className="flex items-center justify-between border-t border-line py-4 text-base font-semibold"><dt>Total Amount</dt><dd data-testid="total-amount">{formatINR2(total ?? summary.total)}</dd></div>
        </dl>
        {children}
      </div>
    </section>
  );
}
