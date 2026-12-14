import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { HttpError } from '../lib/util.js';
import { requireAuth } from '../middleware/auth.js';
import { confirmPayment, loadOrder } from '../lib/orders.js';

const router = Router();
const PAYSTACK = 'https://api.paystack.co';

async function paystack(path, options = {}) {
  const res = await fetch(PAYSTACK + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.paystackSecret}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.status) {
    throw new HttpError(502, body.message || 'Payment provider error. Please try again.', 'PROVIDER_ERROR');
  }
  return body.data;
}

router.get('/config', (_req, res) => {
  res.json({ mode: config.paymentMode, currency: config.currency });
});

/**
 * Paystack webhook. Mounted with a raw body parser in index.js so the
 * signature can be checked against the exact bytes Paystack sent.
 */
export async function paystackWebhook(req, res) {
  if (config.paymentMode !== 'paystack') return res.sendStatus(404);
  const signature = req.headers['x-paystack-signature'];
  const expected = crypto.createHmac('sha512', config.paystackSecret).update(req.body).digest('hex');
  if (!signature || signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return res.sendStatus(401);
  }
  const event = JSON.parse(req.body.toString('utf8'));
  if (event.event === 'charge.success' && event.data?.currency === config.currency) {
    try {
      await withTransaction((db) =>
        confirmPayment(db, event.data.reference, { amount: event.data.amount, raw: event.data }));
    } catch (err) {
      // Unknown references or amount mismatches are logged, not retried.
      console.error('[webhook]', err.message);
    }
  }
  res.sendStatus(200);
}

router.use(requireAuth);

/** Start paying for an order the user owns. */
router.post('/orders/:id/initialize', async (req, res) => {
  const order = await loadOrder(Number(req.params.id));
  if (!order || order.user_id !== req.user.id) throw new HttpError(404, 'Order not found.', 'NOT_FOUND');
  if (order.status !== 'pending_payment') throw new HttpError(409, 'This order has already been paid or closed.', 'NOT_PAYABLE');

  const reference = `MKY-${order.id}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  await query(
    'INSERT INTO payments (order_id, provider, reference, amount) VALUES ($1, $2, $3, $4)',
    [order.id, config.paymentMode, reference, order.total]
  );

  if (config.paymentMode === 'mock') {
    return res.json({ mode: 'mock', reference, amount: order.total });
  }

  const data = await paystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: req.user.email,
      amount: order.total,
      currency: config.currency,
      reference,
      callback_url: `${config.clientUrl}/payment/callback`,
      metadata: { order_id: order.id },
    }),
  });
  res.json({ mode: 'paystack', reference, authorization_url: data.authorization_url });
});

/** Called by the browser after returning from the payment page. */
router.post('/verify', async (req, res) => {
  const reference = String(req.body?.reference || '');
  const { rows: [payment] } = await query(
    `SELECT p.*, o.user_id FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.reference = $1`, [reference]);
  if (!payment || payment.user_id !== req.user.id) throw new HttpError(404, 'Payment not found.', 'NOT_FOUND');
  if (payment.provider !== 'paystack') throw new HttpError(400, 'Not a Paystack payment.', 'BAD_PROVIDER');

  const data = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (data.status !== 'success' || data.currency !== config.currency) {
    await query(`UPDATE payments SET status = 'failed', raw = $2, verified_at = now() WHERE id = $1 AND status <> 'success'`,
      [payment.id, data]);
    throw new HttpError(402, `Payment was not successful (${data.gateway_response || data.status}).`, 'PAYMENT_FAILED');
  }
  const orderId = await withTransaction((db) => confirmPayment(db, reference, { amount: data.amount, raw: data }));
  res.json({ order: await loadOrder(orderId) });
});

/** Development only: simulate a successful card payment. */
router.post('/mock/complete', async (req, res) => {
  if (config.paymentMode !== 'mock') throw new HttpError(404, 'Not found.', 'NOT_FOUND');
  const reference = String(req.body?.reference || '');
  const { rows: [payment] } = await query(
    `SELECT p.*, o.user_id FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.reference = $1`, [reference]);
  if (!payment || payment.user_id !== req.user.id) throw new HttpError(404, 'Payment not found.', 'NOT_FOUND');

  const orderId = await withTransaction((db) =>
    confirmPayment(db, reference, { amount: payment.amount, raw: { simulated: true } }));
  res.json({ order: await loadOrder(orderId) });
});

export default router;
