# Software Development Life Cycle – Book Worm

## 1. Requirements (done)
Derived from the capstone PPT. Functional requirements (FR) and non-functional (NFR):

| ID | Requirement | Source slide |
|---|---|---|
| FR1 | Login page, user authentication (registered user); guest browsing | 5, 6 |
| FR2 | Home/catalogue: category sidebar, search, filters (language, format, price), sort | 10 |
| FR3 | Browse by category and by brand/author | 10 |
| FR4 | Product detail with tentative delivery date; related products | 10 |
| FR5 | Order history with "Buy it again" | 10 |
| FR6 | Recommendations based on order history (home + cart) | 5, 11 |
| FR7 | Basket: add / update / remove products, totals | 11 |
| FR8 | Choose delivery address (list, add) | 12 |
| FR9 | Choose payment option: credit card, debit card, UPI, wallet | 12, 13 |
| FR10 | Redeem gift points at checkout | 12 |
| FR11 | Payment processing (simulated gateway), confirmation | 13 |
| FR12 | Purchase-completion message / order confirmation page | 14 |
| FR13 | Cancel order within 48 hours; refund to source / points | 5, 6 |
| NFR1 | Responsive (desktop + mobile), dark/light theme consistent | 19 |
| NFR2 | Loading states, form validation, reusable components | 16 |
| NFR3 | Passwords hashed, JWT, parameterised SQL, input validation | – |
| NFR4 | Automated tests for backend and frontend | 15 |
| NFR5 | Runs locally with documented commands | 15 |

## 2. Design
- Architecture: SPA -> REST API (`/api/v1`) -> PostgreSQL. Modules: member, store, catalog, order, payment, shipping.
- Data model: `docs/data-model.md`, DDL in `db/schema.sql`.
- API contract: `docs/openapi.yaml` (contract-first).
- UI: follows mockups in `requirements/design-images/`; Tailwind design tokens for dark theme.

## 3. Implementation
Phased, parallel agents (see 00-project-plan.md). Conventional commits on a feature branch.

## 4. Testing
Unit (services, validators, components), integration (API + real Postgres), manual responsive checks, E2E smoke of the full journey: login -> browse -> product -> cart -> address -> pay -> confirm -> cancel. Results in `docs/test-report.md`.

## 5. Deployment
Local: Postgres via docker compose, API and web via npm scripts. Optional cloud deploy documented but not required.

## 6. Maintenance
Known limitations and backlog tracked in README (payments are simulated; no real gateway).
