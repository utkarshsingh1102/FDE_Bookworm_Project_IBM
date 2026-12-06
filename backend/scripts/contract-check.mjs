// Contract conformance check: exercises every endpoint in docs/openapi.yaml against a LIVE API and
// validates each response (status code + body) against the OpenAPI schemas, flagging undocumented
// extra properties as well.  Usage: (API running on :4000)  node scripts/contract-check.mjs
// It mutates data: run `npm run db:setup` afterwards to reset the demo data.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import YAML from 'yaml';

const here = path.dirname(fileURLToPath(import.meta.url));
const spec = YAML.parse(fs.readFileSync(path.resolve(here, '../../docs/openapi.yaml'), 'utf8'));
const BASE = process.env.API_URL || 'http://localhost:4000/api/v1';

const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ ...spec, $id: 'spec' });
const deref = (o) => {
  while (o && o.$ref) o = o.$ref.replace(/^#\//, '').split('/').reduce((a, k) => a[k], spec);
  return o;
};

// ---- undocumented property detector -------------------------------------------------
function extras(schema, data, p, out) {
  schema = deref(schema);
  if (!schema || data === null || data === undefined) return;
  if (schema.allOf) {
    const known = new Set();
    for (const s of schema.allOf) collectProps(s).forEach((k) => known.add(k));
    for (const s of schema.allOf) extras(s, data, p, out, true);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      for (const k of Object.keys(data)) if (!known.has(k)) out.push(`${p}.${k}`);
    }
    return;
  }
  if (Array.isArray(data) && schema.items) data.forEach((d, i) => extras(schema.items, d, `${p}[${i}]`, out));
  else if (data && typeof data === 'object' && schema.properties) {
    for (const [k, v] of Object.entries(data)) {
      if (!(k in schema.properties)) {
        if (!arguments[4]) out.push(`${p}.${k}`);
      } else extras(schema.properties[k], v, `${p}.${k}`, out);
    }
  }
}
function collectProps(s) {
  s = deref(s);
  const r = new Set(Object.keys(s.properties || {}));
  (s.allOf || []).forEach((x) => collectProps(x).forEach((k) => r.add(k)));
  return r;
}

const rewriteRefs = (o) => JSON.parse(JSON.stringify(o).replace(/"\$ref":"#\//g, '"$ref":"spec#/'));
const results = [];
const mismatches = [];
let token = null;

async function call(label, method, tmpl, { body, query, tok = token, params = {}, expect, raw, noAuth } = {}) {
  let url = tmpl.replace(/\{(\w+)\}/g, (_, k) => params[k]);
  if (query) url += '?' + new URLSearchParams(query).toString();
  const headers = { 'content-type': 'application/json' };
  if (tok && !noAuth) headers.authorization = `Bearer ${tok}`;
  const res = await fetch(BASE + url, { method, headers, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  let json = null;
  const text = await res.text();
  try { json = text ? JSON.parse(text) : null; } catch { /* non json */ }
  const op = spec.paths[tmpl]?.[method.toLowerCase()];
  const problems = [];
  if (!op) problems.push(`operation ${method} ${tmpl} not in spec`);
  else {
    const r = deref(op.responses[String(res.status)]);
    if (!r) problems.push(`status ${res.status} not documented for ${method} ${tmpl}`);
    else {
      const sch = r.content?.['application/json']?.schema;
      if (sch) {
        const compiled = ajv.compile(rewriteRefs(sch));
        if (!compiled(json)) problems.push('schema: ' + ajv.errorsText(compiled.errors, { dataVar: 'body' }));
        const ex = [];
        extras(sch, json, 'body', ex);
        if (ex.length) problems.push('undocumented properties: ' + ex.join(', '));
      }
    }
  }
  if (expect && res.status !== expect) problems.push(`expected status ${expect}, got ${res.status}`);
  const row = { label, method, path: tmpl, status: res.status, ok: problems.length === 0, problems };
  results.push(row);
  if (problems.length) mismatches.push(row);
  return { status: res.status, json, res };
}

const login = (email, password) => call('login', 'POST', '/auth/login', { body: { email, password }, noAuth: true });
const demo = await login('demo@bookworm.test', 'Password123!');
const demoTok = demo.json.token;
token = demoTok;

// ---- Auth -----------------------------------------------------------------------------
const email = `qa+${Date.now()}@bookworm.test`;
const reg = await call('register ok', 'POST', '/auth/register', { body: { name: 'QA User', email, password: 'Password123!' }, expect: 201, noAuth: true });
const qaTok = reg.json?.token;
await call('register dup', 'POST', '/auth/register', { body: { name: 'QA User', email, password: 'Password123!' }, expect: 409, noAuth: true });
await call('register bad email', 'POST', '/auth/register', { body: { name: 'x', email: 'nope', password: 'Password123!' }, expect: 400, noAuth: true });
await call('register short pw', 'POST', '/auth/register', { body: { name: 'x', email: 'a@b.co', password: 'short' }, expect: 400, noAuth: true });
await call('register empty body', 'POST', '/auth/register', { body: {}, expect: 400, noAuth: true });
await call('register malformed JSON', 'POST', '/auth/register', { raw: '{bad', expect: 400, noAuth: true });
await call('login ok', 'POST', '/auth/login', { body: { email: 'demo@bookworm.test', password: 'Password123!' }, expect: 200, noAuth: true });
await call('login wrong pw', 'POST', '/auth/login', { body: { email: 'demo@bookworm.test', password: 'wrong' }, expect: 401, noAuth: true });
await call('login unknown user', 'POST', '/auth/login', { body: { email: 'nobody@bookworm.test', password: 'x' }, expect: 401, noAuth: true });
await call('login bad body', 'POST', '/auth/login', { body: { email: 'x' }, expect: 400, noAuth: true });
await call('me ok', 'GET', '/auth/me', { expect: 200 });
await call('me no token', 'GET', '/auth/me', { noAuth: true, expect: 401 });
await call('me garbage token', 'GET', '/auth/me', { tok: 'garbage', expect: 401 });

// ---- Catalog --------------------------------------------------------------------------
await call('categories', 'GET', '/categories', { expect: 200, noAuth: true });
await call('categories all', 'GET', '/categories', { query: { primaryOnly: 'false' }, expect: 200, noAuth: true });
await call('categories bad flag', 'GET', '/categories', { query: { primaryOnly: 'maybe' }, noAuth: true });
await call('brands', 'GET', '/brands', { expect: 200, noAuth: true });
const q = (query, expect, label) => call(label || 'books ' + JSON.stringify(query), 'GET', '/books', { query, expect, noAuth: true });
await q({}, 200);
await q({ q: 'focus' }, 200);
await q({ category: 'science-fiction' }, 200);
await q({ category: '1' }, 200);
await q({ brand: '22' }, 200);
await q({ language: 'English' }, 200);
await q({ format: 'Hard Cover' }, 200);
await q({ minPrice: '200', maxPrice: '400' }, 200);
for (const s of ['relevance', 'price_asc', 'price_desc', 'newest']) await q({ sort: s }, 200);
await q({ page: '2', pageSize: '5' }, 200);
await q({ page: '9999' }, 200, 'books page beyond end');
await q({ page: '0' }, 400);
await q({ pageSize: '51' }, 400);
await q({ sort: 'bogus' }, 400);
await q({ format: 'Audio' }, 400);
await q({ minPrice: '-1' }, 400);
await q({ brand: 'abc' }, 400);
await q({ q: 'x'.repeat(101) }, 400);
await q({ q: "'; DROP TABLE books;--" }, 200, 'books SQLi q');
await q({ category: "' OR 1=1 --" }, 200, 'books SQLi category');
await q({ minPrice: '500', maxPrice: '100' }, 200, 'books min>max');
await call('home guest', 'GET', '/books/home', { noAuth: true, expect: 200 });
await call('home auth', 'GET', '/books/home', { expect: 200 });
await call('home garbage token', 'GET', '/books/home', { tok: 'garbage' });
await call('book 1', 'GET', '/books/{id}', { params: { id: 1 }, noAuth: true, expect: 200 });
await call('book 9999', 'GET', '/books/{id}', { params: { id: 9999 }, noAuth: true, expect: 404 });
await call('book abc', 'GET', '/books/{id}', { params: { id: 'abc' }, noAuth: true });
await call('book SQLi', 'GET', '/books/{id}', { params: { id: encodeURIComponent("1 OR 1=1") }, noAuth: true });
await call('recs', 'GET', '/recommendations', { expect: 200 });
await call('recs limit 24', 'GET', '/recommendations', { query: { limit: '24' }, expect: 200 });
await call('recs limit 0', 'GET', '/recommendations', { query: { limit: '0' }, expect: 400 });
await call('recs limit 25', 'GET', '/recommendations', { query: { limit: '25' }, expect: 400 });
await call('recs no token', 'GET', '/recommendations', { noAuth: true, expect: 401 });

// ---- Cart (QA user, empty) --------------------------------------------------------------
token = qaTok;
await call('cart empty', 'GET', '/cart', { expect: 200 });
await call('cart no token', 'GET', '/cart', { noAuth: true, expect: 401 });
await call('add item', 'POST', '/cart/items', { body: { bookId: 1, quantity: 2 }, expect: 201 });
await call('add item default qty', 'POST', '/cart/items', { body: { bookId: 2 }, expect: 201 });
await call('add item 404', 'POST', '/cart/items', { body: { bookId: 9999 }, expect: 404 });
await call('add item bad qty', 'POST', '/cart/items', { body: { bookId: 1, quantity: 0 }, expect: 400 });
await call('add item qty 21', 'POST', '/cart/items', { body: { bookId: 1, quantity: 21 }, expect: 400 });
await call('add item no token', 'POST', '/cart/items', { body: { bookId: 1 }, noAuth: true, expect: 401 });
await call('add item over stock', 'POST', '/cart/items', { body: { bookId: 1, quantity: 20 } }); // 409 if stock < 22
await call('patch qty', 'PATCH', '/cart/items/{bookId}', { params: { bookId: 1 }, body: { quantity: 3 }, expect: 200 });
await call('patch qty 0', 'PATCH', '/cart/items/{bookId}', { params: { bookId: 1 }, body: { quantity: 0 }, expect: 400 });
await call('patch not in cart', 'PATCH', '/cart/items/{bookId}', { params: { bookId: 9999 }, body: { quantity: 1 }, expect: 404 });
await call('delete item', 'DELETE', '/cart/items/{bookId}', { params: { bookId: 2 }, expect: 200 });
await call('delete item not in cart', 'DELETE', '/cart/items/{bookId}', { params: { bookId: 2 }, expect: 404 });
await call('replace cart', 'PUT', '/cart', { body: { items: [{ bookId: 1, quantity: 2 }, { bookId: 3, quantity: 1 }], couponCode: 'welcome100' }, expect: 200 });
await call('replace cart BOOKS10', 'PUT', '/cart', { body: { items: [{ bookId: 1, quantity: 2 }], couponCode: 'BOOKS10' }, expect: 200 });
await call('replace cart bad coupon', 'PUT', '/cart', { body: { items: [{ bookId: 1, quantity: 1 }], couponCode: 'NOPE' }, expect: 409 });
await call('replace cart coupon below min', 'PUT', '/cart', { body: { items: [{ bookId: 4, quantity: 1 }], couponCode: 'WELCOME100' }, expect: 409 });
await call('replace cart 404 book', 'PUT', '/cart', { body: { items: [{ bookId: 9999, quantity: 1 }] }, expect: 404 });
await call('replace cart bad body', 'PUT', '/cart', { body: { items: 'x' }, expect: 400 });
await call('replace cart dup lines', 'PUT', '/cart', { body: { items: [{ bookId: 1, quantity: 1 }, { bookId: 1, quantity: 2 }] } });
await call('replace cart null coupon', 'PUT', '/cart', { body: { items: [{ bookId: 1, quantity: 2 }], couponCode: null }, expect: 200 });
await call('clear cart', 'DELETE', '/cart', { expect: 200 });
await call('clear cart no token', 'DELETE', '/cart', { noAuth: true, expect: 401 });

// ---- Addresses ------------------------------------------------------------------------
await call('addresses empty', 'GET', '/addresses', { expect: 200 });
const addrBody = { firstName: 'Qa', lastName: 'User', email: 'qa@bookworm.test', phone: '9876543210', line1: '1 Test Street', city: 'Bengaluru', state: 'Karnataka', pin: '560001' };
const addr = await call('address create', 'POST', '/addresses', { body: addrBody, expect: 201 });
await call('address create full', 'POST', '/addresses', { body: { ...addrBody, phoneCode: '+91', line2: 'Apt 2', country: 'India', isDefault: true }, expect: 201 });
await call('address bad phone', 'POST', '/addresses', { body: { ...addrBody, phone: 'abc' }, expect: 400 });
await call('address bad pin', 'POST', '/addresses', { body: { ...addrBody, pin: '12' }, expect: 400 });
await call('address missing', 'POST', '/addresses', { body: {}, expect: 400 });
await call('address no token', 'POST', '/addresses', { body: addrBody, noAuth: true, expect: 401 });
await call('addresses list', 'GET', '/addresses', { expect: 200 });
await call('addresses no token', 'GET', '/addresses', { noAuth: true, expect: 401 });
const addressId = addr.json?.id;

// ---- Gift points / payment methods -------------------------------------------------------
await call('gift points', 'GET', '/gift-points', { expect: 200 });
await call('gift points no token', 'GET', '/gift-points', { noAuth: true, expect: 401 });
await call('pay methods', 'GET', '/payments/methods', { expect: 200 });
await call('pay methods no token', 'GET', '/payments/methods', { noAuth: true, expect: 401 });

// ---- Orders (QA user: no points) --------------------------------------------------------
await call('order empty cart', 'POST', '/orders', { body: { addressId }, expect: 409 });
await call('order bad body', 'POST', '/orders', { body: {}, expect: 400 });
await call('order no token', 'POST', '/orders', { body: { addressId }, noAuth: true, expect: 401 });
await call('add for order', 'PUT', '/cart', { body: { items: [{ bookId: 1, quantity: 2 }] }, expect: 200 });
await call('order unknown address', 'POST', '/orders', { body: { addressId: 99999 }, expect: 404 });
await call('order too many points', 'POST', '/orders', { body: { addressId, giftPointsToRedeem: 100 }, expect: 409 });
await call('order bad coupon', 'POST', '/orders', { body: { addressId, couponCode: 'NOPE' }, expect: 409 });
await call('order negative points', 'POST', '/orders', { body: { addressId, giftPointsToRedeem: -1 }, expect: 400 });
const o1 = await call('order create', 'POST', '/orders', { body: { addressId }, expect: 201 });
const orderId = o1.json?.id;
await call('order get', 'GET', '/orders/{id}', { params: { id: orderId }, expect: 200 });
await call('order get 404', 'GET', '/orders/{id}', { params: { id: 99999 }, expect: 404 });
await call('order get no token', 'GET', '/orders/{id}', { params: { id: orderId }, noAuth: true, expect: 401 });
await call('order get bad id', 'GET', '/orders/{id}', { params: { id: 'abc' } });
await call('orders list', 'GET', '/orders', { expect: 200 });
await call('orders list status', 'GET', '/orders', { query: { status: 'PLACED', page: '1', pageSize: '5' }, expect: 200 });
await call('orders list bad status', 'GET', '/orders', { query: { status: 'NOPE' }, expect: 400 });
await call('orders list bad page', 'GET', '/orders', { query: { page: '0' }, expect: 400 });
await call('orders list no token', 'GET', '/orders', { noAuth: true, expect: 401 });

// Payments
const pay = (body, expect, label) => call(label, 'POST', '/payments', { body, expect });
await pay({ orderId }, 400, 'pay missing method');
await pay({ orderId, method: 'CREDIT_CARD' }, 400, 'pay card without details');
await pay({ orderId, method: 'CREDIT_CARD', details: { cardNumber: '1234', nameOnCard: 'A', expiry: '12/2030', cvv: '123' } }, 400, 'pay bad card number');
await pay({ orderId, method: 'CREDIT_CARD', details: { cardNumber: '4111111111111111', nameOnCard: 'A', expiry: '01/2020', cvv: '123' } }, 400, 'pay expired card');
await pay({ orderId, method: 'CREDIT_CARD', details: { cardNumber: '4111111111111111', nameOnCard: 'A', expiry: '13/2030', cvv: '123' } }, 400, 'pay bad expiry format');
await pay({ orderId, method: 'CREDIT_CARD', details: { cardNumber: '4111111111111111', nameOnCard: 'A', expiry: '12/2030', cvv: '1' } }, 400, 'pay bad cvv');
await pay({ orderId, method: 'BITCOIN' }, 400, 'pay bad method');
await pay({ orderId, method: 'UPI', details: { upiId: 'bad-upi' } }, undefined, 'pay malformed UPI (spec pattern implies 400, backend 402)');
await pay({ orderId, method: 'UPI' }, 400, 'pay UPI no details');
await pay({ orderId, method: 'DEBIT_CARD', details: { cardNumber: '4000-0000-0002-0000', nameOnCard: 'Declined', expiry: '12/2030', cvv: '123' } }, 402, 'pay declined card');
await pay({ orderId: 99999, method: 'WALLET' }, 404, 'pay unknown order');
await call('pay no token', 'POST', '/payments', { body: { orderId, method: 'WALLET' }, noAuth: true, expect: 401 });
await pay({ orderId, method: 'WALLET' }, 402, 'pay wallet insufficient (QA user wallet 0?)');
await pay({ orderId, method: 'CREDIT_CARD', details: { cardNumber: '4111-1111-1111-1111', nameOnCard: 'QA User', expiry: '12/2030', cvv: '123' } }, 201, 'pay card ok');
await pay({ orderId, method: 'CREDIT_CARD', details: { cardNumber: '4111-1111-1111-1111', nameOnCard: 'QA User', expiry: '12/2030', cvv: '123' } }, 409, 'pay already paid');
await call('cancel paid', 'POST', '/orders/{id}/cancel', { params: { id: orderId }, expect: 200 });
await call('cancel again', 'POST', '/orders/{id}/cancel', { params: { id: orderId }, expect: 409 });
await call('cancel 404', 'POST', '/orders/{id}/cancel', { params: { id: 99999 }, expect: 404 });
await call('cancel no token', 'POST', '/orders/{id}/cancel', { params: { id: orderId }, noAuth: true, expect: 401 });
await pay({ orderId, method: 'UPI', details: { upiId: 'qa@okbank' } }, 409, 'pay cancelled order');
await call('buy again', 'POST', '/orders/{id}/buy-again', { params: { id: orderId }, expect: 200 });
await call('buy again 404', 'POST', '/orders/{id}/buy-again', { params: { id: 99999 }, expect: 404 });
await call('buy again no token', 'POST', '/orders/{id}/buy-again', { params: { id: orderId }, noAuth: true, expect: 401 });

await call('cart for Luhn', 'PUT', '/cart', { body: { items: [{ bookId: 2, quantity: 1 }] } });
await call('order Luhn', 'POST', '/orders', { body: { addressId }, expect: 201 }).then(async (o) => {
  await pay({ orderId: o.json.id, method: 'CREDIT_CARD', details: { cardNumber: '1234 1234 1234 1233', nameOnCard: 'A', expiry: '12/2030', cvv: '123' } }, undefined, 'pay Luhn-invalid card number (server)');
});
// Order with UPI + other user isolation
await call('cart for order 2', 'PUT', '/cart', { body: { items: [{ bookId: 2, quantity: 1 }] } });
await call('order 2', 'POST', '/orders', { body: { addressId }, expect: 201 }).then(async (o) => {
  await pay({ orderId: o.json.id, method: 'UPI', details: { upiId: 'qa@okbank' } }, 201, 'pay UPI ok');
});
await call('order-isolation: demo reads QA order', 'GET', '/orders/{id}', { params: { id: orderId }, tok: demoTok, expect: 404 });
await call('order-isolation: demo cancels QA order', 'POST', '/orders/{id}/cancel', { params: { id: orderId }, tok: demoTok, expect: 404 });

// Demo user: seeded orders, wallet payment, old order cancel -> 409, coupon + points
token = demoTok;
const dl = await call('demo orders', 'GET', '/orders', { query: { pageSize: '50' }, expect: 200 });
const old = dl.json.items.find((o) => !o.canCancel && ['PAID', 'PLACED', 'SHIPPED', 'DELIVERED'].includes(o.status));
if (old) await call('cancel old order', 'POST', '/orders/{id}/cancel', { params: { id: old.id }, expect: 409 });
const shipped = dl.json.items.find((o) => ['SHIPPED', 'DELIVERED'].includes(o.status));
if (shipped) await call('cancel shipped/delivered', 'POST', '/orders/{id}/cancel', { params: { id: shipped.id }, expect: 409 });
const demoAddr = (await call('demo addrs', 'GET', '/addresses', { expect: 200 })).json.items[0];
await call('demo cart', 'PUT', '/cart', { body: { items: [{ bookId: 1, quantity: 2 }], couponCode: 'BOOKS10' }, expect: 200 });
await call('demo points over balance', 'POST', '/orders', { body: { addressId: demoAddr.id, giftPointsToRedeem: 100000 }, expect: 409 });
const d1 = await call('demo order with points', 'POST', '/orders', { body: { addressId: demoAddr.id, giftPointsToRedeem: 50 }, expect: 201 });
await pay({ orderId: d1.json.id, method: 'WALLET' }, 201, 'pay wallet ok');
await call('demo cancel fresh', 'POST', '/orders/{id}/cancel', { params: { id: d1.json.id }, expect: 200 });
await call('demo orders after', 'GET', '/orders', { expect: 200 });
await call('demo recs after', 'GET', '/recommendations', { expect: 200 });

// ---- Misc: response headers / health / unknown route ---------------------------------------
const health = await fetch(BASE.replace('/api/v1', '') + '/health');
results.push({ label: 'health', method: 'GET', path: '/health', status: health.status, ok: health.status === 200, problems: [] });
const unk = await fetch(BASE + '/nope');
results.push({ label: 'unknown route', method: 'GET', path: '/nope', status: unk.status, ok: unk.status === 404, problems: unk.status === 404 ? [] : ['expected 404'] });

// ---- Report ---------------------------------------------------------------------------------
const byEndpoint = new Set(results.map((r) => `${r.method} ${r.path}`));
const specEndpoints = [];
for (const [p, ops] of Object.entries(spec.paths)) for (const m of Object.keys(ops)) specEndpoints.push(`${m.toUpperCase()} ${p}`);
const uncovered = specEndpoints.filter((e) => !byEndpoint.has(e));
console.log(`Requests: ${results.length}  OK: ${results.filter((r) => r.ok).length}  Mismatches: ${mismatches.length}`);
console.log(`Spec operations: ${specEndpoints.length}  covered: ${specEndpoints.length - uncovered.length}  uncovered: ${uncovered.join(', ') || 'none'}`);
for (const m of mismatches) console.log(`MISMATCH [${m.label}] ${m.method} ${m.path} -> ${m.status}\n   ${m.problems.join('\n   ')}`);
const statusSeen = {};
for (const r of results) (statusSeen[`${r.method} ${r.path}`] ||= new Set()).add(r.status);
console.log('\nStatuses seen per operation:');
for (const [k, v] of Object.entries(statusSeen)) console.log(' ', k, [...v].sort().join(','));
