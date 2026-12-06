import { iso } from '../../utils/format';

export interface Payment {
  id: number;
  method: string;
  status: string;
  amount: number;
  maskedReference: string | null;
  transactionId: string | null;
  createdAt: string;
  refundedAt: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const mapPayment = (r: any): Payment => ({
  id: r.id,
  method: r.method,
  status: r.status,
  amount: r.amount,
  maskedReference: r.masked_reference,
  transactionId: r.transaction_id,
  createdAt: iso(r.created_at) as string,
  refundedAt: iso(r.refunded_at),
});
