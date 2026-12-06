import { z } from 'zod';

const cardDetails = z.object({
  cardNumber: z
    .string()
    .transform((s) => s.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^[0-9]{16}$/, 'Card number must be 16 digits')),
  nameOnCard: z.string().trim().min(1, 'Name on card is required').max(80),
  expiry: z
    .string()
    .regex(/^(0[1-9]|1[0-2])\/[0-9]{4}$/, 'Expiry must be MM/YYYY')
    .refine((v) => {
      const [mm, yyyy] = v.split('/').map(Number);
      const now = new Date();
      return yyyy > now.getUTCFullYear() || (yyyy === now.getUTCFullYear() && mm >= now.getUTCMonth() + 1);
    }, 'Card has expired'),
  cvv: z.string().regex(/^[0-9]{3,4}$/, 'CVV must be 3 or 4 digits'),
});

// UPI format is checked by the (simulated) gateway so a malformed id is a 402 decline, not a 400.
const upiDetails = z.object({ upiId: z.string().trim().min(1, 'UPI id is required').max(100) });

export const paymentBody = z
  .object({
    orderId: z.number().int().min(1),
    method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'UPI', 'WALLET']),
    details: z.unknown().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.method === 'WALLET') return;
    const schema = val.method === 'UPI' ? upiDetails : cardDetails;
    if (val.details === undefined || val.details === null || typeof val.details !== 'object') {
      ctx.addIssue({ code: 'custom', path: ['details'], message: 'Payment details are required' });
      return;
    }
    const r = schema.safeParse(val.details);
    if (!r.success) {
      for (const i of r.error.issues) ctx.addIssue({ code: 'custom', path: ['details', ...i.path], message: i.message });
    }
  })
  .transform((val) => {
    if (val.method === 'WALLET') return { orderId: val.orderId, method: val.method, card: undefined, upiId: undefined };
    if (val.method === 'UPI') {
      return { orderId: val.orderId, method: val.method, card: undefined, upiId: upiDetails.parse(val.details).upiId };
    }
    return { orderId: val.orderId, method: val.method, card: cardDetails.parse(val.details), upiId: undefined };
  });

export type PaymentInput = z.infer<typeof paymentBody>;
