// Helper bersama untuk skrip uji dan benchmark.
const fs = require('fs');
const path = require('path');

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const OUT_DIR = path.join(__dirname, '..', 'docs', 'hasil-uji');

// Pakai modul http/https bawaan Node dengan keep-alive. fetch() bawaan Node (undici) di Windows
// menambah ~13-15 ms per request di sisi klien (terukur saat pengembangan, curl hanya ~1 ms),
// sehingga hasil p50/p95 akan mengukur klien, bukan server.
const http = require('http');
const https = require('https');
const target = new URL(BASE_URL);
const lib = target.protocol === 'https:' ? https : http;
const agent = new lib.Agent({ keepAlive: true, maxSockets: 1 });

function call(method, urlPath, { token, body, raw } = {}) {
  const headers = {};
  let payload;
  if (body !== undefined) {
    payload = Buffer.from(raw ? body : JSON.stringify(body));
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = payload.length;
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const req = lib.request(new URL(urlPath, BASE_URL + '/'), { method, headers, agent }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const ms = performance.now() - t0;
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = { _raw: text.slice(0, 200) };
        }
        resolve({ status: res.statusCode, body: json, ms });
      });
    });
    req.setNoDelay(true);
    req.setTimeout(15000, () => req.destroy(new Error('timeout 15 s')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// nearest-rank percentile, sama dengan backend/src/metrics.js
function percentile(values, p) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * s.length);
  return s[Math.min(s.length, Math.max(1, rank)) - 1];
}

function save(name, data) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  return file;
}

async function loginOrRegister(email, password, name) {
  let r = await call('POST', '/api/auth/login', { body: { email, password } });
  if (r.status === 401) r = await call('POST', '/api/auth/register', { body: { email, password, name } });
  if (!r.body || !r.body.token) throw new Error(`gagal login ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

module.exports = { BASE_URL, call, percentile, save, loginOrRegister };
