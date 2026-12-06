import { randomInt } from 'node:crypto';
import { getPool, withTx } from '../../db/pool';
import { AppError, notFound } from '../../errors';
import { Order, fetchOrders } from '../order/service';
import { createShipment } from '../shipping/service';
import { Payment, mapPayment } from './mapper';
import { PaymentInput } from './validators';

export const PAYMENT_METHODS = [
  { method: 'CREDIT_CARD', label: 'Credit Card', fields: ['cardNumber', 'nameOnCard', 'expiry', 'cvv'] },
  { method: 'DEBIT_CARD', label: 'Debit Card', fields: ['cardNumber', 'nameOnCard', 'expiry', 'cvv'] },
  { method: 'UPI', label: 'UPI', fields: ['upiId'] },
  { method: 'WALLET', label: 'Wallet', fields: [] as string[] },
];

export async function listMethods(userId: number) {
  const { rows } = await getPool().query('SELECT wallet_balance FROM users WHERE id = $1', [userId]);
  return { walletBalance: rows[0]?.wallet_balance ?? 0, methods: PAYMENT_METHODS };
}

const UPI_RE = /^[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}$/;

interface GatewayDecision {
  maskedReference: string;
  declineReason?: string;
  declineMessage?: string;
}

/** Simulated gateway. Only a masked reference leaves this function; PAN and CVV are never persisted or logged. */
function gateway(input: PaymentInput): GatewayDecision {
  if (input.method === 'WALLET') return { maskedReference: 'WALLET' };
  if (input.method === 'UPI') {
    const id = input.upiId as string;
    const [name, bank] = id.split('@');
    const masked = id.includes('@') ? `${(name ?? '').slice(0, 2)}***@${bank}` : '***';
    if (!UPI_RE.test(id)) {
      return { maskedReference: masked, declineReason: 'INVALID_UPI_ID', declineMessage: 'UPI id is not valid' };
    }
    return { maskedReference: masked };
  }
  const pan = (input.card as { cardNumber: string }).cardNumber;
  const masked = `**** **** **** ${pan.slice(-4)}`;
  if (pan.endsWith('0000')) {
    return { maskedReference: masked, declineReason: 'CARD_DECLINED', declineMessage: 'Card was declined' };
  }
  return { maskedReference: masked };
}

type Outcome =
  | { ok: true; payment: Payment; order: Order }
  | { ok: false; reason: string; message: string };

export async function pay(userId: number, input: PaymentInput): Promise<{ payment: Payment; order: Order }> {
  const outcome = await withTx<Outcome>(async (c) => {
    const res = await c.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [input.orderId, userId]);
    const o = res.rows[0];
    if (!o) throw notFound('Order not found');
    if (o.status !== 'PLACED') throw new AppError(409, 'INVALID_STATE', 'Order is not awaiting payment');

    const decision = gateway(input);
    let reason = decision.declineReason;
    let message = decision.declineMessage;

    const user = await c.query('SELECT wallet_balance FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!reason && input.method === 'WALLET' && user.rows[0].wallet_balance < o.total) {
      reason = 'INSUFFICIENT_WALLET_BALANCE';
      message = 'Wallet balance is not enough for this order';
    }

    if (reason) {
      await c.query(
        `INSERT INTO payments (order_id, method, status, amount, masked_reference, failure_reason)
         VALUES ($1, $2, 'FAILED', $3, $4, $5)`,
        [o.id, input.method, o.total, decision.maskedReference, reason],
      );
      return { ok: false, reason, message: message ?? 'Payment declined' };
    }

    const txn = `SIM${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
    const pay = await c.query(
      `INSERT INTO payments (order_id, method, status, amount, masked_reference, transaction_id)
       VALUES ($1, $2, 'SUCCESS', $3, $4, $5) RETURNING *`,
      [o.id, input.method, o.total, decision.maskedReference, txn],
    );
    await c.query("UPDATE orders SET status = 'PAID', paid_at = now() WHERE id = $1", [o.id]);
    await c.query(
      `UPDATE users SET gift_points = gift_points + $2,
              wallet_balance = wallet_balance - CASE WHEN $4 THEN $3::numeric ELSE 0 END
       WHERE id = $1`,
      [userId, o.gift_points_earned, o.total, input.method === 'WALLET'],
    );
    await createShipment(c, { id: o.id, deliveryCharge: o.delivery_charge, expectedDelivery: o.expected_delivery });
    const [order] = await fetchOrders(c, [o.id]);
    return { ok: true, payment: mapPayment(pay.rows[0]), order };
  });

  if (!outcome.ok) {
    throw new AppError(402, 'PAYMENT_DECLINED', outcome.message, { reason: outcome.reason });
  }
  return { payment: outcome.payment, order: outcome.order };
}
