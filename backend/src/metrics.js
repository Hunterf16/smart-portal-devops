const client = require('prom-client');

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status_class'],
  registers: [register],
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [register],
});

const loginFailures = new client.Counter({
  name: 'login_failures_total',
  help: 'Failed staff login attempts',
  registers: [register],
});

// Records every request. The route label uses the route pattern
// (e.g. /api/search/:nationalId), not the real URL, so labels stay few.
function middleware(req, res, next) {
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    const route = req.route ? (req.baseUrl || '') + req.route.path : 'unmatched';
    if (route === '/metrics') return;
    end({ method: req.method, route });
    httpRequests.inc({
      method: req.method,
      route,
      status_class: Math.floor(res.statusCode / 100) + 'xx',
    });
  });
  next();
}

async function handler(req, res) {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
}

module.exports = { middleware, handler, loginFailures };
