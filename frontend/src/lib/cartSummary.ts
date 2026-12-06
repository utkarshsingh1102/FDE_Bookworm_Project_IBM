import type { Cart, CartItem, PriceSummary } from '../api/types';

export const TAX_RATE = 0.12;
export const FREE_DELIVERY_FROM = 299;
export const DELIVERY_FEE = 40;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function couponDiscountFor(code: string | null | undefined, subtotal: number): number {
  if (!code) return 0;
  const c = code.toUpperCase();
  if (c === 'WELCOME100' && subtotal >= 400) return 100;
  if (c === 'BOOKS10' && subtotal >= 300) return round2(subtotal * 0.1);
  return 0;
}

/** Mirrors the backend rules in openapi.yaml; used for guest carts and the checkout preview. */
export function computeSummary(items: CartItem[], couponCode?: string | null): PriceSummary {
  const subtotal = round2(items.reduce((s, i) => s + i.book.price * i.quantity, 0));
  const tax = round2(subtotal * TAX_RATE);
  const deliveryCharge = items.length === 0 || subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  const couponDiscount = couponDiscountFor(couponCode, subtotal);
  return {
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    subtotal,
    tax,
    deliveryCharge,
    couponCode: couponDiscount > 0 ? couponCode!.toUpperCase() : null,
    couponDiscount,
    total: round2(subtotal + tax + deliveryCharge - couponDiscount),
  };
}

export function buildCart(lines: { book: CartItem['book']; quantity: number }[], couponCode?: string | null): Cart {
  const items: CartItem[] = lines.map((l) => ({ book: l.book, quantity: l.quantity, lineTotal: round2(l.book.price * l.quantity) }));
  return { items, summary: computeSummary(items, couponCode) };
}

/** Amount payable after gift points are redeemed (never below zero). */
export const payableAfterPoints = (total: number, points: number) => round2(Math.max(0, total - points));
export const maxRedeemable = (balance: number, total: number) => Math.max(0, Math.min(balance, Math.floor(total)));
