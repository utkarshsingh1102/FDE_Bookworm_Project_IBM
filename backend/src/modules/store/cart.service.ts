import { PoolClient } from 'pg';
import { Db, getPool, withTx } from '../../db/pool';
import { AppError, conflict, notFound } from '../../errors';
import { Book, getBooksByIds } from '../catalog/service';
import { computePricing, couponProblem, findCoupon, requireCoupon } from './pricing';

export interface Cart {
  items: { book: Book; quantity: number; lineTotal: number }[];
  summary: {
    itemCount: number;
    subtotal: number;
    tax: number;
    deliveryCharge: number;
    couponCode: string | null;
    couponDiscount: number;
    total: number;
  };
}

export async function ensureCart(db: Db, userId: number): Promise<{ id: number; couponCode: string | null }> {
  const { rows } = await db.query(
    `INSERT INTO carts (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
     RETURNING id, coupon_code`,
    [userId],
  );
  return { id: rows[0].id, couponCode: rows[0].coupon_code };
}

export async function getCart(db: Db, userId: number): Promise<Cart> {
  const cart = await ensureCart(db, userId);
  const { rows } = await db.query(
    'SELECT book_id, quantity FROM cart_items WHERE cart_id = $1 ORDER BY added_at, book_id',
    [cart.id],
  );
  const books = await getBooksByIds(db, rows.map((r) => r.book_id));
  const qtyById = new Map<number, number>(rows.map((r) => [r.book_id, r.quantity]));
  const items = books.map((book) => {
    const quantity = qtyById.get(book.id) as number;
    return { book, quantity, lineTotal: Math.round(book.price * quantity * 100) / 100 };
  });
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  let coupon = cart.couponCode ? await findCoupon(db, cart.couponCode) : null;
  if (couponProblem(coupon, subtotal)) coupon = null; // ineligible coupons are ignored until the cart qualifies again
  const p = computePricing(subtotal, coupon);
  return {
    items,
    summary: {
      itemCount: items.reduce((s, i) => s + i.quantity, 0),
      subtotal: p.subtotal,
      tax: p.tax,
      deliveryCharge: p.deliveryCharge,
      couponCode: p.couponCode,
      couponDiscount: p.couponDiscount,
      total: p.total,
    },
  };
}

async function lockBook(db: PoolClient, bookId: number) {
  const { rows } = await db.query('SELECT id, title, stock FROM books WHERE id = $1', [bookId]);
  if (!rows[0]) throw notFound('Book not found');
  return rows[0] as { id: number; title: string; stock: number };
}

function assertStock(book: { id: number; title: string; stock: number }, wanted: number) {
  if (wanted > book.stock) {
    throw conflict('OUT_OF_STOCK', book.stock === 0 ? `${book.title} is out of stock` : `Only ${book.stock} copies of ${book.title} are available`, {
      bookId: book.id,
      available: book.stock,
    });
  }
}

export async function addItem(userId: number, bookId: number, quantity: number): Promise<Cart> {
  await withTx(async (c) => {
    const cart = await ensureCart(c, userId);
    const book = await lockBook(c, bookId);
    const cur = await c.query('SELECT quantity FROM cart_items WHERE cart_id = $1 AND book_id = $2', [cart.id, bookId]);
    const next = (cur.rows[0]?.quantity ?? 0) + quantity;
    if (next > 20) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request', [
        { field: 'quantity', message: 'A cart line can hold at most 20 copies' },
      ]);
    }
    assertStock(book, next);
    await c.query(
      `INSERT INTO cart_items (cart_id, book_id, quantity) VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, book_id) DO UPDATE SET quantity = $3`,
      [cart.id, bookId, next],
    );
    await c.query('UPDATE carts SET updated_at = now() WHERE id = $1', [cart.id]);
  });
  return getCart(getPool(), userId);
}

export async function setQuantity(userId: number, bookId: number, quantity: number): Promise<Cart> {
  await withTx(async (c) => {
    const cart = await ensureCart(c, userId);
    const cur = await c.query('SELECT 1 FROM cart_items WHERE cart_id = $1 AND book_id = $2', [cart.id, bookId]);
    if (!cur.rowCount) throw notFound('Book is not in your cart');
    assertStock(await lockBook(c, bookId), quantity);
    await c.query('UPDATE cart_items SET quantity = $3 WHERE cart_id = $1 AND book_id = $2', [cart.id, bookId, quantity]);
    await c.query('UPDATE carts SET updated_at = now() WHERE id = $1', [cart.id]);
  });
  return getCart(getPool(), userId);
}

export async function removeItem(userId: number, bookId: number): Promise<Cart> {
  const cart = await ensureCart(getPool(), userId);
  const res = await getPool().query('DELETE FROM cart_items WHERE cart_id = $1 AND book_id = $2', [cart.id, bookId]);
  if (!res.rowCount) throw notFound('Book is not in your cart');
  return getCart(getPool(), userId);
}

export async function clearCart(userId: number): Promise<Cart> {
  const db = getPool();
  const cart = await ensureCart(db, userId);
  await db.query('DELETE FROM cart_items WHERE cart_id = $1', [cart.id]);
  await db.query('UPDATE carts SET coupon_code = NULL, updated_at = now() WHERE id = $1', [cart.id]);
  return getCart(db, userId);
}

export async function replaceCart(
  userId: number,
  input: { items: { bookId: number; quantity: number }[]; couponCode?: string | null },
): Promise<Cart> {
  // merge duplicate lines
  const merged = new Map<number, number>();
  for (const i of input.items) merged.set(i.bookId, (merged.get(i.bookId) ?? 0) + i.quantity);
  for (const [bookId, q] of merged) {
    if (q > 20) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request', [
        { field: 'items', message: `Book ${bookId}: a cart line can hold at most 20 copies` },
      ]);
    }
  }
  await withTx(async (c) => {
    const cart = await ensureCart(c, userId);
    let subtotal = 0;
    for (const [bookId, q] of [...merged].sort((a, b) => a[0] - b[0])) {
      const { rows } = await c.query('SELECT id, title, stock, price FROM books WHERE id = $1', [bookId]);
      if (!rows[0]) throw notFound(`Book ${bookId} not found`);
      assertStock(rows[0], q);
      subtotal += rows[0].price * q;
    }
    const code = input.couponCode?.trim();
    const coupon = code ? await requireCoupon(c, code, subtotal) : null;
    await c.query('DELETE FROM cart_items WHERE cart_id = $1', [cart.id]);
    for (const [bookId, q] of merged) {
      await c.query('INSERT INTO cart_items (cart_id, book_id, quantity) VALUES ($1, $2, $3)', [cart.id, bookId, q]);
    }
    await c.query('UPDATE carts SET coupon_code = $2, updated_at = now() WHERE id = $1', [cart.id, coupon ? coupon.code : null]);
  });
  return getCart(getPool(), userId);
}
