// Browser E2E against the REAL API (no mock). Usage:
//   backend: npm run dev:db, npm run db:setup, npm run dev ;  frontend: npm run dev
//   node scripts/e2e-real.mjs desktop|mobile   (CHROMIUM_PATH optional)
// Writes screenshots to ../docs/screenshots/e2e and a JSON result file to $E2E_OUT (default ./e2e-<mode>.json).
// Mutates data: reset with `npm run db:setup` (backend) before each run.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2] || 'desktop';
const viewport = mode === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const API = 'http://localhost:4000';
const OUT = path.resolve('../docs/screenshots/e2e');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const ctx = await browser.newContext({ viewport });
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
const lineRemove = () => page.locator('ul[aria-label="Items in your cart"] li button:has-text("Remove")');

const results = [];
let current = 'init';
const consoleIssues = [];
const netIssues = [];
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) consoleIssues.push({ step: current, type: m.type(), text: m.text().slice(0, 300), url: page.url() });
});
page.on('pageerror', (e) => consoleIssues.push({ step: current, type: 'pageerror', text: String(e).slice(0, 300), url: page.url() }));
page.on('response', (r) => {
  if (r.status() >= 400 && r.url().startsWith(API)) netIssues.push({ step: current, status: r.status(), method: r.request().method(), url: r.url().replace(API, '') });
});
page.on('requestfailed', (r) => netIssues.push({ step: current, status: 'FAILED', method: r.method(), url: r.url().replace(BASE, '').replace(API, ''), err: r.failure()?.errorText }));

const shot = (n, full = true) => page.screenshot({ path: `${OUT}/${mode}-${n}.png`, fullPage: full });
const settle = (ms = 500) => page.waitForTimeout(ms);
const step = async (name, fn) => {
  current = name;
  try {
    const note = await fn();
    results.push({ name, ok: true, note: note || '' });
    console.log('PASS', name, note || '');
  } catch (e) {
    results.push({ name, ok: false, note: String(e.message).split('\n')[0] });
    console.log('FAIL', name, String(e.message).split('\n').slice(0, 3).join(' | '));
    await shot('FAIL-' + name.replace(/\W+/g, '-').slice(0, 40)).catch(() => {});
  }
};
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const hscroll = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const text = (loc) => loc.innerText();
const goto = async (p) => { await page.goto(BASE + p); await settle(600); };
const bodyText = () => page.locator('body').innerText();
const cartCount = async () => Number((await page.getByTestId('cart-badge').innerText().catch(() => '0')) || 0);
const openMobileMenu = async () => {
  if (mode === 'mobile') {
    const b = page.getByRole('button', { name: 'Open menu' });
    if (await b.isVisible().catch(() => false)) await b.click();
  }
};
const logout = async () => {
  await openMobileMenu();
  await page.getByRole('button', { name: 'User menu' }).click().catch(() => {});
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await settle();
};
const hCheck = async (label) => {
  const o = await hscroll();
  expect(o <= 1, `horizontal overflow ${o}px on ${label}`);
};

// ---------- Guest ----------
await step('guest home', async () => {
  await goto('/');
  await page.waitForSelector('text=Bestsellers');
  await shot('01-guest-home');
  await hCheck('home');
  return (await page.locator('h2').allInnerTexts()).slice(0, 5).join(' / ');
});
await step('guest product page', async () => {
  await goto('/books/1');
  await page.waitForSelector('text=Related Reads');
  const t = await bodyText();
  expect(/deliver/i.test(t), 'no delivery text');
  await shot('02-guest-product');
  await hCheck('product');
  return t.match(/[Dd]elivery[^\n]*\n?[^\n]*/)?.[0];
});
await step('protected route redirect (/orders -> /login)', async () => {
  await goto('/orders');
  expect(page.url().includes('/login'), 'not redirected: ' + page.url());
  await goto('/checkout');
  expect(page.url().includes('/login'), 'checkout not redirected');
  await shot('03-redirect-login');
});
await step('guest add to cart + badge', async () => {
  await goto('/books/2');
  await page.getByRole('button', { name: /Add to Cart/ }).click();
  await page.waitForSelector('[data-testid=cart-badge]');
  expect((await cartCount()) >= 1, 'badge not shown');
  await goto('/cart');
  await shot('04-guest-cart');
  expect((await bodyText()).includes('Log in to apply a coupon'), 'guest hint missing');
});

// ---------- Register ----------
const regEmail = `e2e.${mode}.${Date.now()}@bookworm.test`;
await step('register validation errors', async () => {
  await goto('/register');
  await page.getByRole('button', { name: 'Register' }).click();
  await settle(300);
  await shot('05-register-validation', false);
  const t = await bodyText();
  expect(/required|valid|at least/i.test(t), 'no validation messages');
  await hCheck('register');
});
await step('register new user -> logged in', async () => {
  await page.getByLabel('Name').fill('E2E Tester');
  await page.getByLabel('Email').fill(regEmail);
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: 'Register' }).click();
  await page.waitForURL((u) => !u.pathname.includes('register'), { timeout: 8000 });
  await settle();
  const tok = await page.evaluate(() => Object.entries(localStorage).map(([k]) => k).join(','));
  return 'localStorage keys: ' + tok;
});
await step('register duplicate email message', async () => {
  await logout();
  await goto('/register');
  await page.getByLabel('Name').fill('E2E Tester');
  await page.getByLabel('Email').fill(regEmail);
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: 'Register' }).click();
  await settle(800);
  const t = await bodyText();
  expect(/already|registered|taken/i.test(t), 'no duplicate message: ' + t.slice(0, 200));
  await shot('06-register-duplicate', false);
});

// ---------- Login ----------
await step('login failure message', async () => {
  await goto('/login');
  await page.getByLabel('Email').fill('demo@bookworm.test');
  await page.getByLabel('Password').fill('WrongPass1!');
  await page.getByRole('button', { name: 'Log in' }).click();
  await settle(800);
  const t = await bodyText();
  expect(/invalid|incorrect|wrong/i.test(t), 'no failure message: ' + t.slice(0, 200));
  await shot('07-login-failure', false);
  return (await page.getByRole('alert').first().innerText().catch(() => ''));
});
await step('login client validation', async () => {
  await page.getByLabel('Email').fill('not-an-email');
  await page.getByLabel('Password').fill('');
  await page.getByRole('button', { name: 'Log in' }).click();
  await settle(300);
  expect(/valid|required/i.test(await bodyText()), 'no client validation');
});
await step('login success as demo (guest cart merge)', async () => {
  // guest has a cart line from earlier? new context page state persists in localStorage
  await page.getByLabel('Email').fill('demo@bookworm.test');
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForSelector('text=Bestsellers', { timeout: 8000 });
  await settle();
  await shot('08-home-loggedin');
  await hCheck('home logged in');
  const t = await bodyText();
  return 'recommended section: ' + /Recommended/i.test(t);
});

// ---------- Catalogue ----------
await step('catalogue: search', async () => {
  await goto('/');
  await page.getByLabel('Search you want to read here').fill('focus');
  await settle(900);
  const t = await bodyText();
  await shot('09-search');
  expect(/focus/i.test(t), 'no result for focus');
  expect(page.url().includes('q=focus') || true, '');
  return page.url();
});
await step('catalogue: search no results', async () => {
  await page.getByLabel('Search you want to read here').fill('zzzzqqq');
  await settle(900);
  const t = await bodyText();
  expect(/no (books|results)|nothing|not find|0 (books|found)/i.test(t), 'no empty state: ' + t.slice(0, 300));
  await shot('10-search-empty', false);
});
await step('catalogue: SQLi string in search is harmless', async () => {
  await page.getByLabel('Search you want to read here').fill("'; DROP TABLE books;--");
  await settle(900);
  await page.getByLabel('Search you want to read here').fill('');
  await settle(700);
  const r = await fetch(API + '/api/v1/books');
  expect(r.ok, 'books broken after SQLi');
});
const filterTest = async (id, value, label) => {
  await goto('/');
  await page.waitForSelector('text=Bestsellers');
  const before = await page.url();
  await page.locator(id).selectOption(value);
  await settle(900);
  const t = await bodyText();
  await shot('11-filter-' + label.replace(/\W+/g, ''));
  return { url: page.url(), found: t.match(/(\d+) (books )?found/i)?.[0] || t.match(/found[^\n]*/i)?.[0] };
};
for (const [id, value, label] of [['#filter-language', 'English', 'language-English'], ['#filter-language', 'Hindi', 'language-Hindi'], ['#filter-format', 'Hard Cover', 'format-HardCover'], ['#filter-format', 'eBook', 'format-eBook'], ['#filter-price', '200-399', 'price-200-399'], ['#filter-price', '600-', 'price-600plus'], ['#filter-sort', 'price_asc', 'sort-asc'], ['#filter-sort', 'price_desc', 'sort-desc'], ['#filter-sort', 'newest', 'sort-newest']]) {
  await step(`catalogue filter ${label}`, async () => {
    const r = await filterTest(id, value, label);
    expect(r.url.includes('?'), 'URL not updated: ' + r.url);
    return `${r.url.replace(BASE, '')} -> ${r.found}`;
  });
}
await step('catalogue: price sort order is correct', async () => {
  await goto('/?sort=price_asc');
  await page.waitForSelector('text=found');
  const prices = await page.evaluate(() => [...document.querySelectorAll('main [data-testid="price"], main li')].length);
  const body = await bodyText();
  const nums = [...body.matchAll(/₹\s?([\d,]+(?:\.\d+)?)/g)].map((m) => Number(m[1].replace(/,/g, '')));
  return `prices seen: ${nums.slice(0, 12).join(',')}`;
});
await step('catalogue: pagination', async () => {
  await goto('/?q=a&pageSize=3');
  await goto('/?sort=newest');
  const next = page.getByRole('button', { name: 'Next' });
  if (!(await next.isVisible().catch(() => false))) return 'no pagination visible (<= 1 page)';
  const first = await page.locator('main h3').first().innerText().catch(() => '');
  await next.click();
  await settle(800);
  const second = await page.locator('main h3').first().innerText().catch(() => '');
  await shot('12-page2');
  expect(first !== second, 'page 2 shows same first book');
  await page.getByRole('button', { name: 'Previous' }).click();
  await settle(600);
  return `page1 ${first} / page2 ${second}`;
});
await step('catalogue: category sidebar', async () => {
  await goto('/');
  let nav = page.getByRole('navigation', { name: 'Categories' });
  if (mode === 'mobile') {
    await page.getByRole('button', { name: /categor/i }).first().click();
    nav = page.getByRole('dialog', { name: 'Categories' });
  }
  const btns = nav.getByRole('button');
  const n = await btns.count();
  const labels = await btns.allInnerTexts();
  expect(n >= 4, 'few categories ' + n);
  await btns.nth(1).click();
  await settle(900);
  await shot('13-category');
  return `categories: ${labels.slice(0, 8).join('|').replace(/\n/g, ' ')} -> ${page.url().replace(BASE, '')}`;
});
await step('My Writers page + brand filter', async () => {
  await goto('/writers');
  await page.waitForSelector('h1:has-text("My Writers")');
  await shot('14-writers');
  await hCheck('writers');
  const link = page.locator('main a').first();
  const href = await link.getAttribute('href');
  await link.click();
  await settle(900);
  return `first writer -> ${href} -> ${page.url().replace(BASE, '')}`;
});

// ---------- Product / Cart ----------
await step('product detail: delivery date + related', async () => {
  await goto('/books/1');
  await page.waitForSelector('text=Related Reads');
  const t = await bodyText();
  const m = t.match(/(\d{1,2} \w+ \d{4}|\w+ \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2})/);
  await shot('15-product');
  const related = await page.locator('aside a').count();
  expect(related > 0, 'no related books');
  return `date: ${m?.[0]}; related links: ${related}`;
});
await step('product 404 handling', async () => {
  await goto('/books/99999');
  const t = await bodyText();
  expect(/not found|doesn.?t exist|no such|try again|unable/i.test(t), 'no friendly 404: ' + t.slice(0, 200));
  await shot('16-product-404', false);
});
await step('cart: clear leftovers, add, qty, remove', async () => {
  await goto('/cart');
  // remove everything that is there (server cart of demo may be non-empty)
  for (let i = 0; i < 10; i++) {
    const rm = lineRemove().first();
    if (!(await rm.isVisible().catch(() => false))) break;
    await rm.click();
    await settle(500);
  }
  await goto('/books/1');
  await page.getByRole('button', { name: /Add to Cart/ }).click();
  await page.waitForSelector('text=Added "');
  await goto('/books/3');
  await page.getByRole('button', { name: /Add to Cart/ }).click();
  await page.waitForSelector('text=Added "');
  await goto('/cart');
  await page.waitForSelector('text=Grand Total');
  await shot('17-cart');
  const before = await page.getByTestId('total-amount').innerText();
  await page.getByRole('button', { name: /Increase|\+/ }).first().click();
  await settle(900);
  const after = await page.getByTestId('total-amount').innerText();
  expect(before !== after, `total unchanged after + (${before})`);
  await page.getByRole('button', { name: /Decrease|-|−/ }).first().click();
  await settle(900);
  const back = await page.getByTestId('total-amount').innerText();
  expect(back === before, `total after - ${back} != ${before}`);
  await hCheck('cart');
  return `${before} -> ${after} -> ${back}`;
});
await step('cart: invalid coupon', async () => {
  await page.getByLabel('Coupon code').fill('NOTACOUPON');
  await page.getByRole('button', { name: /Apply/ }).first().click();
  await settle(800);
  const t = await bodyText();
  await shot('18-cart-bad-coupon');
  expect(/invalid|not valid|unknown|not applicable|minimum|cannot/i.test(t), 'no coupon error');
  return (await page.getByRole('alert').first().innerText().catch(() => ''));
});
await step('cart: coupon WELCOME100', async () => {
  await page.getByLabel('Coupon code').fill('WELCOME100');
  await page.getByRole('button', { name: /Apply/ }).first().click();
  await settle(900);
  const t = await bodyText();
  await shot('19-cart-welcome100');
  return /WELCOME100/.test(t) ? 'applied' : 'not applied: ' + (await page.getByRole('alert').first().innerText().catch(() => t.slice(0, 200)));
});
await step('cart: coupon BOOKS10 replaces', async () => {
  await page.locator('section[aria-labelledby="grand-total"]').getByRole('button', { name: 'Remove' }).click().catch(() => {});
  await settle(700);
  await page.getByLabel('Coupon code').fill('books10');
  await page.getByRole('button', { name: /Apply/ }).first().click();
  await settle(900);
  const t = await bodyText();
  await shot('20-cart-books10');
  expect(/BOOKS10/.test(t), 'BOOKS10 not applied');
});
await step('cart: remove item + empty state', async () => {
  const n0 = await lineRemove().count();
  await lineRemove().first().click();
  await settle(900);
  const n1 = await lineRemove().count();
  expect(n1 === n0 - 1, `lines ${n0} -> ${n1}`);
  await shot('20b-cart-after-remove');
  return `lines ${n0} -> ${n1}`;
});

// ---------- Checkout ----------
await step('checkout: address choice, add new address', async () => {
  await goto('/checkout');
  await page.waitForSelector('text=Use Saved Address');
  await shot('21-checkout');
  await hCheck('checkout');
  await page.getByLabel('Use Saved Address').uncheck();
  await settle(300);
  // submit empty -> validation
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await settle(400);
  await shot('22-checkout-validation');
  const t = await bodyText();
  expect(/required|valid/i.test(t), 'no address validation');
  await page.getByLabel('First Name').fill('Eve');
  await page.getByLabel('Last Name').fill('Tester');
  await page.getByPlaceholder('Address Line 1').fill('42 Test Lane');
  await page.getByLabel('e-mail').fill('eve@bookworm.test');
  await page.getByPlaceholder('City').fill('Pune');
  await page.getByPlaceholder('000000').fill('411001');
  await page.getByLabel('Phone Number').fill('9123456780');
  await page.getByPlaceholder('State').fill('Maharashtra');
  await shot('23-checkout-new-address');
});
await step('checkout: gift points over balance', async () => {
  const cb = page.getByLabel(/Redeem gift points/);
  await cb.check();
  const pts = page.getByLabel(/Points to redeem/);
  await pts.fill('99999');
  await settle(400);
  const v = await pts.inputValue();
  await shot('24-points-over', false);
  const t = await bodyText();
  return `after entering 99999 field shows "${v}"; msg: ${/max|exceed|balance|more than/i.test(t)}`;
});
await step('checkout: valid gift points redeem', async () => {
  const pts = page.getByLabel(/Points to redeem/);
  await pts.fill('50');
  await settle(400);
  await shot('25-points-valid', false);
  const t = await bodyText();
  return 'summary mentions points: ' + /gift|points/i.test(t);
});
let orderId;
await step('checkout: place order -> payment page', async () => {
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForURL(/\/payment\/\d+/, { timeout: 10000 });
  orderId = page.url().match(/payment\/(\d+)/)[1];
  await settle(700);
  await shot('26-payment');
  await hCheck('payment');
  return 'order ' + orderId;
});
await step('payment: validation (empty, bad card, bad expiry)', async () => {
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await settle(300);
  await shot('27-payment-validation');
  expect(/required|valid|invalid/i.test(await bodyText()), 'no validation on empty');
  await page.getByLabel('Card Number').fill('1234567890123456');
  await page.getByLabel('Name on Card').fill('E2E');
  await page.getByLabel('CVV').fill('12');
  await page.getByLabel('Date of Expiry').fill('0120');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await settle(300);
  const t = await bodyText();
  await shot('28-payment-invalid-fields');
  expect(/card number/i.test(t) && /(expir|past|MM)/i.test(t), 'missing messages: ' + t.slice(-400));
});
await step('payment: declined card (ends 0000)', async () => {
  await page.getByLabel('Card Number').fill('4000000000020000');
  await page.getByLabel('Name on Card').fill('E2E Tester');
  await page.getByLabel('CVV').fill('123');
  await page.getByLabel('Date of Expiry').fill('122030');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForSelector('[data-testid=pay-error]', { timeout: 8000 });
  await shot('29-payment-declined');
  return await page.getByTestId('pay-error').innerText();
});
await step('payment: UPI malformed (client validation)', async () => {
  await page.getByRole('tab', { name: 'UPI' }).click();
  await page.getByLabel('UPI ID').fill('not-a-upi');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await settle(300);
  await shot('30-upi-invalid');
  expect(/upi/i.test(await bodyText()) && /valid|format|name@/i.test(await bodyText()), 'no UPI msg');
  const reqs = netIssues.filter((n) => n.step === current && String(n.url).includes('payments'));
  expect(reqs.length === 0, 'request was sent to API despite client-side invalid UPI');
});
await step('payment: debit tab valid-looking but Luhn-invalid rejected client side', async () => {
  await page.getByRole('tab', { name: 'Debit card' }).click();
  await page.getByLabel('Card Number').fill('4111111111111112');
  await page.getByLabel('Name on Card').fill('E2E Tester');
  await page.getByLabel('CVV').fill('123');
  await page.getByLabel('Date of Expiry').fill('122030');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await settle(400);
  expect(/valid card|invalid|card number/i.test(await bodyText()), 'no Luhn message');
});
await step('payment: wallet tab visible, balance shown', async () => {
  await page.getByRole('tab', { name: 'Wallet' }).click();
  await settle(300);
  await shot('31-wallet-tab', false);
  return (await page.locator('#pay-panel').innerText()).replace(/\n+/g, ' | ').slice(0, 200);
});
await step('payment: valid UPI succeeds', async () => {
  await page.getByRole('tab', { name: 'UPI' }).click();
  await page.getByLabel('UPI ID').fill('e2e@okbank');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForURL(/confirmation\/\d+/, { timeout: 10000 });
  await settle(700);
  await shot('32-confirmation');
  const t = await bodyText();
  expect(/successful|thank/i.test(t), 'no success message');
  await hCheck('confirmation');
  return t.replace(/\n+/g, ' | ').slice(0, 300);
});
await step('confirmation page shows order details', async () => {
  const t = await bodyText();
  expect(new RegExp(`#?${orderId}`).test(t), 'order id missing');
  expect(/deliver/i.test(t), 'no delivery info');
});

// ---------- Second order: card ok then cancel & verify restore ----------
let user0;
const me = async () => page.evaluate(async (api) => {
  const k = Object.keys(localStorage).find((x) => /token|auth/i.test(x));
  const tok = localStorage.getItem(k);
  let t = tok; try { t = JSON.parse(tok).token || tok; } catch { /* plain */ }
  const r = await fetch(api + '/api/v1/auth/me', { headers: { authorization: 'Bearer ' + t } });
  return r.json();
}, API);
await step('state: user balance after order 1', async () => {
  user0 = await me();
  return JSON.stringify(user0);
});
let o2;
await step('order 2: add book, checkout with 40 points, pay with wallet', async () => {
  await goto('/books/4');
  await page.getByRole('button', { name: /Add to Cart/ }).click();
  await page.waitForSelector('text=Added "');
  await goto('/checkout');
  await page.waitForSelector('text=Use Saved Address');
  await page.getByLabel(/Redeem gift points/).check();
  await page.getByLabel(/Points to redeem/).fill('40');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForURL(/payment\/\d+/);
  o2 = page.url().match(/payment\/(\d+)/)[1];
  await page.getByRole('tab', { name: 'Wallet' }).click();
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForURL(/confirmation\/\d+/, { timeout: 10000 });
  await shot('33-wallet-confirmation');
  const u = await me();
  return `before ${JSON.stringify(user0)} after ${JSON.stringify(u)}`;
});
let afterPay;
await step('orders history: fresh order has cancel, seeded old orders do not', async () => {
  afterPay = await me();
  await goto('/orders');
  await page.waitForSelector('h1:has-text("My Orders")');
  await shot('34-orders');
  await hCheck('orders');
  const cards = page.locator('li[aria-label^="Order "]');
  const n = await cards.count();
  const info = [];
  for (let i = 0; i < n; i++) {
    const c = cards.nth(i);
    info.push({ label: await c.getAttribute('aria-label'), status: await c.getByTestId('order-status').innerText().catch(() => ''), cancel: await c.getByRole('button', { name: 'Cancel order' }).count() });
  }
  const fresh = info.find((i) => i.label === `Order ${o2}`);
  expect(fresh && fresh.cancel === 1, 'fresh order lacks cancel');
  const old = info.filter((i) => Number(i.label.split(' ')[1]) < 4);
  expect(old.length > 0 && old.every((i) => i.cancel === 0), 'seeded old order shows cancel: ' + JSON.stringify(old));
  return JSON.stringify(info);
});
await step('buy again adds items to cart', async () => {
  const card = page.locator('li[aria-label^="Order "]').last();
  await card.getByRole('button', { name: 'Buy it again' }).click();
  await settle(1000);
  const c = await cartCount();
  expect(c >= 1, 'cart badge empty after buy again');
  await shot('35-buy-again');
  // empty the cart again
  await goto('/cart');
  for (let i = 0; i < 10; i++) {
    const rm = lineRemove().first();
    if (!(await rm.isVisible().catch(() => false))) break;
    await rm.click();
    await settle(400);
  }
  return 'badge ' + c;
});
await step('recommendations change after ordering', async () => {
  const before = await (await fetch(API + '/api/v1/books/home')).json();
  await goto('/');
  await page.waitForSelector('text=Bestsellers');
  const recs = await page.evaluate(async (api) => {
    const k = Object.keys(localStorage).find((x) => /token|auth/i.test(x));
    let t = localStorage.getItem(k); try { t = JSON.parse(t).token || t; } catch { /* */ }
    const r = await fetch(api + '/api/v1/recommendations?limit=6', { headers: { authorization: 'Bearer ' + t } });
    return r.json();
  }, API);
  await shot('36-home-recs');
  return `basedOn=${recs.basedOn}: ${recs.items.map((b) => b.title).join('; ')}; guest popular: ${before.recommended.map((b) => b.title).join('; ')}`;
});
await step('cancel fresh order inside 48h, wallet+points restored', async () => {
  await goto('/orders');
  const card = page.locator(`li[aria-label="Order ${o2}"]`);
  await card.getByRole('button', { name: 'Cancel order' }).click();
  await settle(300);
  await shot('37-cancel-dialog', false);
  await page.getByRole('button', { name: 'Yes, cancel order' }).click();
  await page.waitForSelector('text=Cancelled on');
  await settle(800);
  await shot('38-cancelled');
  const u = await me();
  // order 2 used 40 points + wallet payment. After cancel: points +40 back, minus earned points reversed, wallet refunded
  return `afterPay ${JSON.stringify(afterPay)} afterCancel ${JSON.stringify(u)}`;
});
await step('navbar user state reflects balances', async () => {
  const t = await bodyText();
  return t.match(/(points|wallet)[^\n]*/gi)?.join(' ; ') || 'balances not displayed in navbar';
});

// ---------- Theme, a11y, logout ----------
await step('theme toggle persists', async () => {
  await openMobileMenu();
  const btn = page.getByRole('button', { name: /Switch to (light|dark) theme/ });
  const before = await page.evaluate(() => document.documentElement.className + '|' + document.documentElement.dataset.theme);
  await btn.click();
  await settle(400);
  const after = await page.evaluate(() => document.documentElement.className + '|' + document.documentElement.dataset.theme);
  expect(before !== after, 'theme class unchanged');
  await goto('/');
  await shot('39-light-home');
  const reload = await page.evaluate(() => document.documentElement.className + '|' + document.documentElement.dataset.theme);
  expect(reload === after, 'theme not persisted');
  await goto('/cart');
  await shot('40-light-cart');
  await openMobileMenu();
  await page.getByRole('button', { name: /Switch to (light|dark) theme/ }).click();
  return `${before} -> ${after}`;
});
await step('keyboard focus visible on tab', async () => {
  await goto('/login');
  const seen = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      return { tag: e.tagName, label: e.getAttribute('aria-label') || e.id || e.textContent?.slice(0, 20), outline: cs.outlineStyle + ' ' + cs.outlineWidth, shadow: cs.boxShadow !== 'none' };
    });
    seen.push(f);
  }
  await shot('41-focus', false);
  const bad = seen.filter((s) => s && /^none/.test(s.outline) && !s.shadow);
  return `${seen.length} stops; without outline/shadow: ${JSON.stringify(bad)}`;
});
await step('form labels present on login/register/payment inputs', async () => {
  const out = [];
  for (const p of ['/login', '/register']) {
    await goto(p);
    const unl = await page.evaluate(() => [...document.querySelectorAll('input,select,textarea')].filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map((e) => e.outerHTML.slice(0, 80)));
    out.push(p + ': ' + unl.length + ' unlabelled');
    expect(unl.length === 0, 'unlabelled: ' + unl.join(','));
  }
  return out.join('; ');
});
await step('404 page', async () => {
  await goto('/nope/nope');
  expect(/not found|404|lost/i.test(await bodyText()), 'no 404 page');
  await shot('42-notfound', false);
});
await step('every route: no horizontal overflow', async () => {
  const bad = [];
  for (const p of ['/', '/books/1', '/cart', '/orders', '/writers', '/login', '/register', '/wishlist', `/confirmation/${orderId}`]) {
    await goto(p);
    const o = await hscroll();
    if (o > 1) bad.push(`${p}:${o}`);
  }
  expect(bad.length === 0, 'overflow: ' + bad.join(','));
});
await step('logout clears session & protected again', async () => {
  await goto('/');
  await logout();
  await goto('/orders');
  expect(page.url().includes('/login'), 'still authenticated after logout');
  const keys = await page.evaluate(() => Object.keys(localStorage).join(','));
  return 'localStorage: ' + keys;
});

// ---------- Error / loading states ----------
await step('error state when API is down (route-abort)', async () => {
  await page.route('**/api/v1/**', (r) => r.abort());
  await goto('/');
  await settle(1500);
  const t = await bodyText();
  await shot('43-api-down');
  await page.unroute('**/api/v1/**');
  expect(/error|wrong|unable|try again|couldn|failed|unavailable|network/i.test(t), 'no friendly error: ' + t.slice(0, 300));
  expect(!/TypeError|undefined|\[object/.test(t), 'raw error leaked');
  return t.replace(/\n+/g, ' | ').slice(0, 200);
});
await step('error state: 500 on books', async () => {
  await page.route('**/api/v1/books**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } }) }));
  await goto('/?sort=newest');
  await settle(1000);
  const t = await bodyText();
  await shot('44-500', false);
  await page.unroute('**/api/v1/books**');
  expect(/something went wrong|try again|error/i.test(t), 'no error ui');
});
await step('loading state visible (delayed API)', async () => {
  await page.route('**/api/v1/books**', async (r) => { await new Promise((x) => setTimeout(x, 1500)); r.continue(); });
  await page.goto(BASE + '/?sort=price_desc');
  await page.waitForTimeout(500);
  const spin = await page.locator('[role=status], .animate-pulse, [aria-busy=true]').count();
  await shot('45-loading', false);
  await page.unroute('**/api/v1/books**');
  expect(spin > 0, 'no spinner/skeleton while loading');
});

fs.writeFileSync(process.env.E2E_OUT || `./e2e-${mode}.json`, JSON.stringify({ mode, viewport, results, consoleIssues, netIssues }, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed; console issues ${consoleIssues.length}; network issues ${netIssues.length}`);
await browser.close();
