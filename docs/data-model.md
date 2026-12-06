# Data Model - Book Worm

DDL: `db/schema.sql` (PostgreSQL, idempotent, drops and recreates). Sample data: `db/seed.sql`.

## ER overview

```mermaid
erDiagram
  users ||--o{ addresses : has
  users ||--o| carts : owns
  users ||--o{ orders : places
  carts ||--o{ cart_items : contains
  coupons ||--o{ carts : "applied to"
  books ||--o{ cart_items : "in"
  authors ||--o{ books : writes
  books ||--o{ book_categories : tagged
  categories ||--o{ book_categories : groups
  books ||--o{ related_books : "curated links"
  orders ||--|{ order_items : contains
  books ||--o{ order_items : "bought as"
  orders ||--o{ payments : "paid by"
  orders ||--o| shipments : "shipped via"
  addresses ||--o{ orders : "snapshotted into"

  users {
    int id PK
    varchar email UK
    varchar password_hash
    varchar name
    int gift_points
    numeric wallet_balance
  }
  addresses {
    int id PK
    int user_id FK
    varchar first_name
    varchar last_name
    varchar phone
    varchar line1
    varchar city
    varchar state
    varchar pin
    bool is_default
  }
  categories {
    int id PK
    varchar name UK
    varchar slug UK
    bool is_primary
    int sort_order
  }
  authors {
    int id PK
    varchar name UK
  }
  books {
    int id PK
    varchar title
    int author_id FK
    numeric price
    varchar language
    book_format format
    varchar cover_image_url
    int stock
    int delivery_days
    bool is_bestseller
    bool is_new_launch
    date published_at
  }
  book_categories {
    int book_id PK
    int category_id PK
  }
  related_books {
    int book_id PK
    int related_book_id PK
  }
  coupons {
    varchar code PK
    varchar discount_type
    numeric discount_value
    numeric min_order_amount
  }
  carts {
    int id PK
    int user_id FK
    varchar coupon_code FK
  }
  cart_items {
    int cart_id PK
    int book_id PK
    int quantity
  }
  orders {
    int id PK
    int user_id FK
    order_status status
    numeric subtotal
    numeric tax
    numeric delivery_charge
    numeric coupon_discount
    int gift_points_redeemed
    numeric total
    timestamptz placed_at
    timestamptz cancelled_at
    date expected_delivery
  }
  order_items {
    int id PK
    int order_id FK
    int book_id FK
    numeric price_snapshot
    int quantity
  }
  payments {
    int id PK
    int order_id FK
    payment_method method
    payment_status status
    numeric amount
    varchar masked_reference
  }
  shipments {
    int id PK
    int order_id FK
    shipment_status status
    varchar tracking_number
    date estimated_delivery
  }
```

## Field notes

- **Ids** are `INTEGER GENERATED ALWAYS AS IDENTITY`; the API exposes them as JSON numbers.
- **Money** is `NUMERIC(10,2)` in INR. `pg` returns NUMERIC as a string, so the backend must convert to `number` (`Number(x)`) before responding.
- **users**: `email` is unique case-insensitively (index on `lower(email)`); the API stores it lower-cased. `password_hash` is bcrypt. `gift_points` (1 point = INR 1) and `wallet_balance` are mutated only inside transactions (checkout, payment, cancel).
- **addresses**: at most one `is_default` per user (partial unique index). Orders copy the address into `ship_*` columns, so editing or deleting an address never changes past orders.
- **categories**: 19 primary categories (`is_primary = true`) form the sidebar from the mockup. Non-primary rows (Fiction, Non-fiction, Thriller, Horror, Love) are genre tags displayed as the blue links under each book. A book can belong to several categories.
- **authors** are the "brands/writers" (`GET /brands`, "My Writers" in the nav).
- **books**: `format` is an enum (`Paperback`, `Hard Cover`, `eBook`). `delivery_days` drives the tentative delivery date (today + days; eBooks use 0). `stock` is decremented at checkout and restored on cancel. `is_bestseller` and `is_new_launch` feed the home sections. `cover_image_url` points at `placehold.co` placeholders in the seed.
- **related_books**: optional curated pairs. When a book has none, derive related books as other books sharing a primary category (then same author), excluding itself, limit 6.
- **Recommendations** are derived, not stored: take categories and authors of books in the user's non-cancelled `order_items`, rank unbought books by overlap, fall back to bestsellers.
- **coupons / carts.coupon_code**: coupon applied to the cart; `orders` stores the code and the discount actually given. Types: `FLAT` or `PERCENT`.
- **carts**: one row per user (unique `user_id`), `cart_items` keyed by `(cart_id, book_id)` with quantity 1..20. The cart is emptied when an order is created.
- **orders**: `status` is `PLACED -> PAID -> SHIPPED -> DELIVERED`, or `CANCELLED` (requires `cancelled_at`). `total = subtotal + tax + delivery_charge - coupon_discount - gift_points_redeemed`. Gift points are deducted at checkout and returned on cancel; `gift_points_earned` (1 per INR 100 of `total`) is credited when the payment succeeds. Cancel is allowed while `status IN (PLACED, PAID)` and `now() < placed_at + 48h`.
- **order_items**: `price_snapshot` and `title_snapshot` freeze price/title at purchase time; unique per `(order_id, book_id)`.
- **payments**: one row per attempt. A partial unique index guarantees at most one `SUCCESS` per order. Only `masked_reference` (last 4 of a card, masked UPI id, or `WALLET`) is stored; full card number and CVV are never persisted. A refund on cancel sets `status = REFUNDED` and `refunded_at`.
- **shipments**: one per paid order (created on payment success); `estimated_delivery` mirrors the order.

## Seed data highlights

- 53 books, 19 primary categories plus 5 genre tags, 52 authors.
- Demo user `demo@bookworm.test` / `Password123!` with 500 gift points, wallet INR 1000, 2 addresses (Bengaluru default, Mumbai).
- 3 historic orders (placed 45, 20 and 4 days ago, so none is cancellable) giving order history, buy-again and recommendation signals.
- Coupons `WELCOME100` and `BOOKS10`.
