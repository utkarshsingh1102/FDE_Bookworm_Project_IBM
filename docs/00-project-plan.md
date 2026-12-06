# Book Worm – Online Bookstore: Project Plan

Source of truth: `requirements/AI Specialist - Front end and Mobile - Capstone instructions.pptx`
Mockups: `requirements/design-images/` (catalogue = image9, payment = image14, architecture = image6; others are cart, address, confirmation).

## Goal
An e-store where a customer can log in, browse books by category/brand, pick a product (with tentative delivery date), add to basket, pick an address, pay (card / debit / UPI / wallet, gift points), and get a purchase confirmation. Orders can be cancelled within 48h. Order history offers "Buy it again" and drives recommendations.

## Stack
| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS, React Router, dark theme (light toggle) |
| Backend | Node 20+ / Express + TypeScript, `pg`, zod validation, JWT auth (bcrypt) |
| Database | PostgreSQL (`bookworm` db), plain SQL migrations + seed |
| API contract | OpenAPI 3.0 at `docs/openapi.yaml` (written first, both sides follow it) |
| Tests | Backend: Vitest + supertest. Frontend: Vitest + React Testing Library |
| Run | `docker compose` for Postgres (or local Postgres); `npm run dev` in each app |

## Repo layout
```
requirements/   PPT + design images (read-only)
docs/           plan, SDLC, openapi.yaml, data-model, test plan, user guide
db/             schema.sql, seed.sql
backend/        Express API (src/, tests/)
frontend/       React app (src/, tests)
```
Ports: API 4000 (`/api/v1`), web 5173, Postgres 5432.

## Services (from architecture slide)
Member, Store, Catalog, Order, Payment, Shipping — implemented as modules inside one Express app.

## Work breakdown & agent ownership
| Phase | Owner (Sonnet agent) | Output |
|---|---|---|
| A. Data model + OpenAPI | `architect` | db/schema.sql, db/seed.sql, docs/data-model.md, docs/openapi.yaml |
| B1. Backend | `backend-dev` | backend/ implementing every endpoint in openapi.yaml + unit/integration tests |
| B2. Frontend | `frontend-dev` | frontend/ screens matching mockups, using openapi.yaml, with a typed API client |
| C. QA | `qa` | run all tests, E2E smoke against live API, fix/report defects, docs/test-report.md |
| D. Delivery | lead | README, git branch + commits (local), PR description, video script |

Rules: no agent edits another agent's directory except to report a defect. No co-author or tool attribution anywhere in code, docs or commits.
