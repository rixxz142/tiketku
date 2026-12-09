// Uji isolasi memakai AKUN DEMO (Rina = A, Dimas = B), persis seperti yang ditunjukkan saat demo.
// Berbeda dengan uji-skenario.js yang membuat akun baru tiap putaran.
//   BASE_URL=http://127.0.0.1:3000 LABEL=docker node uji-isolasi-demo.js
//   BASE_URL=https://<domain>.up.railway.app LABEL=railway node uji-isolasi-demo.js
// Hasil: docs/hasil-uji/hasil-isolasi-demo-<LABEL>.json
// Catatan: skrip memanggil POST /auth/logout untuk Rina (uji K1); tidak ada data yang diubah.
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
async function call(method, path, { token, body } = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  let j = null; try { j = t ? JSON.parse(t) : null; } catch { j = t; }
  return { status: r.status, body: j };
}
(async () => {
  const out = { target: BASE, waktu: new Date().toISOString(), langkah: [] };
  const log = (k, v) => { out.langkah.push({ k, ...v }); console.log(k.padEnd(48), JSON.stringify(v)); };
  const health = await call('GET', '/health');
  log('health', { status: health.status, db: health.body?.db });
  const a = await call('POST', '/api/auth/login', { body: { email: 'rina@tiketku.test', password: 'DemoTiketKu#1' } });
  const b = await call('POST', '/api/auth/login', { body: { email: 'dimas@tiketku.test', password: 'DemoTiketKu#2' } });
  log('login Rina / Dimas', { rina: a.status, dimas: b.status });
  const ta = a.body.token, tb = b.body.token;
  const la = await call('GET', '/api/tickets', { token: ta });
  const lb = await call('GET', '/api/tickets', { token: tb });
  log('jumlah tiket', { rina: la.body.total, dimas: lb.body.total });
  const ia = await call('GET', '/api/tickets?q=indihome', { token: ta });
  const ib = await call('GET', '/api/tickets?q=indihome', { token: tb });
  log('cari "indihome"', { rina: ia.body.total, rina_judul: ia.body.items.map((t) => t.title), dimas: ib.body.total });
  const target = ia.body.items[0] || la.body.items[0];
  log('tiket target milik Rina', { id: target.id, title: target.title, status: target.status });
  const g = await call('GET', `/api/tickets/${target.id}`, { token: tb });
  const p = await call('PATCH', `/api/tickets/${target.id}`, { token: tb, body: { status: 'selesai' } });
  const d = await call('DELETE', `/api/tickets/${target.id}`, { token: tb });
  const still = await call('GET', `/api/tickets/${target.id}`, { token: ta });
  log('Dimas GET/PATCH/DELETE tiket Rina', { get: g.status, get_body: g.body, patch: p.status, delete: d.status });
  log('tiket Rina setelahnya', { status_http: still.status, status_tiket: still.body?.status, sama: still.body?.status === target.status });
  const ghost = await call('GET', '/api/tickets/999999', { token: tb });
  log('Dimas GET id yang tidak ada', { status: ghost.status, body: ghost.body, sama_dgn_milik_orang: JSON.stringify(ghost.body) === JSON.stringify(g.body) });
  const lo = await call('POST', '/api/auth/logout', { token: ta });
  const reuse = await call('GET', '/api/tickets', { token: ta });
  log('K1 token Rina setelah logout', { logout: lo.status, pakai_ulang: reuse.status });
  const m = await call('GET', '/api/metrics');
  log('GET /api/metrics tanpa token', { status: m.status });
  const pass = g.status === 404 && p.status === 404 && d.status === 404 && still.status === 200 && ib.body.total === 0;
  out.isolasi_lulus = pass;
  console.log('\nISOLASI', pass ? 'LULUS' : 'GAGAL');
  const f = require('./lib').save(`hasil-isolasi-demo-${process.env.LABEL || 'lokal'}.json`, out);
  console.log('Disimpan ke', f);
})().catch((e) => { console.error(e); process.exit(1); });
