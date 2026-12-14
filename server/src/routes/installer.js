import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { HttpError, validate } from '../lib/util.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { loadOrder, lockOrder, changeStatus } from '../lib/orders.js';

const router = Router();
router.use(requireAuth, requireRole('installer'));

router.get('/jobs', async (req, res) => {
  const { rows } = await query(
    `SELECT o.id, o.status, o.needs_installation, o.assigned_at, o.delivery_name, o.delivery_phone,
            o.delivery_address, o.delivery_city, o.delivery_state, o.delivery_landmark,
            (SELECT json_agg(json_build_object('name', product_name, 'quantity', quantity,
                                               'install', install_requested) ORDER BY id)
               FROM order_items WHERE order_id = o.id) AS items
       FROM orders o WHERE o.installer_id = $1
      ORDER BY (o.status IN ('assigned', 'out_for_delivery')) DESC, o.assigned_at DESC`, [req.user.id]);
  res.json({ jobs: rows });
});

router.post('/jobs/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const { status, note } = validate(req.body, { status: { required: true }, note: { max: 500 } });
  if (!['out_for_delivery', 'delivered', 'installed'].includes(status)) {
    throw new HttpError(400, 'Unsupported status.', 'BAD_STATUS');
  }
  await withTransaction(async (db) => {
    const order = await lockOrder(db, id);
    if (order.installer_id !== req.user.id) throw new HttpError(404, 'Job not found.', 'NOT_FOUND');
    await changeStatus(db, order, status, { note, actorId: req.user.id });
  });
  res.json({ order: await loadOrder(id) });
});

export default router;
