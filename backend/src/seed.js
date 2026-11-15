// Creates the first staff user and a few FAKE customers. Run once after the first start.
const bcrypt = require('bcryptjs');
const pool = require('./db');

(async () => {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error('ADMIN_PASSWORD is not set');
  const hash = await bcrypt.hash(password, 10);
    await pool.query(
    `INSERT INTO users (username, password_hash, role) VALUES ($1,$2,'admin')
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash`, [username, hash]);

  const fake = [
    ['Ahmed Test One', '1000000001', '0500000001', 'Riyadh', 'Riyadh', 'Al Olaya', 'King Fahd Road'],
    ['Sara Test Two', '1000000002', '0500000002', 'Hail', 'Hail', 'Al Nuqrah', 'Prince Sultan Street'],
    ['Omar Test Three', '1000000003', '0500000003', 'Makkah', 'Jeddah', 'Al Rawdah', 'Palestine Street'],
    ['Lina Test Four', '1000000004', '0500000004', 'Eastern Province', 'Dammam', 'Al Faisaliyah', 'King Saud Street'],
    ['Khalid Test Five', '1000000005', '0500000005', 'Madinah', 'Madinah', 'Quba', 'Quba Road'],
  ];
  for (const r of fake) {
    await pool.query(
      `INSERT INTO customers (full_name, national_id, mobile, region, city, district, street)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (national_id) DO NOTHING`, r);
  }
  console.log('Seed done. Staff user: ' + username);
  await pool.end();
})().catch(e => { console.error(e); process.exit(1); });
