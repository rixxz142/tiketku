const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const config = require('./config');
const log = require('./logger');

const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.dbSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
  connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 30000,
});

// Tanpa handler ini, koneksi idle yang putus (DB restart) akan mematikan proses Node.
pool.on('error', (err) => log.error('pg pool error', { err: err.message }));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function migrate({ retries = 10, delayMs = 2000 } = {}) {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query(sql);
      log.info('migrasi skema selesai', { attempt });
      return;
    } catch (err) {
      log.warn('migrasi gagal, mencoba lagi', { attempt, err: err.message });
      if (attempt === retries) throw err;
      await sleep(delayMs);
    }
  }
}

/**
 * Menjalankan fn di dalam transaksi atas nama userId.
 * SET LOCAL ROLE tiketku_app + app.user_id membuat policy RLS aktif,
 * sehingga query hanya bisa menyentuh baris milik userId.
 */
async function withUser(userId, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE tiketku_app');
    await client.query("SELECT set_config('app.user_id', $1, true)", [String(userId)]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function ping(timeoutMs = 2000) {
  const started = Date.now();
  await Promise.race([
    pool.query('SELECT 1'),
    sleep(timeoutMs).then(() => {
      throw new Error('db ping timeout');
    }),
  ]);
  return Date.now() - started;
}

module.exports = { pool, migrate, withUser, ping };
