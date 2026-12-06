import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError, type Address } from '../api';
import { AddressForm, clearAddressErrors, emptyAddress, toAddressInput, validateAddress, type AddressDraft } from '../components/AddressForm';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { CartLine } from '../components/CartLine';
import { EmptyState } from '../components/EmptyState';
import { CardIcon } from '../components/Icons';
import { PageSpinner, Spinner } from '../components/Spinner';
import { SummaryPanel } from '../components/SummaryPanel';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { maxRedeemable } from '../lib/cartSummary';
import { useAsync } from '../lib/useAsync';

export default function CheckoutPage() {
  const { user } = useAuth();
  const { cart, loading, busyBookId, setQuantity, removeItem, applyCoupon, reload } = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const addrs = useAsync(() => api.addresses(), []);
  const saved: Address[] = useMemo(() => addrs.data?.items ?? [], [addrs.data]);

  const [useSaved, setUseSaved] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<AddressDraft>(emptyAddress(user?.email));
  const [errors, setErrors] = useState<ReturnType<typeof validateAddress>>({});
  const [usePoints, setUsePoints] = useState(false);
  const [points, setPoints] = useState(0);
  const [couponError, setCouponError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!addrs.data) return;
    if (saved.length === 0) { setUseSaved(false); return; }
    setSelected((s) => s ?? (saved.find((a) => a.isDefault) ?? saved[0]).id);
  }, [addrs.data, saved]);

  const summary = cart.summary;
  const balance = user?.giftPoints ?? 0;
  const maxPts = maxRedeemable(balance, summary.total);
  const applied = usePoints ? Math.min(points, maxPts) : 0;
  const total = Math.round((summary.total - applied) * 100) / 100;

  if (loading || addrs.loading) return <PageSpinner label="Loading checkout" />;
  if (cart.items.length === 0) {
    return <EmptyState title="Your cart is empty" message="Add some books before checking out." action={<Link to="/" className="btn-primary">Continue your Shopping</Link>} />;
  }

  const pay = async () => {
    setFormError('');
    setBusy(true);
    try {
      let addressId = selected;
      if (!useSaved || addressId === null) {
        const errs = validateAddress(draft);
        setErrors(errs);
        if (Object.keys(errs).length) { setBusy(false); setFormError('Please correct the highlighted address fields.'); return; }
        addressId = (await api.createAddress(toAddressInput(draft))).id;
      }
      const order = await api.createOrder({ addressId, giftPointsToRedeem: applied });
      await reload();
      nav(`/payment/${order.id}`, { replace: true });
    } catch (e) {
      const err = e as ApiError;
      setFormError(err.message);
      if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
        const fe: Record<string, string> = {};
        for (const d of err.details as { field?: string; message?: string }[]) if (d.field) fe[d.field] = d.message ?? 'Invalid';
        setErrors(fe);
      }
    } finally {
      setBusy(false);
    }
  };

  const coupon = async (code: string | null) => {
    setCouponError('');
    try { await applyCoupon(code); if (code) toast.show('Coupon applied', 'success'); } catch (e) { setCouponError((e as Error).message); throw e; }
  };

  return (
    <div className="mx-auto max-w-[1500px] p-4 lg:p-6">
      <Breadcrumbs trail={[{ label: 'Home', to: '/' }, { label: 'Cart', to: '/cart' }, { label: 'Checkout' }]} />
      <h1 className="mb-4 text-2xl font-light">Shopping Cart</h1>
      <ul className="grid gap-8 bg-surface p-6 md:grid-cols-2 xl:grid-cols-3" aria-label="Items to purchase">
        {cart.items.map((it) => (
          <CartLine key={it.book.id} item={it} busy={busyBookId === it.book.id}
            onQuantity={(q) => void setQuantity(it.book.id, q).catch((e: Error) => toast.show(e.message, 'error'))}
            onRemove={() => void removeItem(it.book.id).catch((e: Error) => toast.show(e.message, 'error'))} />
        ))}
      </ul>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="addr-h" className="bg-surface p-6">
          <h2 id="addr-h" className="mb-4 text-xl font-light">Address</h2>
          {saved.length > 0 && (
            <label className="mb-5 flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={useSaved} onChange={(e) => setUseSaved(e.target.checked)} />
              Use Saved Address
            </label>
          )}
          {useSaved && saved.length > 0 ? (
            <fieldset className="space-y-3">
              <legend className="sr-only">Saved addresses</legend>
              {saved.map((a) => (
                <label key={a.id} className={`flex cursor-pointer items-start gap-3 border p-4 text-sm ${selected === a.id ? 'border-primary bg-field' : 'border-line'}`}>
                  <input type="radio" name="address" className="mt-1 accent-primary" checked={selected === a.id} onChange={() => setSelected(a.id)} />
                  <span>
                    <strong>{a.firstName} {a.lastName}</strong>{a.isDefault && <span className="ml-2 text-xs text-primary">Default</span>}<br />
                    {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.pin}, {a.country}<br />
                    <span className="text-muted">{a.phoneCode} {a.phone}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            <AddressForm value={draft} errors={errors} onChange={(p) => { setDraft((d) => ({ ...d, ...p })); setErrors((er) => clearAddressErrors(er, p)); }} />
          )}
        </section>

        <SummaryPanel summary={summary} pointsDiscount={applied} total={total}
          onApplyCoupon={(c) => coupon(c)} onRemoveCoupon={() => coupon(null)} couponError={couponError}>
          <div className="mb-4 border-t border-line pt-3 text-sm">
            <label className="flex cursor-pointer items-center gap-3">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={usePoints} disabled={balance === 0} onChange={(e) => { setUsePoints(e.target.checked); setPoints(maxPts); }} />
              Redeem gift points <span className="text-muted">(balance: {balance} points = ₹{balance})</span>
            </label>
            {usePoints && (
              <div className="mt-3 flex items-end gap-3">
                <div className="flex-1">
                  <label htmlFor="points" className="mb-1 block text-xs">Points to redeem (max {maxPts})</label>
                  <input id="points" type="number" min={0} max={maxPts} className="input" value={points}
                    onChange={(e) => setPoints(Math.max(0, Math.min(maxPts, Math.floor(Number(e.target.value) || 0))))} />
                </div>
                <button type="button" className="btn-secondary" onClick={() => setPoints(maxPts)}>Use max</button>
              </div>
            )}
          </div>
          {formError && <p role="alert" className="mb-3 border-l-4 border-badge bg-badge/10 px-3 py-2 text-sm">{formError}</p>}
          <button type="button" className="btn-primary ml-auto flex min-w-40 justify-between" onClick={pay} disabled={busy}>
            {busy ? <><Spinner label="Placing order" /> Placing order...</> : <>Pay Now <CardIcon width={18} height={18} /></>}
          </button>
        </SummaryPanel>
      </div>
    </div>
  );
}
