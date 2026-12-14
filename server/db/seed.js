import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';
import { slugify } from '../src/lib/util.js';

// Prices are in naira here and converted to kobo on insert.
// They are placeholders: adjust them in the admin panel.
const catalog = [
  ['Security Cameras', [
    ['360 Panoramic HD Camera', 'Full 360° fisheye coverage in HD with night vision and motion alerts. Ideal for shops, halls and open-plan offices.', 45000, 25, true, 10000, ['1080p HD', '360° fisheye lens', 'Night vision up to 10m', 'Two-way audio', 'MicroSD up to 128GB']],
    ['AI Smart Camera 168 (Tuya)', 'Tuya-compatible AI smart camera with human detection, works with the Tuya / Smart Life app.', 28000, 40, true, 7500, ['Tuya / Smart Life app', 'AI human detection', 'Pan & tilt', 'Wi-Fi 2.4GHz']],
    ['AI Smart IP Camera Small 9027', 'Compact indoor IP camera with AI motion tracking. Discreet size for homes and small offices.', 22000, 40, true, 5000, ['Compact body', 'AI motion tracking', 'Wi-Fi', 'Cloud & SD storage']],
    ['AHD Wireless Spy Camera', 'Miniature wireless camera for covert monitoring with live view on your phone.', 18000, 30, false, 0, ['Mini form factor', 'Wireless live view', 'Rechargeable battery', 'Motion recording']],
  ]],
  ['Solar & 4G Cameras', [
    ['AI Solar Camera 4G', 'Off-grid 4G camera with built-in solar panel and battery. No Wi-Fi or mains power needed.', 95000, 15, true, 15000, ['4G LTE SIM', 'Solar panel + battery', 'AI human detection', 'Colour night vision']],
    ['AOV AI Solar Camera', 'Always-On-Video solar camera that records continuously at low power.', 110000, 12, true, 15000, ['AOV continuous recording', 'Solar powered', 'AI detection', 'IP66 weatherproof']],
    ['AOV Smart Camera Double Lens', 'Dual-lens AOV camera: wide view plus zoom view on a single unit.', 125000, 10, true, 15000, ['Dual lens', 'AOV recording', 'Pan & tilt', 'Two-way audio']],
    ['AOV Smart Camera Triple Lens', 'Triple-lens AOV camera for maximum coverage of compounds and car parks.', 155000, 8, true, 20000, ['Triple lens', 'AOV recording', 'Auto tracking', 'IP66 weatherproof']],
  ]],
  ['Car Cameras', [
    ['4G Car Dashboard Camera', 'Front and rear dashcam with 4G live view, GPS tracking and parking surveillance.', 85000, 20, true, 10000, ['4G live view', 'GPS tracking', 'Front + rear cameras', 'Parking mode']],
  ]],
  ['Recorders', [
    ['AHD HK Vision AVR', 'AHD recorder for analog HD camera systems. Supports multiple channels and remote mobile viewing.', 65000, 15, true, 10000, ['AHD / analog HD', '8 channels', 'HDD bay', 'Remote mobile view']],
  ]],
  ['Networking', [
    ['Access Point (Wireless LAN)', 'Ceiling-mount wireless access point for strong, wide Wi-Fi coverage.', 38000, 25, true, 8000, ['Dual band', 'PoE powered', 'Ceiling mount', 'Up to 100 clients']],
    ['Airtel Router (Small)', 'Pocket 4G router. Insert a SIM and share internet with your devices.', 20000, 50, false, 0, ['4G LTE', 'Portable', 'Up to 10 devices', 'Rechargeable battery']],
  ]],
  ['Power', [
    ['Adaptor (12V 2A)', 'Regulated 12V 2A power adaptor for CCTV cameras and routers.', 3500, 200, false, 0, ['12V DC output', '2A', 'Short-circuit protection']],
    ['Blue Gate Solar Hybrid Inverter', 'Hybrid solar inverter with built-in MPPT charge controller for homes and offices.', 650000, 6, true, 50000, ['Pure sine wave', 'Built-in MPPT', 'Grid + solar + battery', 'LCD display']],
  ]],
  ['Audio', [
    ['Arylic 130+ Amplifier (Wireless Streaming)', 'Wireless streaming amplifier with Wi-Fi, Bluetooth and multi-room audio.', 180000, 10, true, 15000, ['Wi-Fi & Bluetooth streaming', 'Multi-room', 'App control', 'High power output']],
  ]],
  ['Accessories', [
    ['MicroSD Card 64GB', 'High-endurance microSD card for continuous camera recording.', 7000, 150, false, 0, ['64GB', 'High endurance', 'Class 10 / U3']],
    ['CCTV Cable (Coaxial + Power, 100m)', '100m roll of combined coaxial video and power cable for AHD cameras.', 25000, 40, false, 0, ['100m roll', 'RG59 + power', 'Indoor / outdoor']],
  ]],
];

const client = await pool.connect();
try {
  await client.query('BEGIN');

  for (const [categoryName, products] of catalog) {
    const { rows: [cat] } = await client.query(
      `INSERT INTO categories (name, slug) VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [categoryName, slugify(categoryName)]
    );
    for (const [name, description, price, stock, installable, fee, specs] of products) {
      await client.query(
        `INSERT INTO products (category_id, name, slug, description, specs, price, stock, installable, installation_fee)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (slug) DO NOTHING`,
        [cat.id, name, slugify(name), description, JSON.stringify(specs), price * 100, stock, installable, fee * 100]
      );
    }
  }

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@marky.local';
  const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
  if (process.env.NODE_ENV === 'production' && (!process.env.ADMIN_PASSWORD || adminPassword === 'ChangeMe123!')) {
    throw new Error('Set a strong ADMIN_PASSWORD (not the default) before seeding in production.');
  }
  const { rowCount } = await client.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     SELECT 'Marky Admin', $1, '0000000000', $2, 'admin'
     WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = lower($1))`,
    [adminEmail, await bcrypt.hash(adminPassword, 10)]
  );

  await client.query('COMMIT');
  console.log('Seeded catalog.');
  if (rowCount) console.log(`Created admin account: ${adminEmail} / ${adminPassword}  (change this password!)`);
} catch (err) {
  await client.query('ROLLBACK');
  console.error('Seed failed:', err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}