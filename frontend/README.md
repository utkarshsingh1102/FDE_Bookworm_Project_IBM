# Book Worm - frontend

React 18 + Vite + TypeScript + Tailwind CSS + React Router. Dark theme by default with a light-theme toggle.

## Commands
```
npm install
npm run dev          # http://localhost:5173, talks to the real API
npm run dev:mock     # same, but with the built-in fetch mock (no backend needed)
npm run build        # type-check + production build
npm test             # Vitest + React Testing Library
npm run lint         # ESLint
```

## Configuration
- `VITE_API_URL` - API base URL (default `http://localhost:4000/api/v1`)
- `VITE_USE_MOCK=true` - serve all API calls from `src/mock/` (seed-like data kept in localStorage; demo login `demo@bookworm.test` / `Password123!`; a card number ending in `0000` is declined)

## Layout
- `src/api/` typed fetch client (JWT in localStorage, error shape `{error:{code,message,details?}}`) and types from `docs/openapi.yaml`
- `src/context/` auth, cart (guest cart in localStorage, merged into the server cart on login), theme, toast, wishlist
- `src/components/` Navbar, BookCard, Sidebar, FilterBar, PriceTag, QuantityStepper, Spinner/Skeleton, Toast, Modal, FormField, EmptyState, PaymentPanel, OrderCard, ...
- `src/pages/` lazy-loaded routes
- `scripts/screenshots.mjs` Playwright journey that writes screenshots to `../docs/screenshots` (run `npm run dev:mock` first; set `CHROMIUM_PATH` if needed)
