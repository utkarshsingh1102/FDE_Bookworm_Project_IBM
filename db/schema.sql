-- Book Worm online bookstore - PostgreSQL schema
-- Idempotent: drops and recreates everything. Safe to re-run.
-- Money: NUMERIC(10,2), INR. Ids: INTEGER identity (JSON numbers).

BEGIN;

DROP TABLE IF EXISTS shipments       CASCADE;
DROP TABLE IF EXISTS payments        CASCADE;
DROP TABLE IF EXISTS order_items     CASCADE;
DROP TABLE IF EXISTS orders          CASCADE;
DROP TABLE IF EXISTS cart_items      CASCADE;
DROP TABLE IF EXISTS carts           CASCADE;
DROP TABLE IF EXISTS coupons         CASCADE;
DROP TABLE IF EXISTS related_books   CASCADE;
DROP TABLE IF EXISTS book_categories CASCADE;
DROP TABLE IF EXISTS books           CASCADE;
DROP TABLE IF EXISTS authors         CASCADE;
DROP TABLE IF EXISTS categories      CASCADE;
DROP TABLE IF EXISTS addresses       CASCADE;
DROP TABLE IF EXISTS users           CASCADE;

DROP TYPE IF EXISTS book_format     CASCADE;
DROP TYPE IF EXISTS order_status    CASCADE;
DROP TYPE IF EXISTS payment_method  CASCADE;
DROP TYPE IF EXISTS payment_status  CASCADE;
DROP TYPE IF EXISTS shipment_status CASCADE;

CREATE TYPE book_format     AS ENUM ('Paperback', 'Hard Cover', 'eBook');
CREATE TYPE order_status    AS ENUM ('PLACED', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED');
CREATE TYPE payment_method  AS ENUM ('CREDIT_CARD', 'DEBIT_CARD', 'UPI', 'WALLET');
CREATE TYPE payment_status  AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');
CREATE TYPE shipment_status AS ENUM ('PENDING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED');

-- ---------------------------------------------------------------- Member
CREATE TABLE users (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email           VARCHAR(255) NOT NULL,
  password_hash   VARCHAR(100) NOT NULL,
  name            VARCHAR(120) NOT NULL,
  gift_points     INTEGER       NOT NULL DEFAULT 0 CHECK (gift_points >= 0),   -- 1 point = INR 1
  wallet_balance  NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);
-- case-insensitive uniqueness; API lower-cases the email on write
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE addresses (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_name   VARCHAR(80)  NOT NULL,
  last_name    VARCHAR(80)  NOT NULL,
  email        VARCHAR(255) NOT NULL,
  phone_code   VARCHAR(6)   NOT NULL DEFAULT '+91',
  phone        VARCHAR(15)  NOT NULL,
  line1        VARCHAR(200) NOT NULL,
  line2        VARCHAR(200),
  city         VARCHAR(100) NOT NULL,
  state        VARCHAR(100) NOT NULL,
  pin          VARCHAR(10)  NOT NULL,
  country      VARCHAR(80)  NOT NULL DEFAULT 'India',
  is_default   BOOLEAN      NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX addresses_user_idx ON addresses (user_id);
CREATE UNIQUE INDEX addresses_one_default_uq ON addresses (user_id) WHERE is_default;

-- --------------------------------------------------------------- Catalog
CREATE TABLE categories (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(80) NOT NULL UNIQUE,
  slug        VARCHAR(80) NOT NULL UNIQUE,
  is_primary  BOOLEAN     NOT NULL DEFAULT true,   -- true = shown in the sidebar; false = genre tag only
  sort_order  INTEGER     NOT NULL DEFAULT 0
);

CREATE TABLE authors (                              -- "brands" in the API
  id    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  VARCHAR(120) NOT NULL UNIQUE,
  bio   TEXT
);

CREATE TABLE books (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title           VARCHAR(200) NOT NULL,
  author_id       INTEGER NOT NULL REFERENCES authors(id),
  description     TEXT    NOT NULL,
  price           NUMERIC(10,2) NOT NULL CHECK (price > 0),
  language        VARCHAR(40)  NOT NULL DEFAULT 'English',
  format          book_format  NOT NULL DEFAULT 'Paperback',
  cover_image_url VARCHAR(500) NOT NULL,
  stock           INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  delivery_days   INTEGER NOT NULL DEFAULT 4 CHECK (delivery_days BETWEEN 0 AND 30),
  is_bestseller   BOOLEAN NOT NULL DEFAULT false,
  is_new_launch   BOOLEAN NOT NULL DEFAULT false,
  published_at    DATE    NOT NULL DEFAULT CURRENT_DATE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX books_author_idx       ON books (author_id);
CREATE INDEX books_price_idx        ON books (price);
CREATE INDEX books_language_idx     ON books (language);
CREATE INDEX books_format_idx       ON books (format);
CREATE INDEX books_published_idx    ON books (published_at DESC);
CREATE INDEX books_bestseller_idx   ON books (id) WHERE is_bestseller;
CREATE INDEX books_new_launch_idx   ON books (id) WHERE is_new_launch;
-- full-text search over title + description (author name is joined in queries via ILIKE)
CREATE INDEX books_fts_idx ON books USING gin (to_tsvector('simple', title || ' ' || description));
CREATE INDEX books_title_lower_idx ON books (lower(title));

CREATE TABLE book_categories (
  book_id      INTEGER NOT NULL REFERENCES books(id)      ON DELETE CASCADE,
  category_id  INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, category_id)
);
CREATE INDEX book_categories_cat_idx ON book_categories (category_id);

-- Optional curated "related" links. When a book has none, the API derives related
-- books from shared categories / same author (see docs/data-model.md).
CREATE TABLE related_books (
  book_id          INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  related_book_id  INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, related_book_id),
  CHECK (book_id <> related_book_id)
);

-- ----------------------------------------------------------------- Store
CREATE TABLE coupons (
  code             VARCHAR(30) PRIMARY KEY,           -- stored upper-case
  description      VARCHAR(200),
  discount_type    VARCHAR(10)   NOT NULL CHECK (discount_type IN ('FLAT', 'PERCENT')),
  discount_value   NUMERIC(10,2) NOT NULL CHECK (discount_value > 0),
  min_order_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  expires_at       TIMESTAMPTZ,
  active           BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE carts (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  coupon_code  VARCHAR(30) REFERENCES coupons(code) ON DELETE SET NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE cart_items (
  cart_id    INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  book_id    INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  quantity   INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  added_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (cart_id, book_id)
);

-- ----------------------------------------------------------------- Order
CREATE TABLE orders (
  id                    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id               INTEGER NOT NULL REFERENCES users(id),
  status                order_status NOT NULL DEFAULT 'PLACED',
  subtotal              NUMERIC(10,2) NOT NULL CHECK (subtotal >= 0),
  tax                   NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (tax >= 0),
  delivery_charge       NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (delivery_charge >= 0),
  coupon_code           VARCHAR(30),
  coupon_discount       NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (coupon_discount >= 0),
  gift_points_redeemed  INTEGER NOT NULL DEFAULT 0 CHECK (gift_points_redeemed >= 0),  -- 1 point = INR 1
  gift_points_earned    INTEGER NOT NULL DEFAULT 0 CHECK (gift_points_earned >= 0),
  total                 NUMERIC(10,2) NOT NULL CHECK (total >= 0),                     -- payable amount
  -- address snapshot (kept even if the saved address is edited or removed)
  address_id            INTEGER REFERENCES addresses(id) ON DELETE SET NULL,
  ship_first_name       VARCHAR(80)  NOT NULL,
  ship_last_name        VARCHAR(80)  NOT NULL,
  ship_email            VARCHAR(255) NOT NULL,
  ship_phone            VARCHAR(25)  NOT NULL,
  ship_line1            VARCHAR(200) NOT NULL,
  ship_line2            VARCHAR(200),
  ship_city             VARCHAR(100) NOT NULL,
  ship_state            VARCHAR(100) NOT NULL,
  ship_pin              VARCHAR(10)  NOT NULL,
  ship_country          VARCHAR(80)  NOT NULL,
  placed_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at               TIMESTAMPTZ,
  cancelled_at          TIMESTAMPTZ,
  expected_delivery     DATE,
  CHECK (status <> 'CANCELLED' OR cancelled_at IS NOT NULL)
);
CREATE INDEX orders_user_placed_idx ON orders (user_id, placed_at DESC);
CREATE INDEX orders_status_idx      ON orders (status);

CREATE TABLE order_items (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id          INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  book_id           INTEGER NOT NULL REFERENCES books(id),
  title_snapshot    VARCHAR(200) NOT NULL,
  price_snapshot    NUMERIC(10,2) NOT NULL CHECK (price_snapshot >= 0),
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  UNIQUE (order_id, book_id)
);
CREATE INDEX order_items_book_idx ON order_items (book_id);

-- --------------------------------------------------------------- Payment
CREATE TABLE payments (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id          INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  method            payment_method NOT NULL,
  status            payment_status NOT NULL DEFAULT 'PENDING',
  amount            NUMERIC(10,2)  NOT NULL CHECK (amount >= 0),
  masked_reference  VARCHAR(40),            -- e.g. "**** **** **** 1111", "ab***@upi", "WALLET"; never full PAN / CVV
  failure_reason    VARCHAR(200),
  transaction_id    VARCHAR(40),            -- simulated gateway id, set on SUCCESS
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  refunded_at       TIMESTAMPTZ
);
CREATE INDEX payments_order_idx ON payments (order_id);
-- at most one successful payment per order
CREATE UNIQUE INDEX payments_one_success_uq ON payments (order_id) WHERE status = 'SUCCESS';

-- -------------------------------------------------------------- Shipping
CREATE TABLE shipments (
  id                 INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id           INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  status             shipment_status NOT NULL DEFAULT 'PENDING',
  carrier            VARCHAR(60),
  tracking_number    VARCHAR(40),
  shipping_fee       NUMERIC(10,2) NOT NULL DEFAULT 0,
  estimated_delivery DATE,
  shipped_at         TIMESTAMPTZ,
  delivered_at       TIMESTAMPTZ
);

COMMIT;
