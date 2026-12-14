import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { HttpError } from '../lib/util.js';
import { requireAuth } from '../middleware/auth.js';
import { loadOrder, canAccessOrder, lockOrder, changeStatus, addEvent } from '../lib/orders.js';

const router = Router();
router.use(requireAuth);

/**
 * Create an order from the cart.
 * The customer must explicitly confirm their saved delivery address, and the
 * address they confirmed must still be the one on their profile.
 */
router.post('/', async (req, res) => {
  const { items, address_confirmed, address_version } = req.body || {};
  const user = req.user;

  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Your cart is empty.', 'EMPTY_CART');
  }
  if (!user.address_line || !user.city || !user.state) {
    throw new HttpError(400, 'Please add a delivery address to your profile before checking out.', 'ADDRESS_MISSING');
  }
  if (address_confirmed !== true) {
    throw new HttpError(400, 'Please confirm your delivery address, or update it from your profile.', 'ADDRESS_NOT_CONFIRMED');
  }
  if (!address_version || new Date(address_version).getTime() !== new Date(user.address_updated_at).getTime()) {
    throw new HttpError(409, 'Your delivery address has changed. Please review it and confirm again.', 'ADDRESS_CHANGED');
  }

  // Merge duplicate lines and validate quantities
  const wanted = new Map();
  for (const it of items) {
    const productId = Number(it?.product_id);
    const qty = Number(it?.quantity);
    if (!Number.isInteger(productId) || !Number.isInteger(qty) || qty < 1 || qty > 100) {
      throw new HttpError(400, 'Invalid cart item.', 'BAD_ITEM');
    }
    const prev = wanted.get(productId);
    wanted.set(productId, {
      quantity: (prev?.quantity || 0) + qty,
      install_requested: Boolean(prev?.install_requested || it.install_requested),
    });
  }

  const orderId = await withTransaction(async (db) => {
    const ids = [...wanted.keys()];
    const { rows: products } = await db.query(
      'SELECT * FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [ids]);
    const byId = new Map(products.map((p) => [p.id, p]));

    let subtotal = 0;
    let installationTotal = 0;
    const lines = [];
    for (const [productId, { quantity, install_requested }] of wanted) {
      const p = byId.get(productId);
      if (!p || !p.is_active) throw new HttpError(409, 'An item in your cart is no longer available.', 'UNAVAILABLE');
      if (p.stock < quantity) {
        throw new HttpError(409, `Only ${p.stock} of "${p.name}" left in stock.`, 'OUT_OF_STOCK');
      }
      const install = install_requested && p.installable;
      const fee = install ? p.installation_fee : 0;
      subtotal += p.price * quantity;
      installationTotal += fee * quantity;
      lines.push({ p, quantity, install, fee });
    }

    const { rows: [order] } = await db.query(
      `INSERT INTO orders (user_id, subtotal, installation_total, total, needs_installation,
                           delivery_name, delivery_phone, delivery_address, delivery_city, delivery_state, delivery_landmark)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
      [user.id, subtotal, installationTotal, subtotal + installationTotal, lines.some((l) => l.install),
       user.full_name, user.phone, user.address_line, user.city, user.state, user.landmark]
    );

    for (const { p, quantity, install, fee } of lines) {
      await db.query(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, install_requested, installation_fee)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [order.id, p.id, p.name, p.price, quantity, install, fee]
      );
      // Reserve stock now; it is returned if the order is cancelled.
      await db.query('UPDATE products SET stock = stock - $2, updated_at = now() WHERE id = $1', [p.id, quantity]);
    }
    await addEvent(db, order.id, 'pending_payment', 'Order placed; delivery address confirmed by customer', user.id);
    return order.id;
  });

  res.status(201).json({ order: await loadOrder(orderId) });
});

router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT o.id, o.status, o.total, o.needs_installation, o.created_at,
            (SELECT count(*)::int FROM order_items WHERE order_id = o.id) AS item_count
       FROM orders o WHERE o.user_id = $1 ORDER BY o.created_at DESC`, [req.user.id]);
  res.json({ orders: rows });
});

router.get('/:id', async (req, res) => {
  const order = await loadOrder(Number(req.params.id));
  if (!order || !canAccessOrder(req.user, order)) throw new HttpError(404, 'Order not found.', 'NOT_FOUND');
  res.json({ order });
});

router.post('/:id/cancel', async (req, res) => {
  const id = Number(req.params.id);
  await withTransaction(async (db) => {
    const order = await lockOrder(db, id);
    if (order.user_id !== req.user.id) throw new HttpError(404, 'Order not found.', 'NOT_FOUND');
    if (order.status !== 'pending_payment') {
      throw new HttpError(409, 'Only unpaid orders can be cancelled online. Please contact support.', 'BAD_TRANSITION');
    }
    await changeStatus(db, order, 'cancelled', { note: 'Cancelled by customer', actorId: req.user.id });
  });
  res.json({ order: await loadOrder(id) });
});

export default router;
