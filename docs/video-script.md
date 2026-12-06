# Book Worm - 3-minute demo video script

Run time about 3:00 (about 380 spoken words, roughly 2:30 at a natural pace, leaving room for pauses in the demo). Screenshots come from the real-API QA run in `docs/screenshots/e2e/` and `docs/screenshots/`. Mockups are from `requirements/design-images/`.

**Before recording:** start the DB, API and web app (see backend/README.md), run `npm run db:setup` in `backend/` so the demo data is fresh, and log in as demo@bookworm.test / Password123!. Declined card: 4000-0000-0002-0000. Coupon: WELCOME100.

**Check before you say it:** the script describes the tools used to build this project. Name the agentic tool you actually used, and add your GitHub link and the PR once they exist.

## 0:00-0:15 - Intro

**On screen:** Home page, logged in

![Intro](screenshots/e2e/desktop-08-home-loggedin.png)

**Say:** This is Book Worm, an online bookstore I built end to end from the capstone brief. The brief gave me a deck with user journeys, an architecture diagram and UI mockups. I used an agentic AI tool and a team of Sonnet sub-agents, so I'll focus on how I used AI to plan, build and verify it.

## 0:15-0:40 - Requirements to plan

**On screen:** Mockup next to the built page

![Requirements to plan](../requirements/design-images/image9.png)
![Requirements to plan](screenshots/e2e/desktop-08-home-loggedin.png)

**Say:** First I had the AI read the deck and turn it into numbered requirements, FR1 to FR13, plus non-functional ones like responsiveness and security. From those it wrote a project plan and a full software lifecycle document. The mockups became the visual spec, and I told every agent to match them.

## 0:40-1:05 - Contract-first design

**On screen:** Architecture slide from the deck

![Contract-first design](../requirements/design-images/image6.png)

**Say:** Next, one agent designed the PostgreSQL data model and wrote an OpenAPI contract for every endpoint. The contract meant the backend and frontend agents could build in parallel without guessing each other's field names.

## 1:05-1:25 - Parallel agents

**On screen:** Catalogue with search and filters

![Parallel agents](screenshots/e2e/desktop-09-search.png)
![Parallel agents](screenshots/e2e/desktop-11-filter-price200399.png)

**Say:** Then I ran two Sonnet agents at the same time: an Express and Postgres backend, and a React, Tailwind frontend. Each owned its own folder and followed the contract. The frontend agent also had a mock mode, so it could build and screenshot every screen before the API existed.

## 1:25-2:00 - Live demo: shop and pay

**On screen:** Product, cart with coupon, payment declined, confirmation

![Live demo: shop and pay](screenshots/e2e/desktop-15-product.png)
![Live demo: shop and pay](screenshots/e2e/desktop-19-cart-welcome100.png)
![Live demo: shop and pay](screenshots/e2e/desktop-29-payment-declined.png)
![Live demo: shop and pay](screenshots/e2e/desktop-32-confirmation.png)

**Say:** Here's the journey running on the real API. I open a book and see its delivery date and related titles. I add it to the basket and apply a coupon. At checkout I pick an address and redeem gift points. On the payment screen, a test card is declined with a clear message and the order stays unpaid. A valid payment goes through and I get the confirmation.

## 2:00-2:25 - Orders and cancel

**On screen:** Order history, cancel dialog, cancelled order

![Orders and cancel](screenshots/e2e/desktop-34-orders.png)
![Orders and cancel](screenshots/e2e/desktop-37-cancel-dialog.png)
![Orders and cancel](screenshots/e2e/desktop-38-cancelled.png)

**Say:** My Orders has Buy it again, and recommendations driven by order history. A new order can be cancelled within 48 hours: the wallet and gift points are restored. Older orders correctly show no cancel button.

## 2:25-2:50 - AI-driven QA

**On screen:** Mobile view

![AI-driven QA](screenshots/mobile-02-catalogue.png)
![AI-driven QA](screenshots/mobile-04-cart.png)

**Say:** Finally, a QA agent tested the whole stack. Backend tests, frontend tests, a script checking every API response against the contract, and a real-browser run at desktop and mobile sizes. It found a real bug, a stale login token causing a server error, and fixed it with a regression test.

## 2:50-3:00 - Wrap-up

**On screen:** Home page

![Wrap-up](screenshots/e2e/desktop-39-light-home.png)

**Say:** Everything is on GitHub with a pull request for review. The AI did the typing; I set the requirements, reviewed the decisions and checked the results. Thanks for watching.
