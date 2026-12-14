import { Router } from 'express';
import { query } from '../db.js';
import { HttpError } from '../lib/util.js';

const router = Router();

const PRODUCT_COLUMNS = `p.id, p.name, p.slug, p.description, p.specs, p.price, p.stock, p.installable,
  p.installation_fee, p.image_url, p.is_active, c.name AS category_name, c.slug AS category_slug`;

router.get('/categories', async (_req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.name, c.slug, count(p.id)::int AS product_count
       FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active
      GROUP BY c.id ORDER BY c.name`);
  res.json({ categories: rows });
});

router.get('/', async (req, res) => {
  const params = [];
  const where = ['p.is_active'];
  if (req.query.q) {
    params.push(`%${String(req.query.q).trim()}%`);
    where.push(`(p.name ILIKE $${params.length} OR p.description ILIKE $${params.length})`);
  }
  if (req.query.category) {
    params.push(String(req.query.category));
    where.push(`c.slug = $${params.length}`);
  }
  const sort = {
    price_asc: 'p.price ASC',
    price_desc: 'p.price DESC',
    name: 'p.name ASC',
  }[req.query.sort] || 'c.name ASC, p.name ASC';

  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM products p LEFT JOIN categories c ON c.id = p.category_id
      WHERE ${where.join(' AND ')} ORDER BY ${sort}`, params);
  res.json({ products: rows });
});

router.get('/:slug', async (req, res) => {
  const { rows: [product] } = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM products p LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.slug = $1 AND p.is_active`, [req.params.slug]);
  if (!product) throw new HttpError(404, 'Product not found.', 'NOT_FOUND');
  res.json({ product });
});

export default router;
