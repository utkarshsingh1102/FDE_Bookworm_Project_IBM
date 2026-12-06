// Drives the mock-mode app through the whole journey and saves screenshots.
// Usage: VITE_USE_MOCK=true npm run dev  (other terminal)  then  node scripts/screenshots.mjs
import { chromium } from 'playwright';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:5173';
const OUT = path.resolve(process.argv[2] || '../docs/screenshots');

async function journey(browser, name, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const shot = (n, full = false) => page.screenshot({ path: `${OUT}/${name}-${n}.png`, fullPage: full });
  const settle = () => page.waitForTimeout(700);

  await page.goto(`${BASE}/login`);
  await shot('01-login');
  await page.getByLabel('Email').fill('demo@bookworm.test');
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForSelector('text=Bestsellers this Month');
  await settle();
  await shot('02-catalogue', true);

  await page.goto(`${BASE}/books/9`);
  await page.waitForSelector('text=Related Reads');
  await settle();
  await shot('03-product', true);
  await page.getByRole('button', { name: /Add to Cart/ }).click();
  await page.waitForSelector('[data-testid=cart-badge]');
  await page.goto(`${BASE}/books/3`);
  await page.getByRole('button', { name: /Add to Cart/ }).click();
  await page.waitForSelector('text=Added "');
  await settle();

  await page.goto(`${BASE}/cart`);
  await page.waitForSelector('text=Grand Total');
  await settle();
  await shot('04-cart', true);

  await page.goto(`${BASE}/checkout`);
  await page.waitForSelector('text=Use Saved Address');
  await settle();
  await shot('05-checkout', true);
  await page.getByLabel('Use Saved Address').uncheck();
  await settle();
  await shot('05b-checkout-new-address', true);
  await page.getByLabel('Use Saved Address').check();
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForSelector('text=Complete Payment');
  await settle();
  await shot('06-payment');

  // validation errors, then a declined card, then success
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await shot('06b-payment-validation');
  await page.getByLabel('Card Number').fill('4000000000020000');
  await page.getByLabel('Name on Card').fill('Demo Reader');
  await page.getByLabel('CVV').fill('123');
  await page.getByLabel('Date of Expiry').fill('122030');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForSelector('[data-testid=pay-error]');
  await shot('06c-payment-declined');
  await page.getByLabel('Card Number').fill('4111111111111111');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForSelector('text=is successful');
  await settle();
  await shot('07-confirmation');

  await page.goto(`${BASE}/orders`);
  await page.waitForSelector('text=Order #4');
  await settle();
  await shot('08-orders', true);
  await page.getByRole('button', { name: 'Cancel order' }).first().click();
  await shot('08b-cancel-dialog');
  await page.getByRole('button', { name: 'Yes, cancel order' }).click();
  await page.waitForSelector('text=Cancelled on');
  await settle();
  await shot('08c-orders-cancelled', true);

  await page.goto(`${BASE}/writers`);
  await page.waitForSelector('text=books');
  await shot('09-writers');
  await page.goto(`${BASE}/?category=mystery&sort=price_asc`);
  await page.waitForSelector('text=found');
  await settle();
  await shot('10-filtered', true);

  await page.getByRole('button', { name: /Switch to light theme/ }).click();
  await settle();
  await shot('11-light-filtered', true);
  await page.goto(`${BASE}/cart`);
  await settle();
  await shot('12-light-cart', true);
  await ctx.close();
}

// Set CHROMIUM_PATH if Playwright's own browser download is not installed.
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
await journey(browser, 'desktop', { width: 1544, height: 1045 });
await journey(browser, 'mobile', { width: 390, height: 844 });
await browser.close();
console.log('done');
