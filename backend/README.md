# Book Worm - Backend API

Node 20+ / Express / TypeScript / `pg` / zod / JWT (bcryptjs). Implements every endpoint in `../docs/openapi.yaml`
(base path `/api/v1`, plus `GET /health`) on port 4000.

## Layout

```
src/
  app.ts, server.ts, config.ts, errors.ts
  db/            pool (NUMERIC -> number, DATE -> string), transactions, schema+seed runner
  middleware/    auth (JWT), validate (zod), error (central {error:{code,message,details?}} handler)
  modules/
    member/      register, login, me
    catalog/     categories, brands, books, home, recommendations
    store/       cart (+ coupons, pricing), addresses, gift points
    order/       checkout, history, cancel, buy-again
    payment/     simulated gateway, payment methods
    shipping/    shipment creation / cancellation
scripts/         db-setup.ts (apply schema + seed), dev-db.ts (embedded Postgres)
tests/           Vitest + supertest against a real Postgres
```

Each module has `routes.ts` (HTTP), `service.ts` (business logic + SQL) and `validators.ts` (zod).

## Setup

```bash
cd backend
npm install
```

### Database (pick one)

DATABASE_URL drives everything (default `postgres://postgres:postgres@localhost:5432/bookworm`, see `.env.example`).

**A. Embedded PostgreSQL (no Docker, no system Postgres).** Real Postgres binaries via the `embedded-postgres` package.
Data lives in `backend/.pgdata` (gitignored). The first run creates the `bookworm` database and applies
`db/schema.sql` + `db/seed.sql` automatically. Keep it running in its own terminal:

```bash
npm run dev:db
```

**B. Docker.**

```bash
docker compose up -d db      # from the repo root (docker-compose.yml)
cd backend && npm run db:setup
```

`npm run db:setup` applies `db/schema.sql` then `db/seed.sql` to `DATABASE_URL` (it is idempotent and also resets the
demo data to its original state at any time).

### Run the API

```bash
npm run dev          # tsx watch, http://localhost:4000
# or
npm run build && npm start
```

Demo login: `demo@bookworm.test` / `Password123!` (500 gift points, wallet INR 1000).

CORS allows `http://localhost:5173` (override with `CORS_ORIGIN`, comma separated).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | API with auto-reload |
| `npm run dev:db` | embedded PostgreSQL on port 5432 |
| `npm run db:setup` | apply `db/schema.sql` + `db/seed.sql` |
| `npm run build` / `npm start` | compile to `dist/` and run |
| `npm test` | Vitest + supertest (starts its own throw-away Postgres on a random port; no setup needed) |
| `npm run typecheck` | `tsc --noEmit` |

## Tests

```bash
npm test
```

`tests/globalSetup.ts` boots an embedded Postgres on a random free port in a temp directory, applies the schema and seed,
and exports `DATABASE_URL` to the workers; it is removed afterwards. Test files reset the seed data in `beforeAll` and run
sequentially. Nothing else needs to be running.

## Behaviour notes

- Money is returned as JSON numbers (INR, 2 decimals); ids are integers; timestamps are ISO-8601 UTC (`...Z`); `deliveryDate` and
  `expectedDelivery` are `YYYY-MM-DD` (UTC).
- Pricing: tax 12% of subtotal; delivery free at subtotal >= 299 else 40; `total = subtotal + tax + delivery - coupon - giftPoints`.
- Checkout (`POST /orders`) is one transaction: locks books, validates stock, coupon and points, creates the order and items,
  decrements stock, deducts points, empties the cart. Payment (`POST /payments`) moves PLACED to PAID, creates the shipment,
  credits points earned (1 per INR 100 paid) and debits the wallet for wallet payments.
- Declines (card ending `0000`, malformed UPI id, insufficient wallet) return 402 `PAYMENT_DECLINED` with
  `details.reason`, store a `FAILED` payment row and leave the order `PLACED`.
- Only a masked reference is stored (`**** **** **** 1111`, `de***@okbank`, `WALLET`). Card numbers and CVV are never persisted or logged.
- Cancel (PLACED/PAID, within 48h of `placedAt`) restores stock and redeemed points, refunds a successful payment to the wallet
  and reverses the points that payment earned.
- Request logging prints method, path and status only (no bodies, no query strings).
