const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');
const metrics = require('./metrics');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET is not set');

const REGIONS = ['Riyadh', 'Makkah', 'Madinah', 'Eastern Province', 'Asir', 'Qassim',
  'Tabuk', 'Hail', 'Jazan', 'Najran', 'Al Bahah', 'Al Jouf', 'Northern Borders'];

const app = express();
app.set('trust proxy', 1); // behind nginx
app.use(helmet());
app.use(metrics.middleware);
app.use(express.json({ limit: '10kb' }));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10,
  message: { error: 'Too many login attempts. Try again later.' } });
const registerLimiter = rateLimit({ windowMs: 60 * 1000, max: 20,
  message: { error: 'Too many requests. Slow down.' } });

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Login required.' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Scraped by Prometheus inside the Docker network. nginx does not proxy this path.
app.get('/metrics', metrics.handler);

app.post('/api/auth/login', loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    const { rows } = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    const user = rows[0];
    const ok = user && await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      metrics.loginFailures.inc();
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role },
      JWT_SECRET, { expiresIn: '8h' });
    res.json({ token, username: user.username, role: user.role });
  } catch (e) { next(e); }
});

// Public: customers can register themselves
app.post('/api/register', registerLimiter, async (req, res, next) => {
  try {
    const b = req.body || {};
    const f = {
      fullName: String(b.fullName || '').trim(),
      nationalId: String(b.nationalId || '').trim(),
      mobile: String(b.mobile || '').trim(),
      region: String(b.region || '').trim(),
      city: String(b.city || '').trim(),
      district: String(b.district || '').trim(),
      street: String(b.street || '').trim(),
    };
    if (f.fullName.length < 3 || f.fullName.length > 100) return res.status(400).json({ error: 'Invalid full name.' });
    if (!/^\d{10}$/.test(f.nationalId)) return res.status(400).json({ error: 'National ID must be 10 digits.' });
    if (!/^05\d{8}$/.test(f.mobile)) return res.status(400).json({ error: 'Mobile must look like 05XXXXXXXX.' });
    if (!REGIONS.includes(f.region)) return res.status(400).json({ error: 'Invalid region.' });
    for (const k of ['city', 'district', 'street']) {
      if (f[k].length < 2 || f[k].length > 100) return res.status(400).json({ error: 'Invalid ' + k + '.' });
    }
    const { rows } = await pool.query(
      `INSERT INTO customers (full_name, national_id, mobile, region, city, district, street)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [f.fullName, f.nationalId, f.mobile, f.region, f.city, f.district, f.street]);
    res.status(201).json({ USER_ID: rows[0].id });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'This National ID is already registered.' });
    next(e);
  }
});

// Staff only: search + audit
app.get('/api/search/:nationalId', auth, async (req, res, next) => {
  try {
    const id = req.params.nationalId;
    if (!/^\d{10}$/.test(id)) return res.status(400).json({ error: 'National ID must be 10 digits.' });
    const { rows } = await pool.query('SELECT * FROM customers WHERE national_id = $1', [id]);
    await pool.query(
      'INSERT INTO audit_log (user_id, action, national_id_searched, found) VALUES ($1,$2,$3,$4)',
      [req.user.id, 'search', id, rows.length > 0]);
    if (!rows.length) return res.status(404).json({ error: 'No record found for this National ID.' });
    const c = rows[0];
    res.json({ FULL_NAME: c.full_name, NATIONAL_ID: c.national_id, MOBILE_NUMBER: c.mobile,
      REGION: c.region, CITY: c.city, DISTRICT: c.district, STREET: c.street });
  } catch (e) { next(e); }
});

// Staff only: replaces the Power BI dashboard
app.get('/api/stats', auth, async (req, res, next) => {
  try {
    const total = await pool.query('SELECT COUNT(*)::int AS n FROM customers');
    const byRegion = await pool.query(
      'SELECT region, COUNT(*)::int AS count FROM customers GROUP BY region ORDER BY count DESC');
    res.json({ total: total.rows[0].n, byRegion: byRegion.rows });
  } catch (e) { next(e); }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error.' });
});

module.exports = app;
