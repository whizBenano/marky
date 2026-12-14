-- Marky database schema. Safe to run repeatedly.
-- All money values are stored as integers in kobo (1 NGN = 100 kobo).

CREATE TABLE IF NOT EXISTS users (
  id                 SERIAL PRIMARY KEY,
  full_name          TEXT NOT NULL,
  email              TEXT NOT NULL,
  phone              TEXT NOT NULL,
  password_hash      TEXT NOT NULL,
  role               TEXT NOT NULL DEFAULT 'customer'
                       CHECK (role IN ('customer', 'admin', 'installer')),
  address_line       TEXT,
  city               TEXT,
  state              TEXT,
  landmark           TEXT,
  address_updated_at TIMESTAMPTZ,
  service_area       TEXT,                 -- installers only
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (lower(email));

CREATE TABLE IF NOT EXISTS categories (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS products (
  id               SERIAL PRIMARY KEY,
  category_id      INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  name             TEXT NOT NULL,
  slug             TEXT NOT NULL UNIQUE,
  description      TEXT NOT NULL DEFAULT '',
  specs            JSONB NOT NULL DEFAULT '[]'::jsonb,
  price            INTEGER NOT NULL CHECK (price >= 0),
  stock            INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  installable      BOOLEAN NOT NULL DEFAULT FALSE,
  installation_fee INTEGER NOT NULL DEFAULT 0 CHECK (installation_fee >= 0),
  image_url        TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_category_idx ON products (category_id);

CREATE TABLE IF NOT EXISTS orders (
  id                 SERIAL PRIMARY KEY,
  user_id            INTEGER NOT NULL REFERENCES users(id),
  status             TEXT NOT NULL DEFAULT 'pending_payment'
                       CHECK (status IN ('pending_payment', 'paid', 'assigned', 'out_for_delivery',
                                         'delivered', 'installed', 'cancelled')),
  subtotal           INTEGER NOT NULL,
  installation_total INTEGER NOT NULL DEFAULT 0,
  total              INTEGER NOT NULL,
  needs_installation BOOLEAN NOT NULL DEFAULT FALSE,
  -- Snapshot of the address the customer confirmed at checkout
  delivery_name      TEXT NOT NULL,
  delivery_phone     TEXT NOT NULL,
  delivery_address   TEXT NOT NULL,
  delivery_city      TEXT NOT NULL,
  delivery_state     TEXT NOT NULL,
  delivery_landmark  TEXT,
  installer_id       INTEGER REFERENCES users(id),
  paid_at            TIMESTAMPTZ,
  assigned_at        TIMESTAMPTZ,
  delivered_at       TIMESTAMPTZ,
  installed_at       TIMESTAMPTZ,
  cancelled_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id);
CREATE INDEX IF NOT EXISTS orders_installer_idx ON orders (installer_id);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);

CREATE TABLE IF NOT EXISTS order_items (
  id                SERIAL PRIMARY KEY,
  order_id          INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id        INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name      TEXT NOT NULL,
  unit_price        INTEGER NOT NULL,
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  install_requested BOOLEAN NOT NULL DEFAULT FALSE,
  installation_fee  INTEGER NOT NULL DEFAULT 0   -- per unit
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id);

CREATE TABLE IF NOT EXISTS payments (
  id          SERIAL PRIMARY KEY,
  order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider    TEXT NOT NULL,
  reference   TEXT NOT NULL UNIQUE,
  amount      INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'initialized'
                CHECK (status IN ('initialized', 'success', 'failed')),
  raw         JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS payments_order_idx ON payments (order_id);

-- Timeline of everything that happens to an order
CREATE TABLE IF NOT EXISTS order_events (
  id         SERIAL PRIMARY KEY,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status     TEXT NOT NULL,
  note       TEXT,
  actor_id   INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_events_order_idx ON order_events (order_id);
