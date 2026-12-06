/**
 * Hand-rolled fetch mock (VITE_USE_MOCK=true). It follows docs/openapi.yaml and keeps its
 * state in localStorage so a full journey survives page reloads.
 */
import type {
  Address, AddressInput, Book, Cart, CartItem, Order, OrderItem, Payment, PaymentMethod, User,
} from '../api/types';
import { books as seedBooks, brandsList, categoriesList, slugify } from './seed';
import { dateOnly, isCardNumberValid, isExpiryValid, isUpiValid } from '../lib/validation';

interface DB {
  user: User & { password: string };
  addresses: Address[];
  cart: { bookId: number; quantity: number }[];
  couponCode: string | null;
  orders: Order[];
  nextOrderId: number;
  nextAddressId: number;
  tokenUsers: string[];
  extraUsers: (User & { password: string })[];
}

const KEY = 'bw_mock_db';
const DAY = 86_400_000;

function addDays(base: Date, days: number): string {
  return dateOnly(new Date(base.getTime() + days * DAY));
}

function bookView(b: (typeof seedBooks)[number]): Book {
  const { _isoPublished, ...rest } = b;
  void _isoPublished;
  return { ...rest, deliveryDate: addDays(new Date(), b.deliveryDays) };
}
const allBooks = (): Book[] => seedBooks.map(bookView);
const findBook = (id: number) => allBooks().find((b) => b.id === id);

function seedDb(): DB {
  const now = Date.now();
  const mkOrder = (id: number, daysAgo: number, ids: number[]): Order => {
    const items: OrderItem[] = ids.map((bid) => {
      const b = findBook(bid)!;
      return { bookId: bid, title: b.title, price: b.price, quantity: 1, lineTotal: b.price, book: b };
    });
    const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
    const tax = Math.round(subtotal * 0.12 * 100) / 100;
    const delivery = subtotal >= 299 ? 0 : 40;
    const placed = new Date(now - daysAgo * DAY);
    return {
      id, status: 'DELIVERED', items, subtotal, tax, deliveryCharge: delivery, couponCode: null, couponDiscount: 0,
      giftPointsRedeemed: 0, giftPointsEarned: Math.floor((subtotal + tax + delivery) / 100),
      total: round2(subtotal + tax + delivery), shippingAddress: toShipping(defaultAddresses()[0]),
      placedAt: placed.toISOString(), paidAt: placed.toISOString(), cancelledAt: null,
      expectedDelivery: addDays(placed, 5), canCancel: false,
      cancellableUntil: new Date(placed.getTime() + 2 * DAY).toISOString(),
      payment: { id: id, method: 'CREDIT_CARD', status: 'SUCCESS', amount: round2(subtotal + tax + delivery), maskedReference: '**** **** **** 1111', transactionId: `TXN-${1000 + id}`, createdAt: placed.toISOString() },
      shipment: { status: 'DELIVERED', carrier: 'BlueDart', trackingNumber: `BD${90000 + id}`, estimatedDelivery: addDays(placed, 5) },
    };
  };
  return {
    user: { id: 1, email: 'demo@bookworm.test', name: 'Demo Reader', giftPoints: 500, walletBalance: 1000, password: 'Password123!' },
    addresses: defaultAddresses(),
    cart: [], couponCode: null,
    orders: [mkOrder(3, 4, [1, 7]), mkOrder(2, 20, [4, 8]), mkOrder(1, 45, [3])],
    nextOrderId: 4, nextAddressId: 3, tokenUsers: [], extraUsers: [],
  };
}
function defaultAddresses(): Address[] {
  return [
    { id: 1, firstName: 'Demo', lastName: 'Reader', email: 'demo@bookworm.test', phoneCode: '+91', phone: '9876543210', line1: '12 MG Road', line2: 'Indiranagar', city: 'Bengaluru', state: 'Karnataka', pin: '560001', country: 'India', isDefault: true },
    { id: 2, firstName: 'Demo', lastName: 'Reader', email: 'demo@bookworm.test', phoneCode: '+91', phone: '9876543210', line1: '45 Marine Drive', line2: null, city: 'Mumbai', state: 'Maharashtra', pin: '400020', country: 'India', isDefault: false },
  ];
}
const toShipping = (a: Address) => ({
  firstName: a.firstName, lastName: a.lastName, email: a.email, phone: `${a.phoneCode} ${a.phone}`,
  line1: a.line1, line2: a.line2 ?? null, city: a.city, state: a.state, pin: a.pin, country: a.country,
});

let memo: DB | null = null;
function db(): DB {
  if (memo) return memo;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { memo = JSON.parse(raw) as DB; return memo; }
  } catch { /* ignore */ }
  memo = seedDb();
  return memo;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(memo)); } catch { /* ignore */ }
}
export function resetMockDb() {
  memo = null;
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
const err = (status: number, code: string, message: string, details?: unknown) =>
  json(status, { error: { code, message, ...(details ? { details } : {}) } });

function authUser(init: RequestInit): (User & { password: string }) | null {
  const h = (init.headers as Record<string, string>)?.Authorization;
  if (!h) return null;
  const token = h.replace('Bearer ', '');
  if (!token.startsWith('mock-token-')) return null;
  const id = Number(token.replace('mock-token-', ''));
  if (id === db().user.id) return db().user;
  return db().extraUsers.find((u) => u.id === id) ?? null;
}
const publicUser = (u: User & { password: string }): User => ({
  id: u.id, email: u.email, name: u.name, giftPoints: u.giftPoints, walletBalance: u.walletBalance,
});

function coupon(code: string | null | undefined, subtotal: number): { ok: boolean; discount: number } {
  if (!code) return { ok: true, discount: 0 };
  const c = code.toUpperCase();
  if (c === 'WELCOME100') return subtotal >= 400 ? { ok: true, discount: 100 } : { ok: false, discount: 0 };
  if (c === 'BOOKS10') return subtotal >= 300 ? { ok: true, discount: round2(subtotal * 0.1) } : { ok: false, discount: 0 };
  return { ok: false, discount: 0 };
}

function buildCart(): Cart {
  const d = db();
  const items: CartItem[] = d.cart
    .map((l) => {
      const b = findBook(l.bookId);
      return b ? { book: b, quantity: l.quantity, lineTotal: round2(b.price * l.quantity) } : null;
    })
    .filter((x): x is CartItem => !!x);
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const tax = round2(subtotal * 0.12);
  const deliveryCharge = items.length === 0 || subtotal >= 299 ? 0 : 40;
  let couponCode = d.couponCode;
  let couponDiscount = 0;
  if (couponCode) {
    const r = coupon(couponCode, subtotal);
    if (r.ok) couponDiscount = r.discount; else couponCode = null;
  }
  return {
    items,
    summary: {
      itemCount: items.reduce((s, i) => s + i.quantity, 0), subtotal, tax, deliveryCharge,
      couponCode, couponDiscount, total: round2(subtotal + tax + deliveryCharge - couponDiscount),
    },
  };
}

function withCancel(o: Order): Order {
  const until = new Date(o.placedAt).getTime() + 2 * DAY;
  const canCancel = (o.status === 'PLACED' || o.status === 'PAID') && Date.now() < until;
  return { ...o, canCancel, cancellableUntil: new Date(until).toISOString() };
}

function recommend(userId: number, limit: number): { basedOn: 'ORDER_HISTORY' | 'POPULAR'; items: Book[] } {
  const d = db();
  const bought = new Set<number>();
  const cats = new Set<number>();
  const auths = new Set<number>();
  for (const o of d.orders.filter((x) => x.status !== 'CANCELLED')) {
    for (const it of o.items) {
      bought.add(it.bookId);
      const b = findBook(it.bookId);
      b?.categories.forEach((c) => cats.add(c.id));
      if (b) auths.add(b.author.id);
    }
  }
  void userId;
  if (bought.size === 0) return { basedOn: 'POPULAR', items: allBooks().filter((b) => b.isBestseller).slice(0, limit) };
  const scored = allBooks()
    .filter((b) => !bought.has(b.id))
    .map((b) => ({ b, s: b.categories.filter((c) => cats.has(c.id)).length + (auths.has(b.author.id) ? 2 : 0) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.b.id - b.b.id);
  return { basedOn: 'ORDER_HISTORY', items: scored.slice(0, limit).map((x) => x.b) };
}

function filterBooks(sp: URLSearchParams) {
  let list = allBooks();
  const q = sp.get('q')?.toLowerCase().trim();
  if (q) list = list.filter((b) => `${b.title} ${b.author.name} ${b.description}`.toLowerCase().includes(q));
  const category = sp.get('category');
  if (category) list = list.filter((b) => b.categories.some((c) => String(c.id) === category || c.slug === category));
  const brand = sp.get('brand');
  if (brand) list = list.filter((b) => String(b.author.id) === brand);
  const language = sp.get('language');
  if (language) list = list.filter((b) => b.language === language);
  const format = sp.get('format');
  if (format) list = list.filter((b) => b.format === format);
  const min = sp.get('minPrice');
  if (min) list = list.filter((b) => b.price >= Number(min));
  const max = sp.get('maxPrice');
  if (max) list = list.filter((b) => b.price <= Number(max));
  const sort = sp.get('sort') ?? 'relevance';
  if (sort === 'price_asc') list.sort((a, b) => a.price - b.price);
  if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
  if (sort === 'newest') list.sort((a, b) => b.id - a.id);
  const pageSize = Math.min(50, Math.max(1, Number(sp.get('pageSize') ?? 12)));
  const page = Math.max(1, Number(sp.get('page') ?? 1));
  const total = list.length;
  return { items: list.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

type Body = Record<string, unknown>;

export async function mockFetch(url: string, init: RequestInit = {}): Promise<Response> {
  await delay();
  const u = new URL(url);
  const path = u.pathname.replace(/^.*\/api\/v1/, '');
  const method = (init.method ?? 'GET').toUpperCase();
  const sp = u.searchParams;
  const body: Body = init.body ? (JSON.parse(init.body as string) as Body) : {};
  const d = db();
  const user = authUser(init);
  const need = () => (user ? null : err(401, 'UNAUTHORIZED', 'Authentication required'));
  let m: RegExpMatchArray | null;

  // ---- auth
  if (path === '/auth/login' && method === 'POST') {
    const email = String(body.email ?? '').toLowerCase();
    const pw = String(body.password ?? '');
    if (!email || !pw) return err(400, 'VALIDATION_ERROR', 'Invalid request', [{ field: 'email', message: 'Required' }]);
    const found = [d.user, ...d.extraUsers].find((x) => x.email === email && x.password === pw);
    if (!found) return err(401, 'UNAUTHORIZED', 'Invalid email or password');
    return json(200, { token: `mock-token-${found.id}`, user: publicUser(found) });
  }
  if (path === '/auth/register' && method === 'POST') {
    const email = String(body.email ?? '').toLowerCase();
    if ([d.user, ...d.extraUsers].some((x) => x.email === email)) return err(409, 'EMAIL_TAKEN', 'Email is already registered');
    const nu = { id: 10 + d.extraUsers.length, email, name: String(body.name), password: String(body.password), giftPoints: 0, walletBalance: 0 };
    d.extraUsers.push(nu); save();
    return json(201, { token: `mock-token-${nu.id}`, user: publicUser(nu) });
  }
  if (path === '/auth/me' && method === 'GET') return need() ?? json(200, publicUser(user!));

  // ---- catalog
  if (path === '/categories') return json(200, { items: categoriesList(sp.get('primaryOnly') !== 'false') });
  if (path === '/brands') return json(200, { items: brandsList() });
  if (path === '/books/home') {
    const all = allBooks();
    const rec = user ? recommend(user.id, 3).items : all.filter((b) => b.isBestseller).slice(0, 3);
    return json(200, {
      recommended: rec.length ? rec : all.slice(0, 3),
      bestsellers: all.filter((b) => b.isBestseller).slice(0, 3),
      newLaunches: all.filter((b) => b.isNewLaunch).slice(0, 3),
    });
  }
  if (path === '/books' && method === 'GET') return json(200, filterBooks(sp));
  if ((m = path.match(/^\/books\/(\d+)$/))) {
    const b = findBook(Number(m[1]));
    if (!b) return err(404, 'NOT_FOUND', 'Resource not found');
    const related = allBooks()
      .filter((x) => x.id !== b.id && (x.categories.some((c) => b.categories.some((bc) => bc.id === c.id && bc.slug !== 'fiction' && bc.slug !== 'non-fiction')) || x.author.id === b.author.id))
      .slice(0, 6);
    return json(200, { ...b, relatedBooks: related });
  }
  if (path === '/recommendations') { const e = need(); if (e) return e; return json(200, recommend(user!.id, Number(sp.get('limit') ?? 6))); }

  // ---- cart
  if (path === '/cart') {
    const e = need(); if (e) return e;
    if (method === 'GET') return json(200, buildCart());
    if (method === 'DELETE') { d.cart = []; d.couponCode = null; save(); return json(200, buildCart()); }
    if (method === 'PUT') {
      const items = (body.items as { bookId: number; quantity: number }[]) ?? [];
      for (const it of items) if (!findBook(it.bookId)) return err(404, 'NOT_FOUND', 'Book not found');
      d.cart = items.map((i) => ({ bookId: i.bookId, quantity: Math.min(20, Math.max(1, i.quantity)) }));
      const code = (body.couponCode as string | null | undefined) ?? null;
      if (code) {
        const sub = buildCartSubtotal(d.cart);
        if (!coupon(code, sub).ok) return err(409, 'INVALID_COUPON', 'Coupon is invalid or the order does not meet its minimum amount');
      }
      d.couponCode = code ? code.toUpperCase() : null; save();
      return json(200, buildCart());
    }
  }
  if (path === '/cart/items' && method === 'POST') {
    const e = need(); if (e) return e;
    const id = Number(body.bookId); const qty = Number(body.quantity ?? 1);
    const b = findBook(id);
    if (!b) return err(404, 'NOT_FOUND', 'Book not found');
    const line = d.cart.find((l) => l.bookId === id);
    const nq = (line?.quantity ?? 0) + qty;
    if (nq > 20) return err(409, 'OUT_OF_STOCK', 'You can order at most 20 copies of a book');
    if (line) line.quantity = nq; else d.cart.push({ bookId: id, quantity: qty });
    save();
    return json(201, buildCart());
  }
  if ((m = path.match(/^\/cart\/items\/(\d+)$/))) {
    const e = need(); if (e) return e;
    const id = Number(m[1]);
    const line = d.cart.find((l) => l.bookId === id);
    if (!line) return err(404, 'NOT_FOUND', 'Item not in cart');
    if (method === 'PATCH') line.quantity = Math.min(20, Math.max(1, Number(body.quantity)));
    if (method === 'DELETE') d.cart = d.cart.filter((l) => l.bookId !== id);
    save();
    return json(200, buildCart());
  }

  // ---- addresses
  if (path === '/addresses') {
    const e = need(); if (e) return e;
    if (method === 'GET') return json(200, { items: [...d.addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault)) });
    if (method === 'POST') {
      const a = body as unknown as AddressInput;
      const missing = (['firstName', 'lastName', 'email', 'phone', 'line1', 'city', 'state', 'pin'] as const)
        .filter((k) => !a[k]).map((field) => ({ field, message: 'Required' }));
      if (missing.length) return err(400, 'VALIDATION_ERROR', 'Invalid request', missing);
      const na: Address = { ...a, id: d.nextAddressId++, phoneCode: a.phoneCode ?? '+91', country: a.country ?? 'India', isDefault: !!a.isDefault };
      if (na.isDefault) d.addresses.forEach((x) => (x.isDefault = false));
      d.addresses.push(na); save();
      return json(201, na);
    }
  }

  // ---- orders
  if (path === '/orders' && method === 'GET') {
    const e = need(); if (e) return e;
    const page = Number(sp.get('page') ?? 1); const pageSize = Number(sp.get('pageSize') ?? 12);
    const sorted = [...d.orders].sort((a, b) => b.placedAt.localeCompare(a.placedAt)).map(withCancel);
    return json(200, { items: sorted.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: sorted.length, totalPages: Math.max(1, Math.ceil(sorted.length / pageSize)) });
  }
  if (path === '/orders' && method === 'POST') {
    const e = need(); if (e) return e;
    const cart = buildCart();
    if (!cart.items.length) return err(409, 'CART_EMPTY', 'Your cart is empty');
    const addr = d.addresses.find((a) => a.id === Number(body.addressId));
    if (!addr) return err(404, 'NOT_FOUND', 'Address not found');
    const code = (body.couponCode as string | null | undefined) ?? cart.summary.couponCode ?? null;
    const cp = coupon(code, cart.summary.subtotal);
    if (code && !cp.ok) return err(409, 'INVALID_COUPON', 'Coupon is invalid');
    const pts = Number(body.giftPointsToRedeem ?? 0);
    const payable = round2(cart.summary.subtotal + cart.summary.tax + cart.summary.deliveryCharge - cp.discount);
    if (pts > d.user.giftPoints || pts > payable) return err(409, 'INSUFFICIENT_POINTS', 'Too many gift points requested');
    const placed = new Date();
    const items: OrderItem[] = cart.items.map((i) => ({ bookId: i.book.id, title: i.book.title, price: i.book.price, quantity: i.quantity, lineTotal: i.lineTotal, book: i.book }));
    const maxDays = Math.max(...cart.items.map((i) => i.book.deliveryDays));
    const order: Order = {
      id: d.nextOrderId++, status: 'PLACED', items, subtotal: cart.summary.subtotal, tax: cart.summary.tax,
      deliveryCharge: cart.summary.deliveryCharge, couponCode: code ? code.toUpperCase() : null, couponDiscount: cp.discount,
      giftPointsRedeemed: pts, giftPointsEarned: 0, total: round2(payable - pts), shippingAddress: toShipping(addr),
      placedAt: placed.toISOString(), paidAt: null, cancelledAt: null, expectedDelivery: addDays(placed, maxDays),
      canCancel: true, cancellableUntil: new Date(placed.getTime() + 2 * DAY).toISOString(),
    };
    d.user.giftPoints -= pts;
    d.orders.push(order); d.cart = []; d.couponCode = null; save();
    return json(201, withCancel(order));
  }
  if ((m = path.match(/^\/orders\/(\d+)$/)) && method === 'GET') {
    const e = need(); if (e) return e;
    const o = d.orders.find((x) => x.id === Number(m![1]));
    return o ? json(200, withCancel(o)) : err(404, 'NOT_FOUND', 'Resource not found');
  }
  if ((m = path.match(/^\/orders\/(\d+)\/cancel$/)) && method === 'POST') {
    const e = need(); if (e) return e;
    const o = d.orders.find((x) => x.id === Number(m![1]));
    if (!o) return err(404, 'NOT_FOUND', 'Resource not found');
    if (o.status !== 'PLACED' && o.status !== 'PAID') return err(409, 'INVALID_STATE', 'Order is already cancelled or shipped');
    if (!withCancel(o).canCancel) return err(409, 'CANCEL_WINDOW_EXPIRED', 'Orders can only be cancelled within 48 hours of placing');
    if (o.payment?.status === 'SUCCESS') {
      o.payment.status = 'REFUNDED'; o.payment.refundedAt = new Date().toISOString();
      d.user.walletBalance = round2(d.user.walletBalance + o.payment.amount);
      d.user.giftPoints = Math.max(0, d.user.giftPoints - o.giftPointsEarned);
    }
    d.user.giftPoints += o.giftPointsRedeemed;
    o.status = 'CANCELLED'; o.cancelledAt = new Date().toISOString(); save();
    return json(200, withCancel(o));
  }
  if ((m = path.match(/^\/orders\/(\d+)\/buy-again$/)) && method === 'POST') {
    const e = need(); if (e) return e;
    const o = d.orders.find((x) => x.id === Number(m![1]));
    if (!o) return err(404, 'NOT_FOUND', 'Resource not found');
    for (const it of o.items) {
      const line = d.cart.find((l) => l.bookId === it.bookId);
      if (line) line.quantity = Math.min(20, line.quantity + it.quantity); else d.cart.push({ bookId: it.bookId, quantity: it.quantity });
    }
    save();
    return json(200, { cart: buildCart(), skipped: [] });
  }

  // ---- payments
  if (path === '/payments/methods') {
    const e = need(); if (e) return e;
    return json(200, {
      walletBalance: d.user.walletBalance,
      methods: [
        { method: 'CREDIT_CARD', label: 'Credit Card', fields: ['cardNumber', 'nameOnCard', 'expiry', 'cvv'] },
        { method: 'DEBIT_CARD', label: 'Debit Card', fields: ['cardNumber', 'nameOnCard', 'expiry', 'cvv'] },
        { method: 'UPI', label: 'UPI', fields: ['upiId'] },
        { method: 'WALLET', label: 'Wallet', fields: [] },
      ],
    });
  }
  if (path === '/payments' && method === 'POST') {
    const e = need(); if (e) return e;
    const o = d.orders.find((x) => x.id === Number(body.orderId));
    if (!o) return err(404, 'NOT_FOUND', 'Order not found');
    if (o.status !== 'PLACED') return err(409, 'INVALID_STATE', 'Order is not awaiting payment');
    const pm = body.method as PaymentMethod;
    const det = (body.details ?? {}) as Record<string, string>;
    let masked: string | null = 'WALLET';
    if (pm === 'CREDIT_CARD' || pm === 'DEBIT_CARD') {
      if (!isCardNumberValid(det.cardNumber ?? '') || !isExpiryValid(det.expiry ?? '') || !/^[0-9]{3,4}$/.test(det.cvv ?? '') || !det.nameOnCard) {
        return err(400, 'VALIDATION_ERROR', 'Invalid request', [{ field: 'details', message: 'Invalid card details' }]);
      }
      const digits = det.cardNumber.replace(/\D/g, '');
      if (digits.endsWith('0000')) return err(402, 'PAYMENT_DECLINED', 'Card was declined', { reason: 'CARD_DECLINED' });
      masked = `**** **** **** ${digits.slice(-4)}`;
    } else if (pm === 'UPI') {
      if (!isUpiValid(det.upiId ?? '')) return err(402, 'PAYMENT_DECLINED', 'UPI id is not valid', { reason: 'INVALID_UPI' });
      masked = det.upiId.replace(/^(.{2}).*(@.*)$/, '$1***$2');
    } else if (pm === 'WALLET') {
      if (d.user.walletBalance < o.total) return err(402, 'PAYMENT_DECLINED', 'Insufficient wallet balance', { reason: 'INSUFFICIENT_FUNDS' });
      d.user.walletBalance = round2(d.user.walletBalance - o.total);
    }
    const now = new Date().toISOString();
    const payment: Payment = { id: o.id, method: pm, status: 'SUCCESS', amount: o.total, maskedReference: masked, transactionId: `TXN-${Date.now()}`, createdAt: now };
    o.payment = payment; o.status = 'PAID'; o.paidAt = now; o.giftPointsEarned = Math.floor(o.total / 100);
    d.user.giftPoints += o.giftPointsEarned;
    o.shipment = { status: 'PENDING', carrier: null, trackingNumber: null, estimatedDelivery: o.expectedDelivery };
    save();
    return json(201, { payment, order: withCancel(o) });
  }
  if (path === '/gift-points') {
    const e = need(); if (e) return e;
    return json(200, { balance: d.user.giftPoints, pointValueInr: 1, earnRule: '1 point for every INR 100 paid' });
  }
  void slugify;
  return err(404, 'NOT_FOUND', `No mock route for ${method} ${path}`);
}

function buildCartSubtotal(lines: { bookId: number; quantity: number }[]): number {
  return lines.reduce((s, l) => s + (findBook(l.bookId)?.price ?? 0) * l.quantity, 0);
}
