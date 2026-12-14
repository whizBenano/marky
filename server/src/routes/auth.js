import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { HttpError, validate, addressRules, publicUser } from '../lib/util.js';
import { signToken, requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/signup', async (req, res) => {
  const data = validate(req.body, {
    full_name: { required: true, max: 120 },
    email: { required: true, type: 'email' },
    phone: { required: true, min: 7, max: 20 },
    password: { required: true, min: 8, max: 100 },
    ...addressRules,
  });
  const hash = await bcrypt.hash(data.password, 10);
  try {
    const { rows: [user] } = await query(
      `INSERT INTO users (full_name, email, phone, password_hash, address_line, city, state, landmark, address_updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now()) RETURNING *`,
      [data.full_name, data.email, data.phone, hash, data.address_line, data.city, data.state, data.landmark]
    );
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
    throw err;
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = validate(req.body, {
    email: { required: true, type: 'email' },
    password: { required: true },
  });
  const { rows: [user] } = await query('SELECT * FROM users WHERE lower(email) = $1', [email]);
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) throw new HttpError(401, 'Incorrect email or password.', 'BAD_CREDENTIALS');
  if (!user.is_active) throw new HttpError(403, 'This account has been deactivated.', 'INACTIVE');
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

export default router;
