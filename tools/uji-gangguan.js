// Uji gangguan layanan: matikan database, amati /health dan API, lalu pulihkan.
//
// Docker Compose (default):
//   node uji-gangguan.js
//   -> memakai "docker compose stop db" dan "docker compose start db" (jalankan dari folder program/tools)
// Tanpa Docker (Postgres lokal dari dev-db.js):
//   STOP_CMD="node dev-db.js stop" START_CMD="node dev-db.js start" node uji-gangguan.js
const { execSync } = require('child_process');
const path = require('path');
const { call, save, loginOrRegister, BASE_URL } = require('./lib');

const STOP_CMD = process.env.STOP_CMD || 'docker compose -f ../compose.yml stop db';
const START_CMD = process.env.START_CMD || 'docker compose -f ../compose.yml start db';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(pred, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await pred()) return Date.now() - t0;
    await sleep(500);
  }
  return -1;
}

async function main() {
  const log = [];
  const step = (s, d) => {
    log.push({ t: new Date().toISOString(), step: s, ...d });
    console.log(s, JSON.stringify(d));
  };

  const u = await loginOrRegister('uji-gangguan@tiketku.test', 'PasswordGangguan#1', 'Uji Gangguan');
  const before = await call('GET', '/health');
  step('1. sebelum gangguan', { health: before.status, db: before.body.db });

  execSync(STOP_CMD, { cwd: path.join(__dirname), stdio: 'inherit' });
  const down = await call('GET', '/health');
  const apiDown = await call('GET', '/api/tickets', { token: u.token });
  step('2. database dimatikan', { health: down.status, db: down.body.db, error: down.body.error, tickets: apiDown.status, pesan: apiDown.body.error });

  execSync(START_CMD, { cwd: path.join(__dirname), stdio: 'inherit' });
  const recoveryMs = await waitFor(async () => (await call('GET', '/health')).status === 200);
  const after = await call('GET', '/health');
  const apiAfter = await call('GET', '/api/tickets', { token: u.token });
  step('3. database dinyalakan lagi', { health: after.status, db: after.body.db, tickets: apiAfter.status, pulih_dalam_ms: recoveryMs });

  const result = {
    target: BASE_URL,
    lulus:
      before.status === 200 && down.status === 503 && apiDown.status === 503 && after.status === 200 && apiAfter.status === 200,
    langkah: log,
  };
  const f = save('hasil-gangguan.json', result);
  console.log(`\n${result.lulus ? 'Sesuai harapan' : 'TIDAK sesuai harapan'}. Disimpan ke ${f}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
