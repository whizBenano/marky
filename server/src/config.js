import 'dotenv/config';

const isProduction = process.env.NODE_ENV === 'production';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (isProduction) throw new Error('JWT_SECRET must be set in production');
  jwtSecret = 'marky-dev-secret-do-not-use-in-production';
  console.warn('[config] JWT_SECRET not set, using an insecure development secret.');
}

const paymentMode = process.env.PAYMENT_MODE || (process.env.PAYSTACK_SECRET_KEY ? 'paystack' : 'mock');
if (paymentMode === 'mock' && isProduction) {
  throw new Error('PAYMENT_MODE=mock is not allowed in production');
}
if (paymentMode === 'paystack' && !process.env.PAYSTACK_SECRET_KEY) {
  throw new Error('PAYMENT_MODE=paystack requires PAYSTACK_SECRET_KEY');
}

export const config = {
  isProduction,
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://localhost:5432/marky',
  jwtSecret,
  jwtExpiresIn: '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  paymentMode,
  paystackSecret: process.env.PAYSTACK_SECRET_KEY || '',
  currency: 'NGN',
};
