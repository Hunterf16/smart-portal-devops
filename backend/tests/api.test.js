process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const pool = require('../src/db');

const STAFF_USER = 'ci_test_staff';
const STAFF_PASS = 'TestPass123';
const EXISTING_ID = '9000000001';   // customer created by the tests
const MISSING_ID = '9000000099';    // never created

const customer = {
  fullName: 'Test Customer',
  nationalId: EXISTING_ID,
  mobile: '0500000000',
  region: 'Riyadh',
  city: 'Riyadh',
  district: 'Al Olaya',
  street: 'King Fahd Road',
};

let token;
let staffId;

async function cleanup() {
  await pool.query('DELETE FROM audit_log WHERE user_id IN (SELECT id FROM users WHERE username = $1)', [STAFF_USER]);
  await pool.query('DELETE FROM users WHERE username = $1', [STAFF_USER]);
  await pool.query("DELETE FROM customers WHERE national_id LIKE '90000000%'");
}

beforeAll(async () => {
  await cleanup();
  const hash = await bcrypt.hash(STAFF_PASS, 4);
  const { rows } = await pool.query(
    "INSERT INTO users (username, password_hash, role) VALUES ($1,$2,'staff') RETURNING id",
    [STAFF_USER, hash]);
  staffId = rows[0].id;
  const res = await request(app).post('/api/auth/login')
    .send({ username: STAFF_USER, password: STAFF_PASS });
  token = res.body.token;
});

afterAll(async () => {
  await cleanup();
  await pool.end();
});

describe('Health', () => {
  test('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('Register', () => {
  test('registers a valid customer', async () => {
    const res = await request(app).post('/api/register').send(customer);
    expect(res.status).toBe(201);
    expect(res.body.USER_ID).toBeDefined();
  });

  test('rejects a duplicate National ID with 409', async () => {
    const res = await request(app).post('/api/register').send(customer);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already registered/i);
  });

  test('rejects a National ID that is not 10 digits', async () => {
    const res = await request(app).post('/api/register')
      .send({ ...customer, nationalId: '12345' });
    expect(res.status).toBe(400);
  });

  test('rejects a mobile number that does not start with 05', async () => {
    const res = await request(app).post('/api/register')
      .send({ ...customer, nationalId: '9000000002', mobile: '0400000000' });
    expect(res.status).toBe(400);
  });

  test('rejects an unknown region', async () => {
    const res = await request(app).post('/api/register')
      .send({ ...customer, nationalId: '9000000003', region: 'Atlantis' });
    expect(res.status).toBe(400);
  });

  test('rejects a request with missing fields', async () => {
    const res = await request(app).post('/api/register').send({ nationalId: '9000000004' });
    expect(res.status).toBe(400);
  });
});

describe('Login', () => {
  test('returns a token for correct credentials', async () => {
    const res = await request(app).post('/api/auth/login')
      .send({ username: STAFF_USER, password: STAFF_PASS });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.role).toBe('staff');
  });

  test('rejects a wrong password', async () => {
    const res = await request(app).post('/api/auth/login')
      .send({ username: STAFF_USER, password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  test('rejects an unknown user', async () => {
    const res = await request(app).post('/api/auth/login')
      .send({ username: 'nobody', password: 'whatever' });
    expect(res.status).toBe(401);
  });
});

describe('Search', () => {
  test('is blocked without a token', async () => {
    const res = await request(app).get('/api/search/' + EXISTING_ID);
    expect(res.status).toBe(401);
  });

  test('is blocked with an invalid token', async () => {
    const res = await request(app).get('/api/search/' + EXISTING_ID)
      .set('Authorization', 'Bearer not.a.real.token');
    expect(res.status).toBe(401);
  });

  test('rejects a malformed National ID', async () => {
    const res = await request(app).get('/api/search/abc')
      .set('Authorization', 'Bearer ' + token);
    expect(res.status).toBe(400);
  });

  test('returns 404 for a National ID that is not registered', async () => {
    const res = await request(app).get('/api/search/' + MISSING_ID)
      .set('Authorization', 'Bearer ' + token);
    expect(res.status).toBe(404);
  });

  test('returns the customer record for a registered National ID', async () => {
    const res = await request(app).get('/api/search/' + EXISTING_ID)
      .set('Authorization', 'Bearer ' + token);
    expect(res.status).toBe(200);
    expect(res.body.FULL_NAME).toBe('Test Customer');
    expect(res.body.NATIONAL_ID).toBe(EXISTING_ID);
    expect(res.body.REGION).toBe('Riyadh');
  });

  test('writes every search to the audit log', async () => {
    const { rows } = await pool.query(
      'SELECT national_id_searched, found FROM audit_log WHERE user_id = $1 ORDER BY id', [staffId]);
    const searched = rows.map(r => r.national_id_searched);
    expect(searched).toContain(EXISTING_ID);
    expect(searched).toContain(MISSING_ID);
    expect(rows.find(r => r.national_id_searched === EXISTING_ID).found).toBe(true);
    expect(rows.find(r => r.national_id_searched === MISSING_ID).found).toBe(false);
  });
});

describe('Stats', () => {
  test('is blocked without a token', async () => {
    const res = await request(app).get('/api/stats');
    expect(res.status).toBe(401);
  });

  test('returns totals for a logged-in user', async () => {
    const res = await request(app).get('/api/stats')
      .set('Authorization', 'Bearer ' + token);
    expect(res.status).toBe(200);
    expect(typeof res.body.total).toBe('number');
    expect(Array.isArray(res.body.byRegion)).toBe(true);
  });
});

describe('Metrics', () => {
  test('GET /metrics exposes Prometheus metrics', async () => {
    await request(app).get('/health');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('http_requests_total');
    expect(res.text).toContain('http_request_duration_seconds');
    expect(res.text).toContain('process_cpu_user_seconds_total');
  });

  test('failed logins are counted', async () => {
    await request(app).post('/api/auth/login')
      .send({ username: STAFF_USER, password: 'wrong-password' });
    const res = await request(app).get('/metrics');
    const line = res.text.split('\n').find(l => l.startsWith('login_failures_total'));
    expect(Number(line.split(' ')[1])).toBeGreaterThanOrEqual(1);
  });
});
