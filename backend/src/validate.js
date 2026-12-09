// Validasi input sederhana tanpa library. Setiap fungsi mengembalikan
// { value, errors }. errors kosong berarti input valid.

const CATEGORIES = ['internet', 'listrik', 'air', 'elektronik', 'kendaraan', 'hunian', 'lainnya'];
const PRIORITIES = ['rendah', 'sedang', 'tinggi'];
const STATUSES = ['baru', 'diproses', 'menunggu', 'selesai'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v) => (typeof v === 'string' ? v.trim() : '');

function validateRegister(body = {}) {
  const errors = {};
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (name.length < 2 || name.length > 80) errors.name = 'Nama 2-80 karakter';
  if (!EMAIL_RE.test(email) || email.length > 120) errors.email = 'Format email tidak valid';
  if (password.length < 8 || password.length > 72) errors.password = 'Password 8-72 karakter';
  return { value: { name, email, password }, errors };
}

function validateLogin(body = {}) {
  const errors = {};
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email) errors.email = 'Email wajib diisi';
  if (!password) errors.password = 'Password wajib diisi';
  return { value: { email, password }, errors };
}

function isValidDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * partial=true dipakai untuk PATCH: hanya field yang dikirim yang divalidasi.
 */
function validateTicket(body = {}, { partial = false } = {}) {
  const errors = {};
  const value = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  if (!partial || has('title')) {
    value.title = str(body.title);
    if (value.title.length < 3 || value.title.length > 120) errors.title = 'Judul 3-120 karakter';
  }
  if (!partial || has('provider')) {
    value.provider = str(body.provider);
    if (value.provider.length < 2 || value.provider.length > 80)
      errors.provider = 'Nama penyedia layanan 2-80 karakter';
  }
  if (!partial || has('ref_number')) {
    value.ref_number = str(body.ref_number);
    if (value.ref_number.length > 60) errors.ref_number = 'Nomor tiket maksimal 60 karakter';
  }
  if (!partial || has('category')) {
    value.category = str(body.category).toLowerCase();
    if (!CATEGORIES.includes(value.category)) errors.category = `Kategori harus salah satu: ${CATEGORIES.join(', ')}`;
  }
  if (!partial || has('priority')) {
    value.priority = str(body.priority).toLowerCase() || 'sedang';
    if (!PRIORITIES.includes(value.priority)) errors.priority = `Prioritas harus salah satu: ${PRIORITIES.join(', ')}`;
  }
  if (has('status')) {
    value.status = str(body.status).toLowerCase();
    if (!STATUSES.includes(value.status)) errors.status = `Status harus salah satu: ${STATUSES.join(', ')}`;
  }
  if (!partial || has('description')) {
    value.description = str(body.description);
    if (value.description.length > 2000) errors.description = 'Deskripsi maksimal 2000 karakter';
  }
  if (has('follow_up_date')) {
    const d = body.follow_up_date;
    if (d === null || d === '') value.follow_up_date = null;
    else if (typeof d === 'string' && isValidDate(d)) value.follow_up_date = d;
    else errors.follow_up_date = 'Tanggal follow-up harus berformat YYYY-MM-DD';
  }
  if (partial && Object.keys(value).length === 0) errors._ = 'Tidak ada field yang diubah';
  return { value, errors };
}

function validateQuery(query = {}) {
  const errors = {};
  const q = str(query.q).slice(0, 100);
  const status = str(query.status).toLowerCase();
  const category = str(query.category).toLowerCase();
  let limit = Number(query.limit || 50);
  let offset = Number(query.offset || 0);
  if (status && !STATUSES.includes(status)) errors.status = 'Status tidak dikenal';
  if (category && !CATEGORIES.includes(category)) errors.category = 'Kategori tidak dikenal';
  if (!Number.isInteger(limit) || limit < 1) limit = 50;
  if (!Number.isInteger(offset) || offset < 0) offset = 0;
  return { value: { q, status, category, limit: Math.min(limit, 100), offset }, errors };
}

// Escape karakter wildcard LIKE agar input "50%" dicari apa adanya.
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

module.exports = {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  validateRegister,
  validateLogin,
  validateTicket,
  validateQuery,
  escapeLike,
};
