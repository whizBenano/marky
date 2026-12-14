# Marky

An online store for security cameras, networking gear and power equipment. Marky's own installers deliver every order, and install it where the customer asked.

**Stack:** SolidJS with Vite (client) · Node.js with Express 5 (API) · PostgreSQL. Everything is plain JavaScript (ES modules), with no TypeScript.

## How it works

**Customers**
1. Browse the catalog (search, filter by category, sort), open a product and add it to the cart. Products that can be installed have an "installation" option with a fee per unit. Anyone can shop without logging in; the cart is kept in the browser.
2. **Checkout requires login.** Logged-out users are sent to log in or sign up, then brought back to checkout. **Signing up requires a delivery address.**
3. At checkout the customer sees their saved address and must answer *"Should we deliver your order to this address?"*
   - **Yes:** the "Continue to payment" button is enabled.
   - **No:** they're sent to *Profile → Delivery address* to change it, with a "Back to checkout" button. Their cart is kept.
   - The server checks this too. It refuses the order unless `address_confirmed: true` is sent along with the version of the address the customer confirmed. If the address changed in the meantime (for example in another tab), the customer must confirm again.
4. Placing the order reserves the stock and saves a copy of the delivery address on the order. The customer then goes to the **payment page**.
5. After payment the customer can follow the order on its own page: a progress tracker, the history, and the installer's name and phone once one is assigned.

**Owner/admin** (`/admin`)
- See orders by status. *"Paid, need an installer"* is highlighted.
- Open a paid order and **assign an installer** (each installer's service area and open jobs are shown). Reassign if needed, add notes, move the status along, or cancel (stock goes back; paid orders are flagged for a refund).
- Manage **installers** (create their logins, deactivate them) and **products** (price, stock, installation fee, specs, image URL, hide/show).

**Installers** (`/jobs`)
- See the jobs assigned to them, with the customer's address, phone and a Google Maps link.
- Update the job: *Start delivery → Mark delivered → Mark installed* (the last step appears only if installation was requested). Each step can carry a note for the customer.

Order lifecycle:

```
pending_payment → paid → assigned → out_for_delivery → delivered → installed (if installation was requested)
        └──────────┴────────┴──→ cancelled (stock is returned)
```

## Setup

### 1. Database

Create a PostgreSQL user and database (adjust the password):

```bash
sudo -u postgres psql -c "CREATE USER marky WITH PASSWORD 'marky';"
sudo -u postgres psql -c "CREATE DATABASE marky OWNER marky;"
```

### 2. Configure the server

```bash
cp server/.env.example server/.env
# edit server/.env: set DATABASE_URL and JWT_SECRET at minimum
# generate a secret with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Install, create the tables, load the catalog

```bash
npm run install:all
npm run db:setup      # creates the tables + loads the catalog + creates the admin account
```

Both steps of `db:setup` can be run again safely. Existing products are left as they are, so edits made in the admin panel are kept.

The admin login comes from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` (default `admin@marky.local` / `ChangeMe123!`). **Change it.**

### 4. Run in development

In two terminals:

```bash
npm run dev:server    # API on http://localhost:4000
npm run dev:client    # app on http://localhost:5173 (passes /api requests to the server)
```

Then open http://localhost:5173. To try the whole flow: sign up as a customer and buy something. Then log in as admin, create an installer under *Installers* and assign the order. Finally, log in as the installer and complete the job.

## Payments

`PAYMENT_MODE` in `server/.env`:

- **`mock`** (default for development): the payment page has a "Pay" button that simulates a successful payment. No money moves. The server **refuses to start** in mock mode when `NODE_ENV=production`.
- **`paystack`**: real payments through [Paystack](https://paystack.com) (card, bank transfer, USSD in NGN).
  1. Set `PAYMENT_MODE=paystack` and `PAYSTACK_SECRET_KEY=sk_live_…` (or `sk_test_…` for test mode).
  2. Set `CLIENT_URL` to your public site URL; Paystack sends customers back to `CLIENT_URL/payment/callback`.
  3. In the Paystack dashboard, set the webhook URL to `https://your-domain/api/payments/webhook/paystack`. Webhooks confirm payments even if the customer closes the browser before being sent back. The server checks the webhook's signature.

Both the browser return and the webhook are checked with Paystack's API, and the amount paid must equal the order total. A payment that arrives twice is only counted once.

## Production

```bash
npm run build      # installs server + client dependencies and builds client/dist
npm start          # creates/updates the tables, then starts the server
```

When `client/dist` exists, the Express server also serves the app, so one Node process on one port runs the whole site. In production the server refuses to start without `JWT_SECRET`, or with `PAYMENT_MODE=mock`.

### Deploying to Railway

Railway runs `npm install`, `npm run build` and `npm start` from the repo root, so no Railway config file is needed. The tables are created or updated on every start; that's safe because the schema can be applied repeatedly.

1. **Push this repo to GitHub.**
2. On railway.com: **New Project → Deploy from GitHub repo** and pick the repo.
3. In the project: **+ Create → Database → PostgreSQL**.
4. On the **app service → Variables**, add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | a reference to the Postgres service's `DATABASE_URL` (*Add Reference*, which gives `${{Postgres.DATABASE_URL}}`) |
   | `NODE_ENV` | `production` |
   | `JWT_SECRET` | a long random string: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
   | `PAYMENT_MODE` | `paystack` |
   | `PAYSTACK_SECRET_KEY` | `sk_test_…` while testing (no real charges), `sk_live_…` to go live |
   | `CLIENT_URL` | your public URL from step 5, e.g. `https://marky-production.up.railway.app` |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the first admin login (only needed for a fresh database) |

5. **App service → Settings → Networking → Generate Domain**, then put that URL in `CLIENT_URL`. Optionally set **Healthcheck Path** to `/api/health`.
6. Deploy, and open the URL. The app will be running with empty tables.
7. **Fill the database**, using one of the two options in the next section.
8. **Paystack dashboard:** set the webhook URL to `https://<your-domain>/api/payments/webhook/paystack`.

### Filling the Railway database

Both options connect from your computer, so first turn on **Postgres service → Settings → Networking → Public Networking**. Then copy `DATABASE_PUBLIC_URL` from the Postgres service's Variables tab. Turn public networking **off** again when you're done.

**Option A: start fresh** (catalog plus one admin; recommended for going live):

```bash
DATABASE_URL="<DATABASE_PUBLIC_URL>" DATABASE_SSL=true \
ADMIN_EMAIL="you@yourcompany.com" ADMIN_PASSWORD="<a strong password>" \
npm run db:seed --prefix server
```

**Option B: copy everything from your local database** (products and prices you've edited, users, installers, orders):

```bash
scripts/copy-db-to-railway.sh "<local DATABASE_URL from server/.env>" "<DATABASE_PUBLIC_URL>"
```

This copies data only, in one transaction. It refuses to run if the Railway database already has users or products, so it can't overwrite live data. Your local logins come across too, including test accounts and test orders, and the admin password you used locally. Change that password straight away.

## Project layout

```
server/
  db/schema.sql          tables (money stored as whole numbers in kobo)
  db/migrate.js, seed.js
  src/index.js           Express app, route mounting, error handler
  src/config.js          environment settings and startup checks
  src/lib/orders.js      order lifecycle, stock, payment confirmation
  src/routes/            auth, profile, products, orders, payments, admin, installer
client/
  src/App.jsx            routes, with login and role checks
  src/lib/               api wrapper, auth store, cart store (localStorage), formatting
  src/pages/             shop, checkout and payment pages, profile, orders, jobs, admin/*
  src/components/        layout, order views, form field, product image
```

### API summary

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me` |
| Profile | `PUT /api/profile`, `PUT /api/profile/address`, `PUT /api/profile/password` |
| Catalog | `GET /api/products?q=&category=&sort=`, `GET /api/products/categories`, `GET /api/products/:slug` |
| Orders | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel` |
| Payments | `GET /api/payments/config`, `POST /api/payments/orders/:id/initialize`, `POST /api/payments/verify`, `POST /api/payments/webhook/paystack` |
| Admin | `GET /api/admin/stats`, `GET /api/admin/orders`, `POST /api/admin/orders/:id/assign`, `POST /api/admin/orders/:id/status`, installers and products CRUD |
| Installer | `GET /api/installer/jobs`, `POST /api/installer/jobs/:id/status` |

## Notes and next steps

- **Prices, stock and installation fees in the seed data are placeholders.** Set the real ones in *Admin → Products*. Products show a coloured icon until you add an image URL.
- Delivery is currently free; a delivery fee by state would be a small addition to the order calculation in `server/src/routes/orders.js`.
- Unpaid orders hold their stock until the customer or admin cancels them. You may want a scheduled job that cancels orders still unpaid after, say, 24 hours.
- There's no password-reset email or order notification (email/SMS) yet; both need an email/SMS provider.
# marky
# marky
