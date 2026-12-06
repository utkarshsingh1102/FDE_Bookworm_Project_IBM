import { describe, expect, it } from 'vitest';
import type { Book } from '../api';
import { buildCart, computeSummary, maxRedeemable, payableAfterPoints } from './cartSummary';

const book = (id: number, price: number): Book => ({
  id, title: `B${id}`, author: { id: 1, name: 'A' }, description: '', price, language: 'English', format: 'Paperback',
  coverImageUrl: '', stock: 5, deliveryDays: 3, deliveryDate: '2026-07-21', isBestseller: false, isNewLaunch: false, categories: [],
});

describe('cart summary', () => {
  it('applies 12% tax and free delivery from 299', () => {
    const c = buildCart([{ book: book(1, 149), quantity: 1 }, { book: book(2, 359), quantity: 1 }]);
    expect(c.summary).toMatchObject({ itemCount: 2, subtotal: 508, tax: 60.96, deliveryCharge: 0, couponDiscount: 0, total: 568.96 });
  });
  it('charges 40 delivery below 299', () => {
    expect(computeSummary(buildCart([{ book: book(1, 99), quantity: 1 }]).items).deliveryCharge).toBe(40);
  });
  it('sums quantities for the badge and line totals', () => {
    const c = buildCart([{ book: book(1, 100), quantity: 3 }]);
    expect(c.items[0].lineTotal).toBe(300);
    expect(c.summary.itemCount).toBe(3);
  });
  it('applies WELCOME100 only from 400 and BOOKS10 from 300', () => {
    const items = buildCart([{ book: book(1, 508), quantity: 1 }]).items;
    expect(computeSummary(items, 'welcome100')).toMatchObject({ couponDiscount: 100, couponCode: 'WELCOME100', total: 468.96 });
    expect(computeSummary(items, 'BOOKS10').couponDiscount).toBe(50.8);
    const small = buildCart([{ book: book(1, 350), quantity: 1 }]).items;
    expect(computeSummary(small, 'WELCOME100').couponDiscount).toBe(0);
    expect(computeSummary(small, 'NOPE').couponCode).toBeNull();
  });
  it('limits gift points to the balance and the payable amount', () => {
    expect(maxRedeemable(500, 468.96)).toBe(468);
    expect(maxRedeemable(100, 468.96)).toBe(100);
    expect(payableAfterPoints(468.96, 100)).toBe(368.96);
    expect(payableAfterPoints(50, 100)).toBe(0);
  });
});
