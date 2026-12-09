// Unit test validasi dan perhitungan persentil. Tidak butuh database.
// Jalankan: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../src/validate');
const { percentile, routeKey } = require('../src/metrics');

test('register: input valid lolos', () => {
  const { errors, value } = v.validateRegister({ name: 'Rina', email: 'RINA@Mail.com ', password: 'rahasia123' });
  assert.deepEqual(errors, {});
  assert.equal(value.email, 'rina@mail.com');
});

test('register: email salah dan password pendek ditolak', () => {
  const { errors } = v.validateRegister({ name: 'R', email: 'bukan-email', password: '123' });
  assert.ok(errors.name && errors.email && errors.password);
});

test('tiket: judul kosong dan kategori asing ditolak', () => {
  const { errors } = v.validateTicket({ title: '  ', provider: 'PLN', category: 'pizza' });
  assert.ok(errors.title);
  assert.ok(errors.category);
});

test('tiket: input lengkap lolos dan prioritas default sedang', () => {
  const { errors, value } = v.validateTicket({ title: 'Internet mati', provider: 'IndiHome', category: 'internet' });
  assert.deepEqual(errors, {});
  assert.equal(value.priority, 'sedang');
});

test('tiket PATCH: status di luar daftar ditolak', () => {
  const { errors } = v.validateTicket({ status: 'hilang' }, { partial: true });
  assert.ok(errors.status);
});

test('tiket PATCH: body kosong ditolak', () => {
  const { errors } = v.validateTicket({}, { partial: true });
  assert.ok(errors._);
});

test('tiket: tanggal 2026-02-30 ditolak', () => {
  const { errors } = v.validateTicket({ follow_up_date: '2026-02-30' }, { partial: true });
  assert.ok(errors.follow_up_date);
});

test('query: limit dibatasi 100 dan status asing ditolak', () => {
  assert.equal(v.validateQuery({ limit: '5000' }).value.limit, 100);
  assert.ok(v.validateQuery({ status: 'x' }).errors.status);
});

test('escapeLike: wildcard di-escape', () => {
  assert.equal(v.escapeLike('50%_a'), '50\\%\\_a');
});

test('percentile nearest-rank', () => {
  const s = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(percentile(s, 50), 50);
  assert.equal(percentile(s, 95), 95);
  assert.equal(percentile([], 95), 0);
});

test('routeKey: ID dan query dinormalisasi', () => {
  assert.equal(routeKey('/api/tickets/17?x=1'), '/api/tickets/:id');
  assert.equal(routeKey('/api/tickets/'), '/api/tickets');
  assert.equal(routeKey('/assets/index.js'), '(file statis)');
});
