// Monitoring ringan di memori: menghitung request, error, dan latensi per rute.
// Setiap rute menyimpan 1000 sampel terakhir (ring buffer) untuk menghitung p50/p95.
const log = require('./logger');

const WINDOW = 1000;
const startedAt = Date.now();
const routes = new Map();
const totals = { requests: 0, status2xx: 0, status4xx: 0, status5xx: 0 };

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  // metode nearest-rank
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

function record(key, ms, status) {
  totals.requests++;
  if (status >= 500) totals.status5xx++;
  else if (status >= 400) totals.status4xx++;
  else totals.status2xx++;

  let r = routes.get(key);
  if (!r) {
    r = { count: 0, errors: 0, samples: [], idx: 0 };
    routes.set(key, r);
  }
  r.count++;
  if (status >= 500) r.errors++;
  if (r.samples.length < WINDOW) r.samples.push(ms);
  else {
    r.samples[r.idx] = ms;
    r.idx = (r.idx + 1) % WINDOW;
  }
}

// Normalisasi URL menjadi pola rute: /api/tickets/17?x=1 -> /api/tickets/:id.
// Dihitung dari URL (bukan req.route) karena req.route sudah di-reset saat error handler berjalan.
function routeKey(url) {
  const p = url.split('?')[0].replace(/\/+$/, '') || '/';
  if (!p.startsWith('/api') && p !== '/health') return '(file statis)';
  return p.replace(/\/\d+(?=\/|$)/g, '/:id');
}

let reqSeq = 0;
function middleware(req, res, next) {
  const start = process.hrtime.bigint();
  req.id = `${Date.now().toString(36)}-${(++reqSeq).toString(36)}`;
  res.setHeader('X-Request-Id', req.id);
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const key = `${req.method} ${routeKey(req.originalUrl)}`;
    record(key, ms, res.statusCode);
    const fields = {
      reqId: req.id,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: Math.round(ms * 10) / 10,
      userId: req.user ? req.user.id : undefined,
    };
    if (res.statusCode >= 500) log.error('request', fields);
    else if (res.statusCode >= 400) log.warn('request', fields);
    else log.info('request', fields);
  });
  next();
}

function snapshot() {
  const out = {};
  for (const [key, r] of routes) {
    const sorted = [...r.samples].sort((a, b) => a - b);
    out[key] = {
      count: r.count,
      errors_5xx: r.errors,
      p50_ms: +percentile(sorted, 50).toFixed(2),
      p95_ms: +percentile(sorted, 95).toFixed(2),
      max_ms: +(sorted[sorted.length - 1] || 0).toFixed(2),
    };
  }
  return {
    uptime_s: Math.round((Date.now() - startedAt) / 1000),
    totals: { ...totals },
    error_rate_5xx: totals.requests ? +(totals.status5xx / totals.requests).toFixed(4) : 0,
    routes: out,
    memory_mb: +(process.memoryUsage().rss / 1024 / 1024).toFixed(1),
  };
}

module.exports = { middleware, snapshot, percentile, routeKey };
