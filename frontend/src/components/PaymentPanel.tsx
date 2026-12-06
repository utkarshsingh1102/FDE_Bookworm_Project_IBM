import { useState, type FormEvent } from 'react';
import type { PaymentMethod, PaymentRequest } from '../api';
import { formatCardNumber, formatExpiry, isCardNumberValid, isCvvValid, isExpiryValid, isUpiValid } from '../lib/validation';
import { formatINR } from '../lib/format';
import { CardIcon } from './Icons';
import { Spinner } from './Spinner';
import { TextField } from './FormField';

const TABS: { method: PaymentMethod; label: string }[] = [
  { method: 'CREDIT_CARD', label: 'Credit Card' },
  { method: 'DEBIT_CARD', label: 'Debit card' },
  { method: 'UPI', label: 'UPI' },
  { method: 'WALLET', label: 'Wallet' },
];

export type PaymentDetails = NonNullable<PaymentRequest['details']>;

export interface CardErrors { cardNumber?: string; nameOnCard?: string; cvv?: string; expiry?: string }

export function validateCard(v: { cardNumber: string; nameOnCard: string; cvv: string; expiry: string }, now = new Date()): CardErrors {
  const e: CardErrors = {};
  if (!isCardNumberValid(v.cardNumber)) e.cardNumber = 'Enter a valid 16-digit card number';
  if (!v.nameOnCard.trim()) e.nameOnCard = 'Enter the name on the card';
  if (!isCvvValid(v.cvv)) e.cvv = 'CVV must be 3 or 4 digits';
  if (!isExpiryValid(v.expiry, now)) e.expiry = 'Use MM/YYYY and a date that is not in the past';
  return e;
}

interface Props {
  amount: number;
  walletBalance: number;
  busy: boolean;
  error?: string;
  onPay: (method: PaymentMethod, details?: PaymentDetails) => void;
  /** Called when the user switches tab, so the parent can clear a stale decline message. */
  onMethodChange?: () => void;
}

export function PaymentPanel({ amount, walletBalance, busy, error, onPay, onMethodChange }: Props) {
  const [method, setMethod] = useState<PaymentMethod>('CREDIT_CARD');
  const [card, setCard] = useState({ cardNumber: '', nameOnCard: '', cvv: '', expiry: '' });
  const [cardErrors, setCardErrors] = useState<CardErrors>({});
  const [upi, setUpi] = useState('');
  const [upiError, setUpiError] = useState('');
  const isCard = method === 'CREDIT_CARD' || method === 'DEBIT_CARD';
  const walletShort = method === 'WALLET' && walletBalance < amount;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (isCard) {
      const errs = validateCard(card);
      setCardErrors(errs);
      if (Object.keys(errs).length) return;
      onPay(method, { cardNumber: card.cardNumber, nameOnCard: card.nameOnCard.trim(), expiry: card.expiry, cvv: card.cvv });
    } else if (method === 'UPI') {
      if (!isUpiValid(upi)) { setUpiError('Enter a valid UPI id such as name@bank'); return; }
      setUpiError('');
      onPay('UPI', { upiId: upi.trim() });
    } else if (!walletShort) {
      onPay('WALLET');
    }
  };

  const pick = (m: PaymentMethod) => { if (m !== method) onMethodChange?.(); setMethod(m); setCardErrors({}); setUpiError(''); };

  return (
    <div className="w-full max-w-[650px] bg-surface shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-5">
        <h1 className="text-xl font-light">Complete Payment</h1>
        <p className="text-lg font-semibold">Payable Amount: <span data-testid="payable">{formatINR(amount)}</span></p>
      </div>
      <div className="flex flex-col sm:flex-row">
        <div role="tablist" aria-label="Payment method" aria-orientation="vertical" className="flex shrink-0 sm:w-[171px] sm:flex-col">
          {TABS.map((t) => {
            const active = t.method === method;
            return (
              <button key={t.method} role="tab" type="button" id={`tab-${t.method}`} aria-selected={active} aria-controls="pay-panel" onClick={() => pick(t.method)}
                className={`flex-1 border-b border-bg/40 border-l-[3px] px-4 py-5 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:flex-none ${active ? 'border-l-primary bg-surface font-semibold' : 'border-l-transparent bg-field text-muted hover:text-fg'}`}>
                {t.label}
              </button>
            );
          })}
        </div>
        <form id="pay-panel" role="tabpanel" aria-labelledby={`tab-${method}`} onSubmit={submit} noValidate className="flex-1 p-5">
          {error && <p role="alert" data-testid="pay-error" className="mb-4 border-l-4 border-badge bg-badge/10 px-3 py-2 text-sm">{error}</p>}
          {isCard && (
            <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
              <TextField label="Card Number" placeholder="XXXX-XXXX-XXXX-XXXX" inputMode="numeric" autoComplete="cc-number" value={card.cardNumber} onChange={(e) => setCard({ ...card, cardNumber: formatCardNumber(e.target.value) })} error={cardErrors.cardNumber} />
              <TextField label="Name on Card" placeholder="Name" autoComplete="cc-name" value={card.nameOnCard} onChange={(e) => setCard({ ...card, nameOnCard: e.target.value })} error={cardErrors.nameOnCard} />
              <TextField label="CVV" placeholder="XXX" inputMode="numeric" maxLength={4} type="password" autoComplete="cc-csc" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '') })} error={cardErrors.cvv} />
              <TextField label="Date of Expiry" placeholder="MM/YYYY" inputMode="numeric" autoComplete="cc-exp" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: formatExpiry(e.target.value) })} error={cardErrors.expiry} />
            </div>
          )}
          {method === 'UPI' && (
            <TextField label="UPI ID" placeholder="name@bank" autoComplete="off" value={upi} onChange={(e) => setUpi(e.target.value)} error={upiError} hint="You will be charged instantly after you press Pay Now." />
          )}
          {method === 'WALLET' && (
            <div className="space-y-2 text-sm">
              <p>Wallet balance: <strong>{formatINR(walletBalance)}</strong></p>
              {walletShort ? <p role="alert" className="text-badge">Your wallet balance is not enough for this order. Please choose another payment method.</p>
                : <p className="text-muted">The amount will be debited from your Book Worm wallet.</p>}
            </div>
          )}
          <div className="mt-6 flex justify-end">
            <button type="submit" className="btn-primary min-w-40 justify-between" disabled={busy || walletShort}>
              {busy ? <><Spinner label="Processing payment" /> Processing...</> : <>Pay Now <CardIcon width={18} height={18} /></>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
