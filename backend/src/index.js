const config = require('./config');
const log = require('./logger');
const db = require('./db');
const { createApp } = require('./app');
const { seedIfEmpty } = require('./seed');

async function main() {
  await db.migrate();
  if (config.seedOnStart) await seedIfEmpty();

  const app = createApp();
  const server = app.listen(config.port, '0.0.0.0', () => {
    log.info('TiketKu API berjalan', { port: config.port, staticDir: config.staticDir || null });
  });

  const shutdown = (signal) => {
    log.info('menerima sinyal, mematikan server', { signal });
    server.close(() => db.pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  log.error('gagal start', { err: err.message });
  process.exit(1);
});
