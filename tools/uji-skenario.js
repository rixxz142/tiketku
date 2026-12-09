// Skenario uji fungsional TiketKu terhadap server yang sedang berjalan.
//   BASE_URL=http://localhost:3000 node uji-skenario.js
//   BASE_URL=https://<app>.up.railway.app node uji-skenario.js
// Opsional DATABASE_URL=... untuk uji RLS langsung di database.
// Hasil: docs/hasil-uji/hasil-skenario.json dan .md
const { BASE_URL, call, save } = require('./lib');

const results = [];
function record(id, group, scenario, expected, actual, pass, evidence = {}) {
  results.push({ id, group, scenario, expected, actual, pass, evidence });
  console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${id}  ${scenario}\n        -> ${actual}`);
}

const stamp = Date.now().toString(36);
const A = { name: 'Uji Pengguna A', email: `uji-a-${stamp}@tiketku.test`, password: 'PasswordUjiA#1' };
const B = { name: 'Uji Pengguna B', email: `uji-b-${stamp}@tiketku.test`, password: 'PasswordUjiB#2' };

async function main() {
  console.log(`Target: ${BASE_URL}\n`);

  // ---------- Persistensi: buat data, keluar, masuk lagi ----------
  const regA = await call('POST', '/api/auth/register', { body: A });
  const regB = await call('POST', '/api/auth/register', { body: B });
  if (regA.status !== 201 || regB.status !== 201) throw new Error('registrasi akun uji gagal');
  let tokenA = regA.body.token;
  const tokenB = regB.body.token;

  const created = await call('POST', '/api/tickets', {
    token: tokenA,
    body: { title: 'Internet mati sejak pagi', provider: 'IndiHome', ref_number: 'IN-UJI-7781', category: 'internet', priority: 'tinggi', description: 'Lampu LOS merah' },
  });
  const ticketA = created.body;
  await call('POST', '/api/tickets', { token: tokenA, body: { title: 'Token listrik belum masuk', provider: 'PLN Mobile', category: 'listrik', ref_number: 'PLN-UJI-01' } });
  await call('POST', '/api/tickets', { token: tokenA, body: { title: 'Servis rem motor', provider: 'Bengkel Jaya', category: 'kendaraan', description: 'Bunyi saat mengerem' } });
  await call('POST', '/api/tickets', { token: tokenA, body: { title: 'Kuota terpotong dua kali', provider: 'Operator Seluler', category: 'internet', description: 'Paket internet bulanan ditagih ganda' } });
  await call('POST', '/api/tickets', { token: tokenB, body: { title: 'Wi-Fi kos putus tiap malam', provider: 'Pemilik Kos', category: 'internet' } });
  await call('POST', '/api/tickets', { token: tokenB, body: { title: 'Pipa kamar mandi bocor', provider: 'Pemilik Kos', category: 'hunian' } });

  const logout = await call('POST', '/api/auth/logout', { token: tokenA });
  const oldTokenA = tokenA;
  tokenA = null; // klien menghapus token
  const relogin = await call('POST', '/api/auth/login', { body: { email: A.email, password: A.password } });
  tokenA = relogin.body.token;
  const afterRelogin = await call('GET', `/api/tickets/${ticketA.id}`, { token: tokenA });
  record(
    'P1', 'Persistensi',
    'Buat tiket, keluar, lalu masuk lagi',
    'Tiket yang sama muncul kembali (HTTP 200, judul sama)',
    `POST ${created.status}, logout ${logout.status}, login ulang ${relogin.status}, GET tiket ${afterRelogin.status}, judul "${afterRelogin.body?.title}"`,
    created.status === 201 && logout.status === 204 && relogin.status === 200 && afterRelogin.status === 200 && afterRelogin.body.title === ticketA.title,
    { ticket_id: ticketA.id }
  );

  // ---------- Pencarian ----------
  const s1 = await call('GET', '/api/tickets?q=indihome', { token: tokenA });
  record('C1', 'Pencarian', 'Cari "indihome" (huruf kecil) di akun A',
    '1 tiket: "Internet mati sejak pagi"',
    `HTTP ${s1.status}, ${s1.body.total} tiket: ${s1.body.items.map((t) => `"${t.title}"`).join(', ')}`,
    s1.status === 200 && s1.body.total === 1 && s1.body.items[0].id === ticketA.id, { ms: +s1.ms.toFixed(1) });

  const s2 = await call('GET', '/api/tickets?q=PLN-UJI', { token: tokenA });
  record('C2', 'Pencarian', 'Cari sebagian nomor tiket penyedia "PLN-UJI"',
    '1 tiket: "Token listrik belum masuk"',
    `HTTP ${s2.status}, ${s2.body.total} tiket: ${s2.body.items.map((t) => `"${t.title}"`).join(', ')}`,
    s2.status === 200 && s2.body.total === 1 && s2.body.items[0].title === 'Token listrik belum masuk');

  const s3 = await call('GET', '/api/tickets?q=internet', { token: tokenA });
  record('C3', 'Pencarian', 'Cari "internet" di akun A (cocok di judul dan catatan)',
    '2 tiket milik A (1 cocok di judul, 1 di catatan); tiket internet milik B tidak ikut',
    `HTTP ${s3.status}, ${s3.body.total} tiket: ${s3.body.items.map((t) => `"${t.title}"`).join(', ')}`,
    s3.status === 200 && s3.body.total === 2 && s3.body.items.every((t) => !t.title.includes('Wi-Fi')));

  const s4 = await call('GET', '/api/tickets?q=xyz-tidak-ada', { token: tokenA });
  record('C4', 'Pencarian', 'Cari kata yang tidak ada',
    '0 tiket, HTTP 200 (bukan error)',
    `HTTP ${s4.status}, ${s4.body.total} tiket`, s4.status === 200 && s4.body.total === 0);

  const s5 = await call('GET', '/api/tickets?q=%25', { token: tokenA });
  record('C5', 'Pencarian', 'Cari karakter wildcard "%"',
    '0 tiket (karakter % di-escape, tidak mencocokkan semua baris)',
    `HTTP ${s5.status}, ${s5.body.total} tiket`, s5.status === 200 && s5.body.total === 0);

  const s6 = await call('GET', '/api/tickets?status=baru&q=pln', { token: tokenA });
  record('C6', 'Pencarian', 'Gabungan kata kunci "pln" + filter status "baru"',
    '1 tiket',
    `HTTP ${s6.status}, ${s6.body.total} tiket`, s6.status === 200 && s6.body.total === 1);

  // ---------- Akses dua akun ----------
  const listB = await call('GET', '/api/tickets', { token: tokenB });
  const leak = listB.body.items.some((t) => t.id === ticketA.id);
  record('D1', 'Akses dua akun', 'Akun B membuka daftar tiket',
    'Hanya 2 tiket milik B, tiket A tidak terlihat',
    `HTTP ${listB.status}, ${listB.body.total} tiket, tiket A ${leak ? 'TERLIHAT' : 'tidak terlihat'}`,
    listB.status === 200 && listB.body.total === 2 && !leak);

  const sB = await call('GET', '/api/tickets?q=indihome', { token: tokenB });
  record('D2', 'Akses dua akun', 'Akun B mencari "indihome" (kata yang hanya ada di tiket A)',
    '0 tiket', `HTTP ${sB.status}, ${sB.body.total} tiket`, sB.status === 200 && sB.body.total === 0);

  const gB = await call('GET', `/api/tickets/${ticketA.id}`, { token: tokenB });
  const pB = await call('PATCH', `/api/tickets/${ticketA.id}`, { token: tokenB, body: { status: 'selesai' } });
  const dB = await call('DELETE', `/api/tickets/${ticketA.id}`, { token: tokenB });
  const stillA = await call('GET', `/api/tickets/${ticketA.id}`, { token: tokenA });
  record('D3', 'Akses dua akun', `Akun B membaca, mengubah, dan menghapus tiket A lewat ID (${ticketA.id})`,
    'Ketiganya 404; tiket A tetap utuh dengan status awal',
    `GET ${gB.status}, PATCH ${pB.status}, DELETE ${dB.status}; tiket A masih ada (HTTP ${stillA.status}, status "${stillA.body?.status}")`,
    gB.status === 404 && pB.status === 404 && dB.status === 404 && stillA.status === 200 && stillA.body.status === 'baru');

  const noTok = await call('GET', '/api/tickets');
  const fake = await call('GET', '/api/tickets', { token: oldTokenA.slice(0, -4) + 'abcd' });
  record('D4', 'Akses dua akun', 'Akses tanpa token dan dengan token yang dipalsukan',
    'Keduanya 401', `tanpa token ${noTok.status}, token palsu ${fake.status}`, noTok.status === 401 && fake.status === 401);

  // ---------- Validasi input ----------
  const bad = await call('POST', '/api/tickets', { token: tokenA, body: { title: '', provider: 'X', category: 'pizza' } });
  record('V1', 'Validasi', 'Kirim tiket dengan judul kosong dan kategori tidak dikenal',
    'HTTP 400 dengan pesan per field, tidak ada baris baru',
    `HTTP ${bad.status}, field bermasalah: ${Object.keys(bad.body.details || {}).join(', ')}`,
    bad.status === 400 && bad.body.details.title && bad.body.details.category);

  const badJson = await call('POST', '/api/tickets', { token: tokenA, body: '{judul:', raw: true });
  record('V2', 'Validasi', 'Kirim body JSON rusak', 'HTTP 400', `HTTP ${badJson.status}`, badJson.status === 400);

  // ---------- Monitoring ----------
  const h = await call('GET', '/health');
  record('M1', 'Monitoring', 'GET /health saat semua layanan hidup',
    'HTTP 200, status "ok", db "up"',
    `HTTP ${h.status}, status "${h.body.status}", db "${h.body.db}", latensi DB ${h.body.db_latency_ms} ms`,
    h.status === 200 && h.body.status === 'ok' && h.body.db === 'up');

  const m = await call('GET', '/api/metrics');
  const listKey = 'GET /api/tickets/';
  const rk = m.body.routes[listKey] || m.body.routes['GET /api/tickets'];
  record('M2', 'Monitoring', 'GET /api/metrics setelah rangkaian uji',
    'Ada hitungan request, error 5xx, serta p50/p95 per endpoint',
    `HTTP ${m.status}, total ${m.body.totals.requests} request, 4xx ${m.body.totals.status4xx}, 5xx ${m.body.totals.status5xx}; GET /api/tickets p50 ${rk?.p50_ms} ms, p95 ${rk?.p95_ms} ms`,
    m.status === 200 && !!rk && typeof rk.p95_ms === 'number', { routes: m.body.routes });

  // ---------- Keterbatasan: token lama setelah logout ----------
  const reuse = await call('GET', '/api/tickets', { token: oldTokenA });
  record('K1', 'Keterbatasan', 'Pakai lagi token lama A setelah A menekan "Keluar"',
    'Idealnya 401 (sesi sudah ditutup)',
    `HTTP ${reuse.status}: token lama masih diterima sampai kedaluwarsa (JWT stateless)`,
    reuse.status === 401, { note: 'Temuan keterbatasan, bukan bug fungsional' });

  // ---------- RLS langsung di database (opsional) ----------
  if (process.env.DATABASE_URL) {
    const { Client } = require('pg');
    const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined });
    await c.connect();
    const idB = regB.body.user.id;
    await c.query('BEGIN');
    await c.query('SET LOCAL ROLE tiketku_app');
    await c.query("SELECT set_config('app.user_id', $1, true)", [String(idB)]);
    const sel = await c.query('SELECT count(*)::int AS n FROM tickets WHERE id = $1', [ticketA.id]);
    const all = await c.query('SELECT count(*)::int AS n FROM tickets');
    const upd = await c.query("UPDATE tickets SET status = 'selesai' WHERE id = $1", [ticketA.id]);
    let insErr = '';
    try {
      await c.query('SAVEPOINT s');
      await c.query("INSERT INTO tickets (user_id, title, provider, category) VALUES ($1, 'sisipan', 'x', 'lainnya')", [regA.body.user.id]);
    } catch (e) {
      insErr = e.message;
      await c.query('ROLLBACK TO SAVEPOINT s');
    }
    await c.query('ROLLBACK');
    await c.end();
    record('D5', 'Akses dua akun', 'Query SQL langsung sebagai B tanpa klausa WHERE user_id (uji RLS)',
      'SELECT tiket A = 0 baris, UPDATE = 0 baris, INSERT atas nama A ditolak',
      `SELECT tiket A ${sel.rows[0].n} baris, total terlihat ${all.rows[0].n} baris (milik B), UPDATE ${upd.rowCount} baris, INSERT: "${insErr}"`,
      sel.rows[0].n === 0 && upd.rowCount === 0 && /row-level security/i.test(insErr));
  }

  // ---------- Simpan ----------
  const passed = results.filter((r) => r.pass).length;
  const summary = { target: BASE_URL, waktu: new Date().toISOString(), lulus: passed, total: results.length, results };
  const fj = save('hasil-skenario.json', summary);
  const md = [
    `# Hasil uji skenario TiketKu`,
    ``,
    `Target: ${BASE_URL}  `,
    `Waktu: ${summary.waktu}  `,
    `Sesuai harapan: ${passed}/${results.length}`,
    ``,
    `| ID | Kelompok | Skenario | Hasil yang diharapkan | Hasil aktual | Status |`,
    `|---|---|---|---|---|---|`,
    ...results.map((r) => `| ${r.id} | ${r.group} | ${r.scenario} | ${r.expected} | ${r.actual} | ${r.pass ? 'Sesuai' : 'Tidak sesuai'} |`),
  ].join('\n');
  const fm = save('hasil-skenario.md', md + '\n');
  console.log(`\n${passed}/${results.length} sesuai harapan. Disimpan ke:\n  ${fj}\n  ${fm}`);
}

main().catch((e) => {
  console.error('Uji berhenti:', e);
  process.exit(1);
});
