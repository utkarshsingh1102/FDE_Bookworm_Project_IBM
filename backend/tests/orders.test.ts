import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DECLINED_CARD, GOOD_CARD, addToCart, api, bearer, checkout, login, registerUser, resetDb, shutdown, sql } from './helpers';

let token: string;

const me = async () => (await api().get('/api/v1/auth/me').set(bearer(token))).body;
const stockOf = async (id: number) => (await sql('SELECT stock FROM books WHERE id = $1', [id])).rows[0].stock as number;
const pay = (body: Record<string, unknown>) => api().post('/api/v1/payments').set(bearer(token)).send(body);

beforeAll(async () => {
  await resetDb();
  token = await login();
  await api().delete('/api/v1/cart').set(bearer(token));
});
afterAll(shutdown);

describe('addresses and payment methods', () => {
  it('lists the seeded addresses with the default first', async () => {
    const res = await api().get('/api/v1/addresses').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0]).toMatchObject({ id: 1, city: 'Bengaluru', isDefault: true, phoneCode: '+91', country: 'India' });
  });

  it('creates an address; making it default demotes the old default', async () => {
    const bad = await api().post('/api/v1/addresses').set(bearer(token)).send({ firstName: 'A' });
    expect(bad.status).toBe(400);
    const res = await api().post('/api/v1/addresses').set(bearer(token)).send({
      firstName: 'Demo', lastName: 'Reader', email: 'demo@bookworm.test', phone: '9876543210',
      line1: '1 Test Street', city: 'Pune', state: 'Maharashtra', pin: '411001', isDefault: true,
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ city: 'Pune', isDefault: true, phoneCode: '+91', country: 'India' });
    const list = await api().get('/api/v1/addresses').set(bearer(token));
    expect(list.body.items.filter((a: { isDefault: boolean }) => a.isDefault)).toHaveLength(1);
    expect(list.body.items[0].city).toBe('Pune');
    await sql('DELETE FROM addresses WHERE city = $1', ['Pune']);
    await sql('UPDATE addresses SET is_default = (id = 1) WHERE user_id = 1');
  });

  it('lists payment methods and the wallet balance', async () => {
    const res = await api().get('/api/v1/payments/methods').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.walletBalance).toBe(1000);
    expect(res.body.methods.map((m: { method: string }) => m.method)).toEqual(['CREDIT_CARD', 'DEBIT_CARD', 'UPI', 'WALLET']);
    expect(res.body.methods[0].fields).toEqual(['cardNumber', 'nameOnCard', 'expiry', 'cvv']);
  });

  it('exposes the gift point balance and rules', async () => {
    const res = await api().get('/api/v1/gift-points').set(bearer(token));
    expect(res.body).toEqual({ balance: 500, pointValueInr: 1, earnRule: '1 point for every INR 100 paid' });
  });
});

describe('checkout', () => {
  it('rejects an empty cart with 409 CART_EMPTY', async () => {
    const res = await checkout(token);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CART_EMPTY');
  });

  it('rejects an unknown address and invalid bodies', async () => {
    await addToCart(token, 1, 1);
    expect((await checkout(token, { addressId: 999 })).status).toBe(404);
    expect((await checkout(token, { giftPointsToRedeem: -1 })).status).toBe(400);
    expect((await api().post('/api/v1/orders').set(bearer(token)).send({})).status).toBe(400);
    await api().delete('/api/v1/cart').set(bearer(token));
  });

  it('rejects out-of-stock lines and unknown coupons without side effects', async () => {
    await sql('UPDATE books SET stock = 3 WHERE id = 1');
    await addToCart(token, 1, 3);
    await sql('UPDATE books SET stock = 1 WHERE id = 1'); // stock fell after the cart was filled
    const oos = await checkout(token);
    expect(oos.status).toBe(409);
    expect(oos.body.error.code).toBe('OUT_OF_STOCK');
    expect(await stockOf(1)).toBe(1);
    await sql('UPDATE books SET stock = 10 WHERE id = 1');
    const coupon = await checkout(token, { couponCode: 'BOGUS' });
    expect(coupon.status).toBe(409);
    expect(coupon.body.error.code).toBe('INVALID_COUPON');
    await api().delete('/api/v1/cart').set(bearer(token));
  });

  it('rejects redeeming more points than owned or payable with 409 INSUFFICIENT_POINTS', async () => {
    await addToCart(token, 1, 1);
    const tooMany = await checkout(token, { giftPointsToRedeem: 501 });
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error.code).toBe('INSUFFICIENT_POINTS');
    await sql('UPDATE users SET gift_points = 5000 WHERE id = 1');
    const overPayable = await checkout(token, { giftPointsToRedeem: 5000 });
    expect(overPayable.status).toBe(409);
    expect(overPayable.body.error.code).toBe('INSUFFICIENT_POINTS');
    await sql('UPDATE users SET gift_points = 500 WHERE id = 1');
    await api().delete('/api/v1/cart').set(bearer(token));
  });

  it('creates a PLACED order: reserves stock, deducts points, empties the cart', async () => {
    const stockBefore = await stockOf(1);
    await addToCart(token, 1, 1); // 399 + 47.88 tax = 446.88
    const res = await checkout(token, { giftPointsToRedeem: 100 });
    expect(res.status).toBe(201);
    const o = res.body;
    expect(o).toMatchObject({
      status: 'PLACED', subtotal: 399, tax: 47.88, deliveryCharge: 0, couponCode: null, couponDiscount: 0,
      giftPointsRedeemed: 100, total: 346.88, giftPointsEarned: 3, canCancel: true, paidAt: null, cancelledAt: null,
    });
    expect(o.items).toHaveLength(1);
    expect(o.items[0]).toMatchObject({ bookId: 1, title: 'The Art of Focus', price: 399, quantity: 1, lineTotal: 399 });
    expect(o.items[0].book.id).toBe(1);
    expect(o.shippingAddress).toMatchObject({ firstName: 'Demo', phone: '+91 9876543210', city: 'Bengaluru', country: 'India' });
    expect(o.expectedDelivery).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(o.cancellableUntil).getTime() - new Date(o.placedAt).getTime()).toBe(48 * 3600 * 1000);
    expect(o.payment).toBeUndefined();

    expect(await stockOf(1)).toBe(stockBefore - 1);
    expect((await me()).giftPoints).toBe(400);
    const cart = await api().get('/api/v1/cart').set(bearer(token));
    expect(cart.body.items).toEqual([]);
    const fetched = await api().get(`/api/v1/orders/${o.id}`).set(bearer(token));
    expect(fetched.body.id).toBe(o.id);
  });

  it('applies the cart coupon at checkout', async () => {
    await api().put('/api/v1/cart').set(bearer(token)).send({ items: [{ bookId: 1, quantity: 1 }, { bookId: 2, quantity: 1 }], couponCode: 'WELCOME100' });
    const res = await checkout(token);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ subtotal: 658, tax: 78.96, couponCode: 'WELCOME100', couponDiscount: 100, total: 636.96, giftPointsEarned: 6 });
    // the coupon was consumed with the cart
    const cart = await api().get('/api/v1/cart').set(bearer(token));
    expect(cart.body.summary.couponCode).toBeNull();
    await api().post(`/api/v1/orders/${res.body.id}/cancel`).set(bearer(token));
  });
});

describe('payment', () => {
  it('declines a card ending 0000 with 402 PAYMENT_DECLINED and leaves the order PLACED', async () => {
    await addToCart(token, 2, 1);
    const order = (await checkout(token)).body;
    const res = await pay({ orderId: order.id, method: 'CREDIT_CARD', details: DECLINED_CARD });
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('PAYMENT_DECLINED');
    expect(res.body.error.details).toEqual({ reason: 'CARD_DECLINED' });
    const after = await api().get(`/api/v1/orders/${order.id}`).set(bearer(token));
    expect(after.body.status).toBe('PLACED');
    expect(after.body.payment).toBeUndefined();
    const attempts = await sql('SELECT status FROM payments WHERE order_id = $1', [order.id]);
    expect(attempts.rows.map((r) => r.status)).toEqual(['FAILED']);

    // retry with a good card succeeds
    const ok = await pay({ orderId: order.id, method: 'CREDIT_CARD', details: GOOD_CARD });
    expect(ok.status).toBe(201);
    expect(ok.body.order.status).toBe('PAID');
  });

  it('succeeds: 201 {payment, order}, order PAID, shipment created, points earned, only masked reference stored', async () => {
    const before = (await me()).giftPoints;
    await addToCart(token, 1, 1);
    const order = (await checkout(token)).body; // total 446.88 -> earns 4
    const res = await pay({ orderId: order.id, method: 'DEBIT_CARD', details: GOOD_CARD });
    expect(res.status).toBe(201);
    expect(res.body.payment).toMatchObject({
      method: 'DEBIT_CARD', status: 'SUCCESS', amount: 446.88, maskedReference: '**** **** **** 1111', refundedAt: null,
    });
    expect(res.body.payment.transactionId).toMatch(/^SIM\d{8}$/);
    expect(res.body.order).toMatchObject({ status: 'PAID', canCancel: true });
    expect(res.body.order.paidAt).toBeTruthy();
    expect(res.body.order.payment.id).toBe(res.body.payment.id);
    expect(res.body.order.shipment).toMatchObject({ status: 'PENDING', carrier: 'BlueDart' });
    expect(res.body.order.shipment.trackingNumber).toBeTruthy();
    expect((await me()).giftPoints).toBe(before + 4);

    const dump = JSON.stringify((await sql('SELECT * FROM payments WHERE order_id = $1', [order.id])).rows);
    expect(dump).not.toContain('4111');
    expect(dump).not.toContain('123');
    expect(JSON.stringify(res.body)).not.toContain('4111111111111111');

    const again = await pay({ orderId: order.id, method: 'WALLET' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_STATE');
  });

  it('validates card and UPI details (400) while a malformed UPI id is declined (402)', async () => {
    await addToCart(token, 2, 1);
    const order = (await checkout(token)).body;
    expect((await pay({ orderId: order.id, method: 'CREDIT_CARD' })).status).toBe(400);
    expect((await pay({ orderId: order.id, method: 'CREDIT_CARD', details: { ...GOOD_CARD, cvv: '1' } })).status).toBe(400);
    expect((await pay({ orderId: order.id, method: 'CREDIT_CARD', details: { ...GOOD_CARD, expiry: '01/2020' } })).status).toBe(400);
    expect((await pay({ orderId: order.id, method: 'CREDIT_CARD', details: { ...GOOD_CARD, cardNumber: '1234' } })).status).toBe(400);
    expect((await pay({ orderId: order.id, method: 'BITCOIN' })).status).toBe(400);
    expect((await pay({ orderId: order.id, method: 'UPI', details: {} })).status).toBe(400);

    const bad = await pay({ orderId: order.id, method: 'UPI', details: { upiId: 'not-a-upi-id' } });
    expect(bad.status).toBe(402);
    expect(bad.body.error.code).toBe('PAYMENT_DECLINED');
    const good = await pay({ orderId: order.id, method: 'UPI', details: { upiId: 'demo@okbank' } });
    expect(good.status).toBe(201);
    expect(good.body.payment).toMatchObject({ method: 'UPI', maskedReference: 'de***@okbank' });
  });

  it('pays from the wallet and debits it; insufficient balance is a 402 decline', async () => {
    await sql('UPDATE users SET wallet_balance = 1000 WHERE id = 1');
    await addToCart(token, 2, 1); // 259 + 31.08 + 40? subtotal 259 < 299 -> delivery 40 => 330.08
    const order = (await checkout(token)).body;
    expect(order.total).toBe(330.08);
    const res = await pay({ orderId: order.id, method: 'WALLET' });
    expect(res.status).toBe(201);
    expect(res.body.payment).toMatchObject({ method: 'WALLET', status: 'SUCCESS', maskedReference: 'WALLET' });
    expect((await me()).walletBalance).toBe(669.92);

    await sql('UPDATE users SET wallet_balance = 10 WHERE id = 1');
    await addToCart(token, 1, 1);
    const o2 = (await checkout(token)).body;
    const declined = await pay({ orderId: o2.id, method: 'WALLET' });
    expect(declined.status).toBe(402);
    expect(declined.body.error.code).toBe('PAYMENT_DECLINED');
    expect(declined.body.error.details).toEqual({ reason: 'INSUFFICIENT_WALLET_BALANCE' });
    expect((await me()).walletBalance).toBe(10);
    expect((await api().get(`/api/v1/orders/${o2.id}`).set(bearer(token))).body.status).toBe('PLACED');
    await sql('UPDATE users SET wallet_balance = 1000 WHERE id = 1');
  });

  it('404s when paying for an order that is not yours', async () => {
    const other = await registerUser('other@example.com');
    await addToCart(token, 7, 1);
    const order = (await checkout(token)).body;
    const res = await api().post('/api/v1/payments').set(bearer(other.token)).send({ orderId: order.id, method: 'WALLET' });
    expect(res.status).toBe(404);
  });
});

describe('order history, cancel and buy again', () => {
  it('lists the order history newest first with pagination and status filter', async () => {
    const res = await api().get('/api/v1/orders?pageSize=5').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.pageSize).toBe(5);
    const placed = res.body.items.map((o: { placedAt: string }) => new Date(o.placedAt).getTime());
    expect(placed).toEqual([...placed].sort((a, b) => b - a));
    const delivered = await api().get('/api/v1/orders?status=DELIVERED').set(bearer(token));
    expect(delivered.body.total).toBe(2);
    expect(delivered.body.items.every((o: { status: string; canCancel: boolean }) => o.status === 'DELIVERED' && !o.canCancel)).toBe(true);
    expect((await api().get('/api/v1/orders?status=NOPE').set(bearer(token))).status).toBe(400);
  });

  it('cancels a PAID order within the window: restores stock and points, refunds to wallet', async () => {
    await sql('UPDATE users SET gift_points = 500, wallet_balance = 1000 WHERE id = 1');
    const stockBefore = await stockOf(1);
    await addToCart(token, 1, 1);
    const order = (await checkout(token, { giftPointsToRedeem: 100 })).body; // total 346.88
    expect(await stockOf(1)).toBe(stockBefore - 1);
    const paid = await pay({ orderId: order.id, method: 'CREDIT_CARD', details: GOOD_CARD });
    expect(paid.status).toBe(201);
    expect((await me()).giftPoints).toBe(403); // 500 - 100 + 3 earned

    const res = await api().post(`/api/v1/orders/${order.id}/cancel`).set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: order.id, status: 'CANCELLED', canCancel: false });
    expect(res.body.cancelledAt).toBeTruthy();
    expect(res.body.payment).toMatchObject({ status: 'REFUNDED' });
    expect(res.body.payment.refundedAt).toBeTruthy();
    expect(res.body.shipment.status).toBe('CANCELLED');

    expect(await stockOf(1)).toBe(stockBefore);
    const after = await me();
    expect(after.giftPoints).toBe(500); // redeemed points back, earned points reversed
    expect(after.walletBalance).toBe(1346.88); // refunded to the wallet

    const twice = await api().post(`/api/v1/orders/${order.id}/cancel`).set(bearer(token));
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('INVALID_STATE');
  });

  it('cancels an unpaid PLACED order and restores everything', async () => {
    const stockBefore = await stockOf(2);
    await addToCart(token, 2, 2);
    const order = (await checkout(token)).body;
    const res = await api().post(`/api/v1/orders/${order.id}/cancel`).set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(res.body.payment).toBeUndefined();
    expect(await stockOf(2)).toBe(stockBefore);
  });

  it('rejects cancelling after 48 hours with 409 CANCEL_WINDOW_EXPIRED', async () => {
    await addToCart(token, 7, 1);
    const order = (await checkout(token)).body;
    await sql("UPDATE orders SET placed_at = now() - interval '49 hours' WHERE id = $1", [order.id]);
    const fetched = await api().get(`/api/v1/orders/${order.id}`).set(bearer(token));
    expect(fetched.body.canCancel).toBe(false);
    const res = await api().post(`/api/v1/orders/${order.id}/cancel`).set(bearer(token));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANCEL_WINDOW_EXPIRED');
    expect(fetched.body.status).toBe('PLACED');
  });

  it('rejects cancelling shipped or delivered orders with 409 INVALID_STATE', async () => {
    const shipped = await api().post('/api/v1/orders/3/cancel').set(bearer(token));
    expect(shipped.status).toBe(409);
    expect(shipped.body.error.code).toBe('INVALID_STATE');
    const delivered = await api().post('/api/v1/orders/1/cancel').set(bearer(token));
    expect(delivered.status).toBe(409);
    expect(delivered.body.error.code).toBe('INVALID_STATE');
  });

  it('buy-again adds past items to the cart and reports skipped ones', async () => {
    await api().delete('/api/v1/cart').set(bearer(token));
    await sql('UPDATE books SET stock = 0 WHERE id = 11'); // Chai at Midnight is in order 2
    const res = await api().post('/api/v1/orders/2/buy-again').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.skipped).toEqual([{ bookId: 11, reason: 'OUT_OF_STOCK' }]);
    const ids = res.body.cart.items.map((i: { book: { id: number }; quantity: number }) => [i.book.id, i.quantity]);
    expect(ids).toEqual([[6, 1], [7, 2]]);
    expect(res.body.cart.summary.itemCount).toBe(3);
    await sql('UPDATE books SET stock = 40 WHERE id = 11');
    await api().delete('/api/v1/cart').set(bearer(token));
    const none = await api().post('/api/v1/orders/9999/buy-again').set(bearer(token));
    expect(none.status).toBe(404);
  });
});

describe('authorization', () => {
  it('requires a token on every protected endpoint', async () => {
    const calls: [string, string][] = [
      ['get', '/api/v1/cart'], ['put', '/api/v1/cart'], ['delete', '/api/v1/cart'],
      ['post', '/api/v1/cart/items'], ['patch', '/api/v1/cart/items/1'], ['delete', '/api/v1/cart/items/1'],
      ['get', '/api/v1/addresses'], ['post', '/api/v1/addresses'],
      ['get', '/api/v1/orders'], ['post', '/api/v1/orders'], ['get', '/api/v1/orders/1'],
      ['post', '/api/v1/orders/1/cancel'], ['post', '/api/v1/orders/1/buy-again'],
      ['get', '/api/v1/payments/methods'], ['post', '/api/v1/payments'],
      ['get', '/api/v1/gift-points'], ['get', '/api/v1/recommendations'], ['get', '/api/v1/auth/me'],
    ];
    for (const [method, url] of calls) {
      const res = await (api() as unknown as Record<string, (u: string) => import('supertest').Test>)[method](url).send({});
      expect(res.status, `${method} ${url}`).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it("cannot read, cancel or re-buy another member's order (404)", async () => {
    const other = await registerUser('intruder@example.com');
    for (const [method, url] of [['get', '/api/v1/orders/1'], ['post', '/api/v1/orders/1/cancel'], ['post', '/api/v1/orders/1/buy-again']] as const) {
      const res = await (api() as unknown as Record<string, (u: string) => import('supertest').Test>)[method](url).set(bearer(other.token));
      expect(res.status, `${method} ${url}`).toBe(404);
    }
    const list = await api().get('/api/v1/orders').set(bearer(other.token));
    expect(list.body.total).toBe(0);
    const addr = await checkout(other.token, { addressId: 1 }); // demo's address id
    expect([404, 409]).toContain(addr.status);
    expect(addr.body.error.code === 'NOT_FOUND' || addr.body.error.code === 'CART_EMPTY').toBe(true);
  });

  it('rejects expired or tampered tokens', async () => {
    const jwt = await import('jsonwebtoken');
    const expired = jwt.default.sign({ sub: '1' }, 'test-secret', { expiresIn: -10 });
    expect((await api().get('/api/v1/cart').set(bearer(expired))).status).toBe(401);
    const forged = jwt.default.sign({ sub: '1' }, 'wrong-secret');
    expect((await api().get('/api/v1/cart').set(bearer(forged))).status).toBe(401);
  });
});
