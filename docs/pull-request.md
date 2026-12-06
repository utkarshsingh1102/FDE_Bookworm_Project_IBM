# Add Book Worm online bookstore (frontend, API, database, tests)

## Summary
Builds the e-bookstore described in the capstone brief end to end: login, catalogue with category, brand, search and filters, product page with delivery date and related books, basket with coupons, address selection, gift-point redemption, card/debit/UPI/wallet payment, purchase confirmation, order history with "Buy it again", recommendations from order history, and order cancellation within 48 hours.

## What is in this PR
- `db/`: PostgreSQL schema and seed data (53 books, demo user, past orders, coupons)
- `docs/openapi.yaml`: OpenAPI 3.0 contract written first and followed by both sides
- `backend/`: Express + TypeScript API implementing all 25 operations, 64 tests
- `frontend/`: React + Vite + Tailwind app, dark and light themes, responsive, 35 tests
- `docs/`: project plan, SDLC, data model, test report, demo script

## How it was built
Requirements were extracted from the brief into numbered functional and non-functional requirements. A data model and OpenAPI contract were produced first. Backend and frontend were then built in parallel against the contract, followed by a QA pass on the real stack. AI agents did the implementation; the requirements, scope decisions and review came from the author. Edit this paragraph to name the tool you used.

## How to test
```bash
cd backend && npm install && npm run dev:db      # terminal 1
cd backend && npm run dev                        # terminal 2
cd frontend && npm install && npm run dev        # terminal 3, open http://localhost:5173
```
Login `demo@bookworm.test` / `Password123!`. Automated checks: `npm test` in `backend/` and `frontend/`, `npm run contract` in `backend/`.

## Test results (see docs/test-report.md)
- Backend 64/64, frontend 35/35, lint and build clean
- Contract check: 153 requests across 25 operations, all valid (Postgres 18 and 16)
- Browser journey: 60/60 steps at 1440px and 390px against the real API
- QA found and fixed three defects, each with a regression test: stale token returned 500 (now 401); stale payment-declined banner; stale address validation errors

## Known limitations
Simulated payments, no address edit/delete, fixed language list, no rate limiting or security headers, Chromium-only testing. Details and open items are in the test report.

## Screenshots
See `docs/screenshots/` (desktop and mobile) and `docs/screenshots/e2e/`.
