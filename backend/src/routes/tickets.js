const express = require('express');
const { withUser } = require('../db');
const { requireAuth } = require('../auth');
const { validateTicket, validateQuery, escapeLike } = require('../validate');

const router = express.Router();
router.use(requireAuth);

const COLUMNS = `id, title, provider, ref_number, category, priority, status, description,
  to_char(follow_up_date, 'YYYY-MM-DD') AS follow_up_date, created_at, updated_at`;

function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 && id < 2147483647 ? id : null;
}

const bad = (res, errors) => res.status(400).json({ error: 'Input tidak valid', details: errors });

// GET /api/tickets?q=&status=&category=&limit=&offset=
// Isolasi dua lapis: WHERE user_id = $1 di aplikasi + policy RLS di database.
router.get('/', async (req, res, next) => {
  try {
    const { value, errors } = validateQuery(req.query);
    if (Object.keys(errors).length) return bad(res, errors);

    const params = [req.user.id];
    const where = ['user_id = $1'];
    if (value.q) {
      params.push(`%${escapeLike(value.q)}%`);
      const p = `$${params.length}`;
      where.push(`(title ILIKE ${p} OR provider ILIKE ${p} OR ref_number ILIKE ${p} OR description ILIKE ${p})`);
    }
    if (value.status) {
      params.push(value.status);
      where.push(`status = $${params.length}`);
    }
    if (value.category) {
      params.push(value.category);
      where.push(`category = $${params.length}`);
    }
    params.push(value.limit, value.offset);

    const data = await withUser(req.user.id, async (c) => {
      const list = await c.query(
        `SELECT ${COLUMNS}, count(*) OVER() AS total FROM tickets
         WHERE ${where.join(' AND ')}
         ORDER BY created_at DESC, id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      const summary = await c.query(
        'SELECT status, count(*)::int AS n FROM tickets WHERE user_id = $1 GROUP BY status',
        [req.user.id]
      );
      return { list: list.rows, summary: summary.rows };
    });

    const total = data.list.length ? Number(data.list[0].total) : 0;
    const items = data.list.map(({ total: _t, ...t }) => t);
    const counts = { baru: 0, diproses: 0, menunggu: 0, selesai: 0 };
    for (const s of data.summary) counts[s.status] = s.n;
    return res.json({ items, total, limit: value.limit, offset: value.offset, counts });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return bad(res, { id: 'ID tidak valid' });
    const rows = await withUser(req.user.id, (c) =>
      c.query(`SELECT ${COLUMNS} FROM tickets WHERE id = $1 AND user_id = $2`, [id, req.user.id]).then((r) => r.rows)
    );
    if (!rows.length) return res.status(404).json({ error: 'Tiket tidak ditemukan' });
    return res.json(rows[0]);
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { value, errors } = validateTicket(req.body);
    if (Object.keys(errors).length) return bad(res, errors);
    const rows = await withUser(req.user.id, (c) =>
      c
        .query(
          `INSERT INTO tickets (user_id, title, provider, ref_number, category, priority, status, description, follow_up_date)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING ${COLUMNS}`,
          [
            req.user.id,
            value.title,
            value.provider,
            value.ref_number,
            value.category,
            value.priority,
            value.status || 'baru',
            value.description,
            value.follow_up_date || null,
          ]
        )
        .then((r) => r.rows)
    );
    return res.status(201).json(rows[0]);
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return bad(res, { id: 'ID tidak valid' });
    const { value, errors } = validateTicket(req.body, { partial: true });
    if (Object.keys(errors).length) return bad(res, errors);

    const keys = Object.keys(value);
    const sets = keys.map((k, i) => `${k} = $${i + 3}`);
    const rows = await withUser(req.user.id, (c) =>
      c
        .query(
          `UPDATE tickets SET ${sets.join(', ')}, updated_at = now()
           WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
          [id, req.user.id, ...keys.map((k) => value[k])]
        )
        .then((r) => r.rows)
    );
    if (!rows.length) return res.status(404).json({ error: 'Tiket tidak ditemukan' });
    return res.json(rows[0]);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return bad(res, { id: 'ID tidak valid' });
    const count = await withUser(req.user.id, (c) =>
      c.query('DELETE FROM tickets WHERE id = $1 AND user_id = $2', [id, req.user.id]).then((r) => r.rowCount)
    );
    if (!count) return res.status(404).json({ error: 'Tiket tidak ditemukan' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
