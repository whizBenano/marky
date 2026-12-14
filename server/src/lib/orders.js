import { pool } from '../db.js';
import { HttpError } from './util.js';

/**
 * Order lifecycle:
 *   pending_payment -> paid -> assigned -> out_for_delivery -> delivered [-> installed]
 * An order can be cancelled before it leaves for delivery.
 */
export const TRANSITIONS = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['assigned', 'cancelled'],
  assigned: ['assigned', 'out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered'],
  delivered: ['installed'],
  installed: [],
  cancelled: [],
};

export function assertTransition(order, next) {
  if (!TRANSITIONS[order.status]?.includes(next)) {
    throw new HttpError(409, `An order that is "${order.status.replace(/_/g, ' ')}" cannot move to "${next.replace(/_/g, ' ')}".`, 'BAD_TRANSITION');
  }
  if (next === 'installed' && !order.needs_installation) {
    throw new HttpError(409, 'This order has no installation requested.', 'BAD_TRANSITION');
  }
}

export async function addEvent(db, orderId, status, note, actorId) {
  await db.query(
    'INSERT INTO order_events (order_id, status, note, actor_id) VALUES ($1, $2, $3, $4)',
    [orderId, status, note || null, actorId || null]
  );
}

const TIMESTAMP_COLUMN = {
  paid: 'paid_at',
  assigned: 'assigned_at',
  delivered: 'delivered_at',
  installed: 'installed_at',
  cancelled: 'cancelled_at',
};

/** Lock an order row inside a transaction. */
export async function lockOrder(db, id) {
  const { rows: [order] } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
  if (!order) throw new HttpError(404, 'Order not found.', 'NOT_FOUND');
  return order;
}

/** Validates and applies a status change to a locked order, recording a timeline event. */
export async function changeStatus(db, order, next, { note, actorId } = {}) {
  assertTransition(order, next);
  const tsCol = TIMESTAMP_COLUMN[next];
  await db.query(
    `UPDATE orders SET status = $2, updated_at = now()${tsCol ? `, ${tsCol} = now()` : ''} WHERE id = $1`,
    [order.id, next]
  );
  if (next === 'cancelled') await restoreStock(db, order.id);
  await addEvent(db, order.id, next, note, actorId);
}

export async function restoreStock(db, orderId) {
  await db.query(
    `UPDATE products p SET stock = p.stock + oi.quantity, updated_at = now()
     FROM order_items oi WHERE oi.order_id = $1 AND oi.product_id = p.id`,
    [orderId]
  );
}

export function canAccessOrder(user, order) {
  return (
    user.role === 'admin' ||
    order.user_id === user.id ||
    (user.role === 'installer' && order.installer_id === user.id)
  );
}

/** Full order: customer, installer, items, timeline and payments. */
export async function loadOrder(id, db = pool) {
  const { rows: [order] } = await db.query(
    `SELECT o.*,
            c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
            i.full_name AS installer_name, i.phone AS installer_phone
       FROM orders o
       JOIN users c ON c.id = o.user_id
       LEFT JOIN users i ON i.id = o.installer_id
      WHERE o.id = $1`,
    [id]
  );
  if (!order) return null;
  const [items, events, payments] = await Promise.all([
    db.query(
      `SELECT oi.*, p.slug FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
        WHERE oi.order_id = $1 ORDER BY oi.id`, [id]),
    db.query(
      `SELECT e.id, e.status, e.note, e.created_at, u.full_name AS actor_name, u.role AS actor_role
         FROM order_events e LEFT JOIN users u ON u.id = e.actor_id
        WHERE e.order_id = $1 ORDER BY e.created_at, e.id`, [id]),
    db.query(
      `SELECT id, provider, reference, amount, status, created_at, verified_at
         FROM payments WHERE order_id = $1 ORDER BY id`, [id]),
  ]);
  return { ...order, items: items.rows, events: events.rows, payments: payments.rows };
}

/**
 * Marks a payment (and its order) as paid. Idempotent: safe to call from both the
 * browser verification call and the provider webhook.
 * Returns the order id.
 */
export async function confirmPayment(db, reference, { amount, raw }) {
  const { rows: [payment] } = await db.query(
    'SELECT * FROM payments WHERE reference = $1 FOR UPDATE', [reference]);
  if (!payment) throw new HttpError(404, 'Payment not found.', 'NOT_FOUND');
  if (payment.status === 'success') return payment.order_id;

  if (amount !== payment.amount) {
    await db.query(`UPDATE payments SET status = 'failed', raw = $2, verified_at = now() WHERE id = $1`,
      [payment.id, raw]);
    throw new HttpError(400, 'Payment amount does not match the order total.', 'AMOUNT_MISMATCH');
  }

  await db.query(`UPDATE payments SET status = 'success', raw = $2, verified_at = now() WHERE id = $1`,
    [payment.id, raw]);

  const order = await lockOrder(db, payment.order_id);
  if (order.status === 'pending_payment') {
    await changeStatus(db, order, 'paid', { note: `Payment received (${payment.provider}, ref ${reference})` });
  } else {
    // e.g. customer cancelled while a payment was in flight: keep the money visible for a manual refund
    await addEvent(db, order.id, order.status,
      `Payment ${reference} received while order was ${order.status}. Refund may be required.`);
  }
  return payment.order_id;
}
