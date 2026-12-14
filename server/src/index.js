import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import paymentRoutes, { paystackWebhook } from './routes/payments.js';
import adminRoutes from './routes/admin.js';
import installerRoutes from './routes/installer.js';

const app = express();
app.use(cors({ origin: config.clientUrl }));

// Webhook needs the raw body for signature verification, so it is registered before express.json().
app.post('/api/payments/webhook/paystack', express.raw({ type: 'application/json' }), paystackWebhook);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/installer', installerRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: { message: 'Not found', code: 'NOT_FOUND' } }));

// In production, serve the built SolidJS client from the same server.
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: clientDist }));
}

// Errors (Express 5 forwards rejected promises here automatically)
app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: {
      message: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message,
      code: err.code || 'ERROR',
      fields: err.fields,
    },
  });
});

app.listen(config.port, () => {
  console.log(`Marky API listening on http://localhost:${config.port} (payments: ${config.paymentMode})`);
});
