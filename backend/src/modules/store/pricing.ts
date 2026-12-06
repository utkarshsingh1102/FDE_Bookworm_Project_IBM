import { Db } from '../../db/pool';
import { conflict } from '../../errors';
import { round2 } from '../../utils/format';

export const TAX_RATE = 0.12;
export const FREE_DELIVERY_AT = 299;
export const DELIVERY_FEE = 40;

export interface Coupon {
  code: string;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number;
  minOrderAmount: number;
  expiresAt: Date | null;
  active: boolean;
}

export async function findCoupon(db: Db, code: string): Promise<Coupon | null> {
  const { rows } = await db.query(
    'SELECT code, discount_type, discount_value, min_order_amount, expires_at, active FROM coupons WHERE code = $1',
    [code.trim().toUpperCase()],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    code: r.code,
    discountType: r.discount_type,
    discountValue: r.discount_value,
    minOrderAmount: r.min_order_amount,
    expiresAt: r.expires_at,
    active: r.active,
  };
}

/** Returns a human-readable reason when the coupon cannot be used, otherwise null. */
export function couponProblem(coupon: Coupon | null, subtotal: number): string | null {
  if (!coupon) return 'Coupon code is not valid';
  if (!coupon.active) return 'Coupon is no longer active';
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) return 'Coupon has expired';
  if (subtotal < coupon.minOrderAmount) return `Coupon needs a minimum order of INR ${coupon.minOrderAmount}`;
  return null;
}

/** Strict: throws 409 INVALID_COUPON when the coupon is unknown or ineligible. */
export async function requireCoupon(db: Db, code: string, subtotal: number): Promise<Coupon> {
  const coupon = await findCoupon(db, code);
  const problem = couponProblem(coupon, subtotal);
  if (problem || !coupon) throw conflict('INVALID_COUPON', problem ?? 'Coupon code is not valid');
  return coupon;
}

export interface Pricing {
  subtotal: number;
  tax: number;
  deliveryCharge: number;
  couponCode: string | null;
  couponDiscount: number;
  /** subtotal + tax + deliveryCharge - couponDiscount (before gift points) */
  total: number;
}

export function computePricing(subtotalRaw: number, coupon: Coupon | null): Pricing {
  const subtotal = round2(subtotalRaw);
  const tax = round2(subtotal * TAX_RATE);
  const deliveryCharge = subtotal === 0 || subtotal >= FREE_DELIVERY_AT ? 0 : DELIVERY_FEE;
  let couponDiscount = 0;
  if (coupon) {
    couponDiscount =
      coupon.discountType === 'FLAT' ? coupon.discountValue : round2((subtotal * coupon.discountValue) / 100);
    couponDiscount = round2(Math.min(couponDiscount, subtotal));
  }
  return {
    subtotal,
    tax,
    deliveryCharge,
    couponCode: coupon ? coupon.code : null,
    couponDiscount,
    total: round2(subtotal + tax + deliveryCharge - couponDiscount),
  };
}
