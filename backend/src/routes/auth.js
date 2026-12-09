const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const config = require('../config');
const { signToken, requireAuth } = require('../auth');
const { validateRegister, validateLogin } = require('../validate');

const router = express.Router();

// Hash palsu agar waktu respons login sama untuk email terdaftar maupun tidak
const DUMMY_HASH = bcrypt.hashSync('dummy-password-tidak-dipakai', 10);

router.post('/register', async (req, res, next) => {
  try {
    const { value, errors } = validateRegister(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Input tidak valid', details: errors });

    const hash = await bcrypt.hash(value.password, config.bcryptRounds);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, name, email, created_at`,
      [value.name, value.email, hash]
    );
    if (rows.length === 0) return res.status(409).json({ error: 'Email sudah terdaftar' });
    const user = rows[0];
    return res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { value, errors } = validateLogin(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Input tidak valid', details: errors });

    const { rows } = await pool.query(
      'SELECT id, name, email, password_hash FROM users WHERE email = $1',
      [value.email]
    );
    const user = rows[0];
    const ok = await bcrypt.compare(value.password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) return res.status(401).json({ error: 'Email atau password salah' });

    const { password_hash, ...safe } = user;
    return res.json({ token: signToken(safe), user: safe });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

// JWT bersifat stateless: logout hanya menghapus token di sisi klien.
// Token lama tetap sah sampai kedaluwarsa (lihat bagian keterbatasan di paper).
router.post('/logout', requireAuth, (req, res) => res.status(204).end());

module.exports = router;
