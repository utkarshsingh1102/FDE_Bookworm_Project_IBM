# Book Worm - QA / Test Report

Date: 2026-12-06. Scope: full end-to-end QA of the real stack (Express + Postgres API, React + Vite frontend in real-API mode, never mock mode).

## 1. Environment

| Item | Value |
|---|---|
| OS / Node | macOS (Darwin 25.6, arm64), Node v25.6.1 |
| API | `npm run dev` (tsx watch) on :4000, `/api/v1` |
| Database | Embedded Postgres 18 via `npm run dev:db` on :5432, reset with `npm run db:setup` before each browser run |
| Frontend | `npm run dev` (Vite 8) on :5173, `VITE_USE_MOCK` unset, API `http://localhost:4000/api/v1` |
| Browser | Playwright 1.65 driving the installed Chrome for Testing 1234 (`CHROMIUM_PATH`), viewports 1440x900 and 390x844 |
| Postgres 16 check | Docker Desktop was started, `postgres:16-alpine` (16.16) container on :5433, API on :4001 against it; container, API and Docker Desktop stopped afterwards |
| Test user | demo@bookworm.test / Password123! (500 points, wallet INR 1000) plus freshly registered users |

State left behind: all servers, the embedded Postgres and Docker Desktop are stopped; `backend/.pgdata` was reset to the seed state (`db:setup`) as the last action before shutdown.

## 2. Summary

| Check | Result | Counts |
|---|---|---|
| Backend `npm ci`, `typecheck`, `build` | PASS | clean |
| Backend `npm test` | PASS | 64/64 (63 originally + 1 regression test added) |
| Frontend `npm ci`, `lint`, `build` | PASS | 0 lint errors, build OK |
| Frontend `npm test` | PASS | 35/35 (33 originally + 2 regression tests added) |
| `redocly lint docs/openapi.yaml` | PASS (valid) | 0 errors, 11 warnings (was 12; all cosmetic: license, example.com server, tag descriptions, 4xx on 3 public GETs) |
| Contract conformance (live API, Postgres 18) | PASS after contract fix | 153 requests, 25/25 operations, 153 OK. First run had 6 mismatches (all spec omissions, see C1) |
| Contract conformance (live API, Postgres 16) | PASS | 153/153 OK, `schema.sql` + `seed.sql` apply cleanly on 16.16 |
| Browser E2E, desktop 1440 | PASS | 60/60 steps |
| Browser E2E, mobile 390 | PASS | 60/60 steps |
| Console / network review | PASS | no unexpected errors; only induced ones (see section 6) |
| Security checks | PASS after fix | 1 defect found and fixed (D1) |
| `npm audit` | Open | backend 1 high, frontend 1 moderate + 1 high (dependencies, not triaged) |

Scripts delivered: `backend/scripts/contract-check.mjs` (`npm run contract`, needs ajv, ajv-formats, yaml added as devDependencies), `frontend/scripts/e2e-real.mjs` (`node scripts/e2e-real.mjs desktop|mobile`). Screenshots: `docs/screenshots/e2e/` (desktop-* and mobile-*, 108 files).

## 3. Journey matrix (FR / NFR)

All "PASS" rows were verified at both 1440 and 390 widths against the real API unless noted.

| Req | Journey | Result | Evidence / notes |
|---|---|---|---|
| FR1 | Guest browse home, product page | PASS | guest home, product page, no login needed |
| FR1 | Protected routes redirect (`/orders`, `/checkout` -> `/login`) | PASS | |
| FR1 | Register new user, auto login; duplicate email message; client validation | PASS | 409 shown as friendly message |
| FR1 | Login failure message ("Incorrect email or password."), client validation, success as demo | PASS | guest cart merged on login |
| FR1 | Logout clears token, protected routes redirect again | PASS | |
| FR2 | Search (match, no results, SQL-injection string) | PASS | |
| FR2 | Filters: language (English/Hindi), format (Hard Cover/eBook), price (200-399, 600+), URL kept in sync | PASS | see D4 (language list hard-coded) |
| FR2 | Sort relevance / price asc / price desc / newest; pagination next/prev | PASS | page 2 differs from page 1 |
| FR3 | Category sidebar (desktop) / drawer (mobile); My Writers list -> brand filter | PASS | |
| FR4 | Product detail: delivery date, related books (20 links incl. home), friendly 404 for unknown id | PASS | mockup extras (reviews, ratings, publisher, sells) are not in the FR list and not built |
| FR5 | Orders history; Buy it again adds items to cart | PASS | |
| FR6 | Recommendations: guest = POPULAR; after ordering `basedOn=ORDER_HISTORY` and the list changes | PASS | home + orders page + cart |
| FR7 | Add to cart (guest and logged-in), quantity +/-, remove, totals recalculated | PASS | |
| FR7 | Coupons: WELCOME100, BOOKS10 (case-insensitive), invalid coupon message, remove coupon | PASS | |
| FR8 | Checkout address: saved address, new address with validation, error clears when field edited | PASS | D3 fixed; no edit/delete (D5, open by design) |
| FR9 | Payment tabs: credit, debit, UPI, wallet | PASS | |
| FR9 | Card validation: empty, bad number, Luhn-invalid, bad CVV, past expiry (client side) | PASS | |
| FR9 | Declined card (4000-0000-0002-0000) -> friendly message, order stays PLACED | PASS | |
| FR9 | UPI malformed rejected client side (no request sent), valid UPI succeeds | PASS | |
| FR9 | Wallet payment, balance debited (1000 -> 705.12) | PASS | |
| FR10 | Gift points: valid redeem (50, 40), over balance (input clamped to max, message shown) | PASS | server also rejects (409) |
| FR11 | Payment processing, order PAID, shipment created, points earned | PASS | |
| FR12 | Confirmation page (order no., amount, payment mask, delivery, points earned) | PASS | matches mockup layout |
| FR13 | Cancel fresh order inside 48h: confirm dialog, wallet 705.12 -> 1000, points 415 -> 453 (redeemed returned, earned reversed) | PASS | |
| FR13 | Seeded older orders (#1-#3, DELIVERED/SHIPPED) show no Cancel button; API returns 409 | PASS | |
| NFR1 | Responsive: no horizontal scroll at 390px on 9 routes | PASS | |
| NFR1 | Dark/light theme toggle, persists across reload, light home and cart captured | PASS | |
| NFR1 | Match to mockups (catalogue image9, product image11, checkout image13, payment image14, confirmation image15) | PASS with notes | at 1440 the catalogue grid is 2 columns where the 1544px mockup shows 3 (D6, cosmetic); cart and checkout are separate screens (decision C below) |
| NFR2 | Loading states (delayed API shows spinner/skeleton), error states (API unreachable: "Cannot reach the server. Please check your connection." + Try again; 500: friendly message), form validation, form labels (login/register 0 unlabelled inputs) | PASS | API outage simulated by aborting requests in the browser (equivalent to connection refused); API process itself was not stopped mid-run |
| NFR2 | Keyboard focus visible (first 6 tab stops on login all have outline) | PASS | only login page tabbed through; not a full audit |
| NFR3 | Password hashed (bcrypt `$2b$10$`), never in any response; JWT expired / wrong secret / `alg:none` / garbage -> 401; SQLi strings in q, category, login, id -> safe (200 / 400); another user's order read/cancel -> 404; XSS name stored as text | PASS | |
| NFR3 | Card number, CVV, cardholder name, expiry never stored or logged: scanned every text/json column of the DB and the server log after a payment; only `**** **** **** 2226` stored | PASS | |
| NFR3 | Valid token for a deleted user | FAIL then fixed | D1 |
| NFR4 | Automated tests present and green (64 backend, 35 frontend) | PASS | |
| NFR5 | Documented commands work as written (`npm ci`, `dev:db`, `db:setup`, `dev`, frontend `dev`) | PASS | frontend README says `npm install`; `ci` also fine |
| Not tested | Real mobile devices / Safari / Firefox (Chromium only); screen-reader pass; automated contrast audit; load/performance; rate limiting (none exists); concurrent checkout of the last stock unit; `docker compose up` itself (only the `postgres:16-alpine` image from the compose file was used directly) | NOT TESTED | |

## 4. Defects

| ID | Severity | Description | Status | Fix location |
|---|---|---|---|---|
| D1 | Medium | A validly signed JWT whose user no longer exists (e.g. browser keeps an old token after `db:setup`) got 401 on `/auth/me` but **500 INTERNAL_ERROR** on `/cart`, `POST /addresses` and other routes (FK violations). The SPA would show errors instead of logging the user out. | Fixed | `backend/src/middleware/auth.ts` (`requireAuth` now checks the user exists, 401 "Account no longer exists"); regression test in `backend/tests/auth.test.ts` |
| D2 | Low | Payment page: after a declined card, the red "Payment declined" banner stayed visible when switching to the Wallet / UPI tab. | Fixed | `frontend/src/components/PaymentPanel.tsx` (new `onMethodChange`), `frontend/src/pages/PaymentPage.tsx`; test in `PaymentPanel.test.tsx` |
| D3 | Low | Checkout new-address form: field errors ("Enter your first name") stayed on screen after the user typed a valid value, until the next submit. | Fixed | `frontend/src/components/AddressForm.tsx` (`clearAddressErrors`), `frontend/src/pages/CheckoutPage.tsx`; test `AddressForm.test.ts` |
| D4 | Low | Language filter options are hard-coded (`English`, `Hindi`) in the frontend. Matches the seed (50 English, 3 Hindi) but a new language in the DB would never appear. | Open (decision needed) | `frontend/src/components/FilterBar.tsx`. Cleanest fix: add `GET /languages` (or return facets) to the API |
| D5 | Low | No PUT/DELETE address endpoints: users cannot edit or remove saved addresses. Not required by FR8 (list, add). | Open (by design, documented limitation) | contract + backend + frontend |
| D6 | Cosmetic | At 1440px the catalogue is two columns; the mockup (1544px) shows three. Confirmation page prints the payment method in lower case (`upi e2***@okbank`). | Open | `Catalogue`/`BookList` grid breakpoints, `ConfirmationPage` |
| D7 | Low | Server accepts Luhn-invalid card numbers (any 16 digits not ending in 0000 succeeds). The SPA enforces Luhn client-side, spec only says "16 digits". It is a simulated gateway, so acceptable. | Open (note) | `backend/src/modules/payment/validators.ts` |
| D8 | Low | `/confirmation/<non-numeric>` calls `GET /orders/NaN` (400) before showing an error. Harmless; error UI is shown. | Open | `ConfirmationPage` |
| D9 | Low | No security headers (helmet), no rate limiting on login/register, `.env.example` JWT secret (`change-me-in-production`) differs from the code default (`dev-only-secret-change-me`); fallback secret is used silently if `JWT_SECRET` is unset. | Open (recommendation) | `backend/src/app.ts`, `config.ts` |
| D10 | Low | React Router v6 "future flag" warnings (2 per navigation) in the browser console. | Open | `frontend/src/main.tsx` (`future` flags) |

## 5. Contract changes (`docs/openapi.yaml`)

Minimal, no behaviour change in the backend:

- C1. Added `'400': ValidationError` to `GET /categories`, `GET /books/{id}`, `GET /recommendations`, `DELETE /cart/items/{bookId}`, `GET /orders/{id}`, `POST /orders/{id}/cancel`, `POST /orders/{id}/buy-again`. The API already returned 400 for non-integer path ids or out-of-range query values. Added a sentence to the conventions.
- C2 (known item a). `UpiDetails.upiId`: removed the `pattern` (it implied a 400) and documented that a malformed id is declined with **402 PAYMENT_DECLINED** (`details.reason = INVALID_UPI_ID`). Conventions text updated. Decision taken: keep backend behaviour (402), as the plan and the original description already said "malformed UPI id" is a decline. The SPA validates the format client-side, so users normally never reach the server with a bad id.

## 6. Known items - decisions

| Item | Outcome |
|---|---|
| (a) UPI malformed 402 vs pattern | Resolved by C2; backend unchanged. |
| (b) No PUT/DELETE address | Left as-is (D5); not required by FR8. |
| (c) Cart -> checkout split vs mockup | The mockup (image13) shows one "Shopping Cart / Checkout" screen with items, address and Grand Total together. The app has a Cart page (items, coupon, recommendations) followed by a Checkout page that matches the mockup layout exactly, plus the extra points block. Judged acceptable (more usable, supports guest carts). Needs user confirmation if strict mockup parity is wanted. |
| (d) Seed `CURRENT_DATE` vs UTC delivery date | `CURRENT_DATE` is used only for `books.published_at` in the seed (affects "newest" order and "New Launches" window by at most a day), `deliveryDate`/`expectedDelivery` are computed in the backend in UTC (`utils/format.ts`). Verified today: UTC date 2026-12-06 and API delivery dates are UTC-based while the local clock is IST (UTC+5:30), no inconsistency visible. Risk is limited to a one-day skew in seed-relative publish dates. No change. |
| (e) Postgres 16 | Verified: `schema.sql` + `seed.sql` apply on 16.16 and the complete contract suite passes (153/153). |
| (f) Language filter hard-coded | D4, open. |

## 7. Observations (no action taken)

- Console/network review over both full runs: only the intended errors appear (401 wrong password, 409 duplicate email / invalid coupon, 404 unknown book, 402 declined card) plus those induced by the API-down and 500 simulations. No uncaught exceptions, no unexpected failed requests, cover images (placehold.co) loaded.
- Navbar shows no balance (points/wallet are visible at checkout and payment only).
- Mockup product page extras (reviews, star rating, "copies sold", publisher) are not implemented and are outside FR1-FR13.
- `npm audit`: backend 1 high; frontend 1 moderate + 1 high. Not triaged; likely dev dependencies.

## 8. Recommendations

1. Decide on D4 (add a languages endpoint) and D5 (address edit/delete) for a post-capstone backlog.
2. Add helmet and a rate limiter on `/auth/*`; make `JWT_SECRET` mandatory outside development.
3. Opt in to the React Router v7 future flags to silence console warnings.
4. Keep `npm run contract` and `scripts/e2e-real.mjs` as the regression pair; run `npm run db:setup` before each.
5. Triage `npm audit` findings.
