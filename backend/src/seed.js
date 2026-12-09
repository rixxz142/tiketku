// Mengisi database dengan data dummy dari data/dummy_data.json.
// Pemakaian: `npm run seed` (isi ulang akun demo) atau SEED_ON_START=true (isi hanya bila kosong).
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool, migrate } = require('./db');
const config = require('./config');
const log = require('./logger');

const data = require(path.join(__dirname, '..', 'data', 'dummy_data.json'));

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const u of data.users) {
      const hash = await bcrypt.hash(u.password, config.bcryptRounds);
      const { rows } = await client.query(
        `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash
         RETURNING id`,
        [u.name, u.email, hash]
      );
      const userId = rows[0].id;
      await client.query('DELETE FROM tickets WHERE user_id = $1', [userId]);
      for (const t of u.tickets) {
        await client.query(
          `INSERT INTO tickets (user_id, title, provider, ref_number, category, priority, status, description,
             follow_up_date, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now() - make_interval(days => $10), now() - make_interval(days => $10))`,
          [userId, t.title, t.provider, t.ref_number, t.category, t.priority, t.status, t.description, t.follow_up_date, t.days_ago]
        );
      }
      log.info('seed user', { email: u.email, tickets: u.tickets.length });
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function seedIfEmpty() {
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM users');
  if (rows[0].n === 0) await seed();
  else log.info('seed dilewati, tabel users sudah berisi', { users: rows[0].n });
}

if (require.main === module) {
  migrate()
    .then(seed)
    .then(() => {
      log.info('seed selesai');
      return pool.end();
    })
    .catch((err) => {
      log.error('seed gagal', { err: err.message });
      process.exit(1);
    });
}

module.exports = { seed, seedIfEmpty };
