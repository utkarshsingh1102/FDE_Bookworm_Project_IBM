import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addToCart, api, bearer, login, resetDb, shutdown, sql } from './helpers';

let token: string;

beforeAll(async () => {
  await resetDb();
  token = await login();
});
beforeEach(async () => {
  await api().delete('/api/v1/cart').set(bearer(token));
});
afterAll(shutdown);

describe('cart', () => {
  it('starts empty with a zero summary', async () => {
    const res = await api().get('/api/v1/cart').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.summary).toEqual({
      itemCount: 0, subtotal: 0, tax: 0, deliveryCharge: 0, couponCode: null, couponDiscount: 0, total: 0,
    });
  });

  it('adds items, merges quantities and prices them (12% tax, free delivery >= 299)', async () => {
    const a = await addToCart(token, 1, 1);
    expect(a.status).toBe(201);
    await addToCart(token, 2, 1);
    const res = await addToCart(token, 1, 1); // book 1 now x2
    expect(res.status).toBe(201);
    expect(res.body.items).toHaveLength(2);
    const line1 = res.body.items.find((i: { book: { id: number } }) => i.book.id === 1);
    expect(line1).toMatchObject({ quantity: 2, lineTotal: 798 });
    expect(res.body.summary).toEqual({
      itemCount: 3, subtotal: 1057, tax: 126.84, deliveryCharge: 0, couponCode: null, couponDiscount: 0, total: 1183.84,
    });
  });

  it('charges INR 40 delivery below INR 299', async () => {
    const res = await addToCart(token, 7, 1); // INR 149
    expect(res.body.summary).toMatchObject({ subtotal: 149, tax: 17.88, deliveryCharge: 40, total: 206.88 });
  });

  it('updates quantity, removes a line and clears the cart', async () => {
    await addToCart(token, 1, 1);
    await addToCart(token, 2, 1);
    const upd = await api().patch('/api/v1/cart/items/2').set(bearer(token)).send({ quantity: 3 });
    expect(upd.status).toBe(200);
    expect(upd.body.items.find((i: { book: { id: number } }) => i.book.id === 2).quantity).toBe(3);
    const del = await api().delete('/api/v1/cart/items/1').set(bearer(token));
    expect(del.status).toBe(200);
    expect(del.body.items).toHaveLength(1);
    const gone = await api().delete('/api/v1/cart/items/1').set(bearer(token));
    expect(gone.status).toBe(404);
    const clear = await api().delete('/api/v1/cart').set(bearer(token));
    expect(clear.status).toBe(200);
    expect(clear.body.items).toEqual([]);
  });

  it('validates quantities and ids', async () => {
    expect((await api().post('/api/v1/cart/items').set(bearer(token)).send({ bookId: 1, quantity: 0 })).status).toBe(400);
    expect((await api().post('/api/v1/cart/items').set(bearer(token)).send({ bookId: 1, quantity: 21 })).status).toBe(400);
    expect((await api().post('/api/v1/cart/items').set(bearer(token)).send({ quantity: 1 })).status).toBe(400);
    const unknown = await addToCart(token, 99999, 1);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');
    await addToCart(token, 1, 1);
    expect((await api().patch('/api/v1/cart/items/1').set(bearer(token)).send({ quantity: 'x' })).status).toBe(400);
    expect((await api().patch('/api/v1/cart/items/2').set(bearer(token)).send({ quantity: 2 })).status).toBe(404);
  });

  it('refuses quantities above the available stock with 409 OUT_OF_STOCK', async () => {
    await sql('UPDATE books SET stock = 2 WHERE id = 3');
    const ok = await addToCart(token, 3, 2);
    expect(ok.status).toBe(201);
    const over = await addToCart(token, 3, 1);
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('OUT_OF_STOCK');
    await sql('UPDATE books SET stock = 0 WHERE id = 4');
    const none = await addToCart(token, 4, 1);
    expect(none.status).toBe(409);
    expect(none.body.error.code).toBe('OUT_OF_STOCK');
    await sql('UPDATE books SET stock = 50 WHERE id IN (3, 4)');
  });

  it('PUT /cart replaces the whole cart and applies WELCOME100 (case-insensitive)', async () => {
    await addToCart(token, 7, 1);
    const res = await api()
      .put('/api/v1/cart')
      .set(bearer(token))
      .send({ items: [{ bookId: 1, quantity: 1 }, { bookId: 2, quantity: 1 }], couponCode: 'welcome100' });
    expect(res.status).toBe(200);
    expect(res.body.items.map((i: { book: { id: number } }) => i.book.id).sort()).toEqual([1, 2]);
    expect(res.body.summary).toEqual({
      itemCount: 2, subtotal: 658, tax: 78.96, deliveryCharge: 0, couponCode: 'WELCOME100', couponDiscount: 100, total: 636.96,
    });
    // coupon persists on subsequent reads
    const again = await api().get('/api/v1/cart').set(bearer(token));
    expect(again.body.summary.couponCode).toBe('WELCOME100');
    // null clears the coupon
    const cleared = await api().put('/api/v1/cart').set(bearer(token)).send({ items: [{ bookId: 1, quantity: 1 }], couponCode: null });
    expect(cleared.body.summary).toMatchObject({ couponCode: null, couponDiscount: 0 });
  });

  it('applies BOOKS10 as 10% of the subtotal', async () => {
    const res = await api().put('/api/v1/cart').set(bearer(token)).send({ items: [{ bookId: 1, quantity: 1 }], couponCode: 'BOOKS10' });
    expect(res.body.summary).toMatchObject({ subtotal: 399, couponDiscount: 39.9, couponCode: 'BOOKS10' });
    expect(res.body.summary.total).toBe(406.98); // 399 + 47.88 - 39.9
  });

  it('rejects unknown or ineligible coupons with 409 INVALID_COUPON', async () => {
    const unknown = await api().put('/api/v1/cart').set(bearer(token)).send({ items: [{ bookId: 1, quantity: 1 }], couponCode: 'NOPE' });
    expect(unknown.status).toBe(409);
    expect(unknown.body.error.code).toBe('INVALID_COUPON');
    // WELCOME100 needs a subtotal of 400
    const small = await api().put('/api/v1/cart').set(bearer(token)).send({ items: [{ bookId: 2, quantity: 1 }], couponCode: 'WELCOME100' });
    expect(small.status).toBe(409);
    expect(small.body.error.code).toBe('INVALID_COUPON');
  });

  it('PUT /cart validates its body and unknown books', async () => {
    expect((await api().put('/api/v1/cart').set(bearer(token)).send({})).status).toBe(400);
    const missing = await api().put('/api/v1/cart').set(bearer(token)).send({ items: [{ bookId: 99999, quantity: 1 }] });
    expect(missing.status).toBe(404);
  });
});
