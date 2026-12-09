const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('./config');
const log = require('./logger');
const metrics = require('./metrics');
const db = require('./db');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(metrics.middleware);
  app.use(express.json({ limit: '20kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Healthcheck: 200 bila API dan database hidup, 503 bila database tidak bisa dihubungi.
  const health = async (req, res) => {
    const base = { service: 'tiketku-api', uptime_s: Math.round(process.uptime()), time: new Date().toISOString() };
    try {
      const dbMs = await db.ping();
      res.json({ status: 'ok', db: 'up', db_latency_ms: dbMs, ...base });
    } catch (err) {
      const reason = err.message || err.code || (err.errors && err.errors[0] && err.errors[0].code) || 'unknown';
      log.error('healthcheck: database tidak bisa dihubungi', { err: reason });
      res.status(503).json({ status: 'degraded', db: 'down', error: reason, ...base });
    }
  };
  app.get('/health', health);
  app.get('/api/health', health);
  app.get('/api/metrics', (req, res) => res.json(metrics.snapshot()));

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/tickets', require('./routes/tickets'));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan' }));

  // Mode satu-service (Railway): backend ikut menyajikan hasil build React.
  if (config.staticDir && fs.existsSync(config.staticDir)) {
    app.use(express.static(config.staticDir, { maxAge: '1h', index: false }));
    app.get('*', (req, res) => res.sendFile(path.join(config.staticDir, 'index.html')));
  }

  // JSON rusak dari klien
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Body JSON tidak valid' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Body terlalu besar' });
    return next(err);
  });

  // Error tak terduga: log detail di server, kirim pesan umum ke klien
  app.use((err, req, res, next) => {
    const code = err.code || (err.errors && err.errors[0] && err.errors[0].code);
    log.error('unhandled error', { reqId: req.id, err: err.message || code, code, stack: err.stack });
    const dbDown = ['ECONNREFUSED', 'ENOTFOUND', '57P01', '57P03'].includes(code) || /timeout|terminat|connect/i.test(err.message || '');
    res.status(dbDown ? 503 : 500).json({
      error: dbDown ? 'Database sedang tidak tersedia, coba lagi sebentar.' : 'Terjadi kesalahan di server',
      reqId: req.id,
    });
  });

  return app;
}

module.exports = { createApp };
