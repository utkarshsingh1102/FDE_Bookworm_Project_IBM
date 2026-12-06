import { PoolClient } from 'pg';
import { Db, getPool, withTx } from '../../db/pool';
import { AppError, conflict, notFound } from '../../errors';
import { datePlusDays, iso, pageMeta, round2 } from '../../utils/format';
import { Book, getBooksByIds } from '../catalog/service';
import { Payment, mapPayment } from '../payment/mapper';
import { Shipment, mapShipment, cancelShipment } from '../shipping/service';
import { Cart, ensureCart, getCart } from '../store/cart.service';
import { computePricing, couponProblem, findCoupon, requireCoupon } from '../store/pricing';

export const CANCEL_WINDOW_MS = 48 * 60 * 60 * 1000;

export interface Order {
  id: number;
  status: string;
  items: { bookId: number; title: string; price: number; quantity: number; lineTotal: number; book?: Book }[];
  subtotal: number;
  tax: number;
  deliveryCharge: number;
  couponCode: string | null;
  couponDiscount: number;
  giftPointsRedeemed: number;
  giftPointsEarned: number;
  total: number;
  shippingAddress: Record<string, unknown>;
  placedAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
  expectedDelivery: string | null;
  canCancel: boolean;
  cancellableUntil: string;
  payment?: Payment;
  shipment?: Shipment;
}

/** Loads fully populated orders for the given ids (in the given order). */
export async function fetchOrders(db: Db, ids: number[]): Promise<Order[]> {
  if (ids.length === 0) return [];
  // sequential on purpose: `db` may be a single transaction client
  const orders = await db.query('SELECT * FROM orders WHERE id = ANY($1::int[])', [ids]);
  const items = await db.query('SELECT * FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY id', [ids]);
  const payments = await db.query(
    `SELECT DISTINCT ON (order_id) * FROM payments
     WHERE order_id = ANY($1::int[]) AND status IN ('SUCCESS', 'REFUNDED')
     ORDER BY order_id, id DESC`,
    [ids],
  );
  const shipments = await db.query('SELECT * FROM shipments WHERE order_id = ANY($1::int[])', [ids]);
  const bookIds = [...new Set(items.rows.map((i) => i.book_id as number))];
  const books = new Map((await getBooksByIds(db, bookIds)).map((b) => [b.id, b]));
  const now = Date.now();

  const byId = new Map<number, Order>();
  for (const o of orders.rows) {
    const placed: Date = o.placed_at;
    const until = new Date(placed.getTime() + CANCEL_WINDOW_MS);
    byId.set(o.id, {
      id: o.id,
      status: o.status,
      items: [],
      subtotal: o.subtotal,
      tax: o.tax,
      deliveryCharge: o.delivery_charge,
      couponCode: o.coupon_code,
      couponDiscount: o.coupon_discount,
      giftPointsRedeemed: o.gift_points_redeemed,
      giftPointsEarned: o.gift_points_earned,
      total: o.total,
      shippingAddress: {
        firstName: o.ship_first_name,
        lastName: o.ship_last_name,
        email: o.ship_email,
        phone: o.ship_phone,
        line1: o.ship_line1,
        line2: o.ship_line2,
        city: o.ship_city,
        state: o.ship_state,
        pin: o.ship_pin,
        country: o.ship_country,
      },
      placedAt: iso(placed) as string,
      paidAt: iso(o.paid_at),
      cancelledAt: iso(o.cancelled_at),
      expectedDelivery: o.expected_delivery,
      canCancel: (o.status === 'PLACED' || o.status === 'PAID') && now < until.getTime(),
      cancellableUntil: iso(until) as string,
    });
  }
  for (const i of items.rows) {
    const order = byId.get(i.order_id);
    if (!order) continue;
    const book = books.get(i.book_id);
    order.items.push({
      bookId: i.book_id,
      title: i.title_snapshot,
      price: i.price_snapshot,
      quantity: i.quantity,
      lineTotal: round2(i.price_snapshot * i.quantity),
      ...(book ? { book } : {}),
    });
  }
  for (const p of payments.rows) {
    const order = byId.get(p.order_id);
    if (order) order.payment = mapPayment(p);
  }
  for (const s of shipments.rows) {
    const order = byId.get(s.order_id);
    if (order) order.shipment = mapShipment(s);
  }
  return ids.map((id) => byId.get(id)).filter((o): o is Order => o !== undefined);
}

export async function getOrder(db: Db, userId: number, orderId: number): Promise<Order> {
  const own = await db.query('SELECT id FROM orders WHERE id = $1 AND user_id = $2', [orderId, userId]);
  if (!own.rowCount) throw notFound('Order not found');
  return (await fetchOrders(db, [orderId]))[0];
}

export async function listOrders(db: Db, userId: number, f: { page: number; pageSize: number; status?: string }) {
  const params: unknown[] = [userId];
  let where = 'user_id = $1';
  if (f.status) {
    params.push(f.status);
    where += ` AND status = $${params.length}::order_status`;
  }
  const total: number = (await db.query(`SELECT COUNT(*)::int AS n FROM orders WHERE ${where}`, params)).rows[0].n;
  const ids = await db.query(
    `SELECT id FROM orders WHERE ${where} ORDER BY placed_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, f.pageSize, (f.page - 1) * f.pageSize],
  );
  return { items: await fetchOrders(db, ids.rows.map((r) => r.id)), ...pageMeta(total, f.page, f.pageSize) };
}

// ------------------------------------------------------------------ checkout
export async function createOrder(
  userId: number,
  input: { addressId: number; giftPointsToRedeem: number; couponCode?: string | null },
): Promise<Order> {
  return withTx(async (c: PoolClient) => {
    const cart = await ensureCart(c, userId);
    const lines = await c.query(
      `SELECT ci.book_id, ci.quantity, b.title, b.price, b.stock, b.delivery_days
       FROM cart_items ci JOIN books b ON b.id = ci.book_id
       WHERE ci.cart_id = $1 ORDER BY b.id FOR UPDATE OF b`,
      [cart.id],
    );
    if (lines.rowCount === 0) throw conflict('CART_EMPTY', 'Your cart is empty');

    const addr = await c.query('SELECT * FROM addresses WHERE id = $1 AND user_id = $2', [input.addressId, userId]);
    if (!addr.rows[0]) throw notFound('Address not found');
    const a = addr.rows[0];

    for (const l of lines.rows) {
      if (l.quantity > l.stock) {
        throw conflict(
          'OUT_OF_STOCK',
          l.stock === 0 ? `${l.title} is out of stock` : `Only ${l.stock} copies of ${l.title} are available`,
          { bookId: l.book_id, available: l.stock },
        );
      }
    }

    const subtotal = round2(lines.rows.reduce((s, l) => s + l.price * l.quantity, 0));
    const override = input.couponCode?.trim();
    let coupon;
    if (override) {
      coupon = await requireCoupon(c, override, subtotal);
    } else {
      coupon = cart.couponCode ? await findCoupon(c, cart.couponCode) : null;
      if (couponProblem(coupon, subtotal)) coupon = null;
    }
    const pricing = computePricing(subtotal, coupon);

    const user = await c.query('SELECT gift_points FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const balance: number = user.rows[0].gift_points;
    const points = input.giftPointsToRedeem;
    const maxPoints = Math.floor(pricing.total);
    if (points > balance || points > maxPoints) {
      throw conflict(
        'INSUFFICIENT_POINTS',
        points > balance
          ? `You only have ${balance} gift points`
          : `Gift points cannot exceed the amount payable (${maxPoints})`,
        { requested: points, balance, maxRedeemable: Math.min(balance, maxPoints) },
      );
    }

    const total = round2(pricing.total - points);
    const earned = Math.floor(total / 100);
    const expected = datePlusDays(Math.max(...lines.rows.map((l) => l.delivery_days as number)));

    const ins = await c.query(
      `INSERT INTO orders (user_id, status, subtotal, tax, delivery_charge, coupon_code, coupon_discount,
         gift_points_redeemed, gift_points_earned, total, address_id,
         ship_first_name, ship_last_name, ship_email, ship_phone, ship_line1, ship_line2, ship_city, ship_state, ship_pin, ship_country,
         expected_delivery)
       VALUES ($1,'PLACED',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       RETURNING id`,
      [
        userId, pricing.subtotal, pricing.tax, pricing.deliveryCharge, pricing.couponCode, pricing.couponDiscount,
        points, earned, total, a.id,
        a.first_name, a.last_name, a.email, `${a.phone_code} ${a.phone}`, a.line1, a.line2, a.city, a.state, a.pin, a.country,
        expected,
      ],
    );
    const orderId: number = ins.rows[0].id;

    for (const l of lines.rows) {
      await c.query(
        'INSERT INTO order_items (order_id, book_id, title_snapshot, price_snapshot, quantity) VALUES ($1,$2,$3,$4,$5)',
        [orderId, l.book_id, l.title, l.price, l.quantity],
      );
      await c.query('UPDATE books SET stock = stock - $2 WHERE id = $1', [l.book_id, l.quantity]);
    }
    if (points > 0) await c.query('UPDATE users SET gift_points = gift_points - $2 WHERE id = $1', [userId, points]);
    await c.query('DELETE FROM cart_items WHERE cart_id = $1', [cart.id]);
    await c.query('UPDATE carts SET coupon_code = NULL, updated_at = now() WHERE id = $1', [cart.id]);

    return (await fetchOrders(c, [orderId]))[0];
  });
}

// -------------------------------------------------------------------- cancel
export async function cancelOrder(userId: number, orderId: number): Promise<Order> {
  return withTx(async (c) => {
    const res = await c.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [orderId, userId]);
    const o = res.rows[0];
    if (!o) throw notFound('Order not found');
    if (o.status !== 'PLACED' && o.status !== 'PAID') {
      throw new AppError(409, 'INVALID_STATE', `Order is already ${String(o.status).toLowerCase()} and cannot be cancelled`);
    }
    if (Date.now() >= (o.placed_at as Date).getTime() + CANCEL_WINDOW_MS) {
      throw new AppError(409, 'CANCEL_WINDOW_EXPIRED', 'Orders can only be cancelled within 48 hours of placing');
    }

    await c.query(
      `UPDATE books b SET stock = b.stock + oi.quantity
       FROM order_items oi WHERE oi.order_id = $1 AND oi.book_id = b.id`,
      [orderId],
    );

    await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    let pointsDelta: number = o.gift_points_redeemed;
    let walletRefund = 0;
    const pay = await c.query("SELECT id, amount FROM payments WHERE order_id = $1 AND status = 'SUCCESS' FOR UPDATE", [orderId]);
    if (pay.rows[0]) {
      walletRefund = pay.rows[0].amount;
      pointsDelta -= o.gift_points_earned; // points earned on this payment are taken back
      await c.query("UPDATE payments SET status = 'REFUNDED', refunded_at = now() WHERE id = $1", [pay.rows[0].id]);
    }
    await c.query(
      `UPDATE users SET gift_points = GREATEST(0, gift_points + $2), wallet_balance = wallet_balance + $3 WHERE id = $1`,
      [userId, pointsDelta, walletRefund],
    );
    await c.query("UPDATE orders SET status = 'CANCELLED', cancelled_at = now() WHERE id = $1", [orderId]);
    await cancelShipment(c, orderId);
    return (await fetchOrders(c, [orderId]))[0];
  });
}

// ----------------------------------------------------------------- buy again
export async function buyAgain(userId: number, orderId: number): Promise<{ cart: Cart; skipped: { bookId: number; reason: string }[] }> {
  const skipped: { bookId: number; reason: string }[] = [];
  await withTx(async (c) => {
    const own = await c.query('SELECT id FROM orders WHERE id = $1 AND user_id = $2', [orderId, userId]);
    if (!own.rowCount) throw notFound('Order not found');
    const cart = await ensureCart(c, userId);
    const items = await c.query(
      `SELECT oi.book_id, oi.quantity, b.id AS existing_id, b.stock,
              COALESCE((SELECT quantity FROM cart_items ci WHERE ci.cart_id = $2 AND ci.book_id = oi.book_id), 0) AS in_cart
       FROM order_items oi LEFT JOIN books b ON b.id = oi.book_id
       WHERE oi.order_id = $1 ORDER BY oi.id`,
      [orderId, cart.id],
    );
    for (const i of items.rows) {
      if (i.existing_id === null) {
        skipped.push({ bookId: i.book_id, reason: 'UNAVAILABLE' });
        continue;
      }
      const room = Math.min(i.stock, 20) - i.in_cart;
      if (i.stock <= 0 || room <= 0) {
        skipped.push({ bookId: i.book_id, reason: 'OUT_OF_STOCK' });
        continue;
      }
      const add = Math.min(i.quantity, room);
      await c.query(
        `INSERT INTO cart_items (cart_id, book_id, quantity) VALUES ($1, $2, $3)
         ON CONFLICT (cart_id, book_id) DO UPDATE SET quantity = cart_items.quantity + $3`,
        [cart.id, i.book_id, add],
      );
    }
    await c.query('UPDATE carts SET updated_at = now() WHERE id = $1', [cart.id]);
  });
  return { cart: await getCart(getPool(), userId), skipped };
}
