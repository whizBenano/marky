import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { HttpError, validate, addressRules, publicUser } from '../lib/util.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.put('/', async (req, res) => {
  const data = validate(req.body, {
    full_name: { required: true, max: 120 },
    phone: { required: true, min: 7, max: 20 },
  });
  const { rows: [user] } = await query(
    'UPDATE users SET full_name = $2, phone = $3, updated_at = now() WHERE id = $1 RETURNING *',
    [req.user.id, data.full_name, data.phone]
  );
  res.json({ user: publicUser(user) });
});

router.put('/address', async (req, res) => {
  const data = validate(req.body, addressRules);
  const { rows: [user] } = await query(
    `UPDATE users SET address_line = $2, city = $3, state = $4, landmark = $5,
            address_updated_at = now(), updated_at = now()
      WHERE id = $1 RETURNING *`,
    [req.user.id, data.address_line, data.city, data.state, data.landmark]
  );
  res.json({ user: publicUser(user) });
});

router.put('/password', async (req, res) => {
  const data = validate(req.body, {
    current_password: { required: true },
    new_password: { required: true, min: 8, max: 100 },
  });
  if (!(await bcrypt.compare(data.current_password, req.user.password_hash))) {
    throw new HttpError(400, 'Current password is incorrect.', 'BAD_PASSWORD');
  }
  await query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1',
    [req.user.id, await bcrypt.hash(data.new_password, 10)]);
  res.json({ ok: true });
});

export default router;
