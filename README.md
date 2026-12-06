# Book Worm - Online Bookstore

A full-stack online bookstore: browse and search books, add to a basket, pick a delivery address, pay (credit card, debit card, UPI, wallet, gift points) and get an order confirmation. Orders can be cancelled within 48 hours, and order history drives "Buy it again" and recommendations.

| Layer | Tech |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, React Router (dark and light themes, responsive) |
| Backend | Node, Express, TypeScript, pg, zod, JWT, bcrypt |
| Database | PostgreSQL |
| API contract | OpenAPI 3.0 (`docs/openapi.yaml`) |
| Tests | Vitest, supertest, React Testing Library, Playwright |

## Run locally

Needs Node 20+. No Postgres install is required: the dev database is an embedded Postgres. Use three terminals.

```bash
# one-time
cd backend && npm install
cd ../frontend && npm install
```

```bash
# terminal 1 - database on :5432 (creates and seeds "bookworm" on first run)
cd backend && npm run dev:db

# terminal 2 - API on http://localhost:4000/api/v1
cd backend && npm run dev

# terminal 3 - web app on http://localhost:5173
cd frontend && npm run dev
```

Start the database first; the API exits if it cannot reach it.

Demo login: `demo@bookworm.test` / `Password123!`

Useful extras:
- Reset demo data: `cd backend && npm run db:setup`
- Docker Postgres instead: `docker compose up -d db`, then `cd backend && npm run db:setup`
- Frontend without a backend: `cd frontend && npm run dev:mock`
- Configuration: `backend/.env.example` (set `JWT_SECRET` outside development)

Try: coupons `WELCOME100` and `BOOKS10`; card `4000-0000-0002-0000` is declined by the simulated gateway. Seeded orders are too old to cancel, so place a new order to try cancellation.

## Tests

```bash
cd backend && npm test              # API tests against a throw-away Postgres
cd backend && npm run contract      # every OpenAPI operation vs the live API (start DB + API first)
cd frontend && npm test && npm run lint && npm run build
cd frontend && node scripts/e2e-real.mjs desktop   # browser journey (needs the full stack running)
```

Latest results are in [docs/test-report.md](docs/test-report.md).

## Repository layout

```
backend/    Express API (member, catalog, store/cart, order, payment, shipping modules)
frontend/   React app and typed API client
db/         schema.sql and seed.sql
docs/       plan, SDLC, data model, openapi.yaml, test report, demo video script, screenshots
```

Documents: [project plan](docs/00-project-plan.md), [SDLC](docs/01-sdlc.md), [data model](docs/data-model.md), [API contract](docs/openapi.yaml), [test report](docs/test-report.md), [demo script](docs/video-script.md).

## Known limitations

- Payments are simulated; there is no real gateway.
- No address edit or delete. The language filter is a fixed list (English, Hindi).
- No rate limiting or security headers yet; `npm audit` findings are not triaged.
- Tested in Chromium only. See the test report for the full list.
- The capstone brief (deck and mockups) is not included in this repository.
