import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../db.js';
import { HttpError, validate, slugify, publicUser } from '../lib/util.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { loadOrder, lockOrder, changeStatus } from '../lib/orders.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

// ---------- Dashboard ----------
router.get('/stats', async (_req, res) => {
  const [{ rows: byStatus }, { rows: [revenue] }, { rows: lowStock }] = await Promise.all([
    query('SELECT status, count(*)::int AS count FROM orders GROUP BY status'),
    query(`SELECT coalesce(sum(total), 0)::bigint AS total FROM orders
            WHERE status NOT IN ('pending_payment', 'cancelled')`),
    query('SELECT id, name, stock FROM products WHERE is_active AND stock <= 5 ORDER BY stock, name'),
  ]);
  res.json({
    by_status: Object.fromEntries(byStatus.map((r) => [r.status, r.count])),
    revenue: Number(revenue.total),
    low_stock: lowStock,
  });
});

// ---------- Orders ----------
router.get('/orders', async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.status) {
    params.push(String(req.query.status));
    where = 'WHERE o.status = $1';
  }
  const { rows } = await query(
    `SELECT o.id, o.status, o.total, o.needs_installation, o.created_at, o.paid_at,
            o.delivery_city, o.delivery_state,
            c.full_name AS customer_name, i.full_name AS installer_name
       FROM orders o JOIN users c ON c.id = o.user_id LEFT JOIN users i ON i.id = o.installer_id
       ${where} ORDER BY o.created_at DESC LIMIT 500`, params);
  res.json({ orders: rows });
});

router.get('/orders/:id', async (req, res) => {
  const order = await loadOrder(Number(req.params.id));
  if (!order) throw new HttpError(404, 'Order not found.', 'NOT_FOUND');
  res.json({ order });
});

router.post('/orders/:id/assign', async (req, res) => {
  const id = Number(req.params.id);
  const { installer_id, note } = validate(req.body, {
    installer_id: { required: true, type: 'int' },
    note: { max: 500 },
  });
  await withTransaction(async (db) => {
    const order = await lockOrder(db, id);
    const { rows: [installer] } = await db.query(
      `SELECT * FROM users WHERE id = $1 AND role = 'installer' AND is_active`, [installer_id]);
    if (!installer) throw new HttpError(400, 'Choose an active installer.', 'BAD_INSTALLER');
    await changeStatus(db, order, 'assigned', {
      note: `Assigned to ${installer.full_name}${note ? ` — ${note}` : ''}`,
      actorId: req.user.id,
    });
    await db.query('UPDATE orders SET installer_id = $2 WHERE id = $1', [id, installer_id]);
  });
  res.json({ order: await loadOrder(id) });
});

router.post('/orders/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const { status, note } = validate(req.body, {
    status: { required: true },
    note: { max: 500 },
  });
  if (!['out_for_delivery', 'delivered', 'installed', 'cancelled'].includes(status)) {
    throw new HttpError(400, 'Unsupported status.', 'BAD_STATUS');
  }
  await withTransaction(async (db) => {
    const order = await lockOrder(db, id);
    let finalNote = note;
    if (status === 'cancelled' && order.status !== 'pending_payment') {
      finalNote = `${note ? `${note}. ` : ''}Order was paid: refund the customer.`;
    }
    await changeStatus(db, order, status, { note: finalNote, actorId: req.user.id });
  });
  res.json({ order: await loadOrder(id) });
});

// ---------- Installers ----------
router.get('/installers', async (_req, res) => {
  const { rows } = await query(
    `SELECT u.*,
            count(o.id) FILTER (WHERE o.status IN ('assigned', 'out_for_delivery'))::int AS open_jobs,
            count(o.id) FILTER (WHERE o.status IN ('delivered', 'installed'))::int AS completed_jobs
       FROM users u LEFT JOIN orders o ON o.installer_id = u.id
      WHERE u.role = 'installer' GROUP BY u.id ORDER BY u.is_active DESC, u.full_name`);
  res.json({
    installers: rows.map((r) => ({ ...publicUser(r), open_jobs: r.open_jobs, completed_jobs: r.completed_jobs })),
  });
});

router.post('/installers', async (req, res) => {
  const data = validate(req.body, {
    full_name: { required: true, max: 120 },
    email: { required: true, type: 'email' },
    phone: { required: true, min: 7, max: 20 },
    password: { required: true, min: 8, max: 100 },
    service_area: { max: 200 },
  });
  try {
    const { rows: [user] } = await query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, service_area)
       VALUES ($1, $2, $3, $4, 'installer', $5) RETURNING *`,
      [data.full_name, data.email, data.phone, await bcrypt.hash(data.password, 10), data.service_area]
    );
    res.status(201).json({ installer: publicUser(user) });
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
    throw err;
  }
});

router.patch('/installers/:id', async (req, res) => {
  const data = validate(req.body, {
    phone: { min: 7, max: 20 },
    service_area: { max: 200 },
    is_active: { type: 'bool' },
  }, { partial: true });
  const fields = Object.keys(data);
  if (!fields.length) throw new HttpError(400, 'Nothing to update.', 'VALIDATION');
  const sets = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
  const { rows: [user] } = await query(
    `UPDATE users SET ${sets}, updated_at = now() WHERE id = $1 AND role = 'installer' RETURNING *`,
    [Number(req.params.id), ...fields.map((f) => data[f])]
  );
  if (!user) throw new HttpError(404, 'Installer not found.', 'NOT_FOUND');
  res.json({ installer: publicUser(user) });
});

// ---------- Products ----------
const productRules = {
  name: { required: true, max: 200 },
  category_id: { type: 'int' },
  description: { max: 5000, default: '' },
  price: { required: true, type: 'int', min: 0 },             // kobo
  stock: { required: true, type: 'int', min: 0 },
  installable: { type: 'bool', default: false },
  installation_fee: { type: 'int', min: 0, default: 0 },     // kobo
  image_url: { max: 1000 },
  is_active: { type: 'bool', default: true },
};

function cleanSpecs(specs) {
  if (specs === undefined) return undefined;
  if (!Array.isArray(specs)) throw new HttpError(400, 'Specs must be a list.', 'VALIDATION');
  return JSON.stringify(specs.map((s) => String(s).trim()).filter(Boolean).slice(0, 30));
}

router.get('/products', async (_req, res) => {
  const { rows } = await query(
    `SELECT p.*, c.name AS category_name FROM products p LEFT JOIN categories c ON c.id = p.category_id
      ORDER BY c.name, p.name`);
  res.json({ products: rows });
});

router.post('/products', async (req, res) => {
  const d = validate(req.body, productRules);
  const specs = cleanSpecs(req.body.specs) ?? '[]';
  try {
    const { rows: [product] } = await query(
      `INSERT INTO products (name, slug, category_id, description, specs, price, stock, installable,
                            installation_fee, image_url, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [d.name, slugify(d.name), d.category_id, d.description, specs, d.price, d.stock, d.installable,
       d.installation_fee, d.image_url, d.is_active]
    );
    res.status(201).json({ product });
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'A product with this name already exists.', 'DUPLICATE');
    throw err;
  }
});

router.put('/products/:id', async (req, res) => {
  const d = validate(req.body, productRules);
  const specs = cleanSpecs(req.body.specs);
  const { rows: [product] } = await query(
    `UPDATE products SET name = $2, category_id = $3, description = $4, specs = coalesce($5, specs),
            price = $6, stock = $7, installable = $8, installation_fee = $9, image_url = $10,
            is_active = $11, updated_at = now()
      WHERE id = $1 RETURNING *`,
    [Number(req.params.id), d.name, d.category_id, d.description, specs ?? null, d.price, d.stock,
     d.installable, d.installation_fee, d.image_url, d.is_active]
  );
  if (!product) throw new HttpError(404, 'Product not found.', 'NOT_FOUND');
  res.json({ product });
});

export default router;
