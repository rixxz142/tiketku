// Alat ukur p50/p95: menembak GET /api/tickets dan POST /api/tickets masing-masing N kali
// (default 100, berurutan), lalu menghitung median (p50), p95, rata-rata, min, maks.
//   BASE_URL=http://localhost:3000 node bench.js
//   BASE_URL=https://<app>.up.railway.app N=100 LABEL=railway node bench.js
const { call, percentile, save, loginOrRegister, BASE_URL } = require('./lib');

const N = Number(process.env.N || 100);
const WARMUP = Number(process.env.WARMUP || 5);
const LABEL = process.env.LABEL || 'lokal';

function stats(ms) {
  const sum = ms.reduce((a, b) => a + b, 0);
  const r = (x) => +x.toFixed(2);
  return { n: ms.length, p50_ms: r(percentile(ms, 50)), p95_ms: r(percentile(ms, 95)), mean_ms: r(sum / ms.length), min_ms: r(Math.min(...ms)), max_ms: r(Math.max(...ms)) };
}

async function run(name, fn) {
  for (let i = 0; i < WARMUP; i++) await fn(i);
  const ms = [];
  let errors = 0;
  for (let i = 0; i < N; i++) {
    const r = await fn(i);
    if (r.status >= 400) errors++;
    ms.push(r.ms);
  }
  const s = { endpoint: name, ...stats(ms), errors };
  console.log(`${name.padEnd(22)} n=${s.n}  p50=${s.p50_ms} ms  p95=${s.p95_ms} ms  mean=${s.mean_ms}  max=${s.max_ms}  error=${errors}`);
  return { ...s, samples_ms: ms.map((x) => +x.toFixed(2)) };
}

async function main() {
  console.log(`Benchmark ${LABEL} -> ${BASE_URL} (N=${N}, warm-up=${WARMUP})\n`);
  const u = await loginOrRegister(`bench-${LABEL}@tiketku.test`, 'PasswordBench#1', 'Akun Benchmark');
  const token = u.token;

  const post = await run('POST /api/tickets', (i) =>
    call('POST', '/api/tickets', {
      token,
      body: { title: `Tiket benchmark #${i}`, provider: 'Penyedia Uji', category: 'lainnya', description: 'dibuat oleh bench.js' },
    })
  );
  const get = await run('GET /api/tickets', () => call('GET', '/api/tickets?limit=50', { token }));
  const search = await run('GET /api/tickets?q=', () => call('GET', '/api/tickets?q=benchmark%20%2342', { token }));
  const health = await run('GET /health', () => call('GET', '/health'));

  const out = { label: LABEL, target: BASE_URL, n: N, warmup: WARMUP, waktu: new Date().toISOString(), node: process.version, results: [post, get, search, health] };
  const f = save(`bench-${LABEL}.json`, out);
  const csv = ['label,endpoint,n,p50_ms,p95_ms,mean_ms,min_ms,max_ms,errors', ...out.results.map((r) => [LABEL, r.endpoint, r.n, r.p50_ms, r.p95_ms, r.mean_ms, r.min_ms, r.max_ms, r.errors].join(','))].join('\n');
  save(`bench-${LABEL}.csv`, csv + '\n');
  console.log(`\nDisimpan ke ${f}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
