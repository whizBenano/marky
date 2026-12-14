import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError } from '../lib/util.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

/** Requires a valid Bearer token; loads the current user (so role/active changes apply immediately). */
export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Please log in to continue.', 'UNAUTHENTICATED');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again.', 'UNAUTHENTICATED');
  }
  const { rows: [user] } = await query('SELECT * FROM users WHERE id = $1', [payload.sub]);
  if (!user || !user.is_active) throw new HttpError(401, 'Account not available.', 'UNAUTHENTICATED');
  req.user = user;
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.role)) throw new HttpError(403, 'You do not have access to this.', 'FORBIDDEN');
  next();
};
