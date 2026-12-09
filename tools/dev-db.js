// PostgreSQL lokal TANPA Docker (pakai paket embedded-postgres), untuk laptop yang belum
// memasang Docker. Data disimpan di tools/.pgdata sehingga tetap ada setelah stop/start.
//
//   node dev-db.js init    -> buat cluster + database "tiketku" (sekali saja)
//   node dev-db.js start   -> nyalakan Postgres di port 5433
//   node dev-db.js stop    -> matikan Postgres (dipakai uji gangguan)
//   node dev-db.js status
//
// Backend lalu dijalankan dengan DATABASE_URL=postgres://tiketku:tiketku@localhost:5433/tiketku
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

const DATA_DIR = path.join(__dirname, '.pgdata');
const PORT = Number(process.env.DEV_PG_PORT || 5433);
const USER = 'tiketku';
const PASSWORD = 'tiketku';

function binDir() {
  const pkg = { win32: '@embedded-postgres/windows-x64', darwin: process.arch === 'arm64' ? '@embedded-postgres/darwin-arm64' : '@embedded-postgres/darwin-x64', linux: process.arch === 'arm64' ? '@embedded-postgres/linux-arm64' : '@embedded-postgres/linux-x64' }[process.platform];
  return path.join(__dirname, 'node_modules', pkg, 'native', 'bin');
}

function pgCtl(args, { quiet = false } = {}) {
  const exe = path.join(binDir(), process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  // Saat "start", proses postgres mewarisi handle output. stdio 'ignore' mencegah
  // pemanggil menunggu pipe yang tidak pernah ditutup.
  if (quiet) {
    execFileSync(exe, args, { stdio: 'ignore' });
    return '';
  }
  return execFileSync(exe, args, { stdio: 'pipe', encoding: 'utf8' });
}

async function init() {
  if (fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    console.log('cluster sudah ada di', DATA_DIR);
    return;
  }
  const EmbeddedPostgres = require('embedded-postgres').default;
  const pg = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: USER, password: PASSWORD, port: PORT, persistent: true });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('tiketku');
  await pg.stop();
  console.log('cluster dibuat, database tiketku siap. Jalankan: node dev-db.js start');
}

function start() {
  pgCtl(['-D', DATA_DIR, '-l', path.join(DATA_DIR, 'server.log'), '-o', `-p ${PORT}`, '-w', 'start'], { quiet: true });
  console.log('Postgres berjalan di port', PORT);
  console.log(`DATABASE_URL=postgres://${USER}:${PASSWORD}@localhost:${PORT}/tiketku`);
}

function stop() {
  console.log(pgCtl(['-D', DATA_DIR, '-m', 'fast', '-w', 'stop']));
}

function status() {
  try {
    console.log(pgCtl(['-D', DATA_DIR, 'status']));
  } catch (e) {
    console.log((e.stdout || '') + (e.stderr || ''));
  }
}

const cmd = process.argv[2];
const actions = { init, start, stop, status };
if (!actions[cmd]) {
  console.log('pakai: node dev-db.js init|start|stop|status');
  process.exit(1);
}
Promise.resolve(actions[cmd]()).catch((e) => {
  console.error(e.stdout || '', e.stderr || '', e.message);
  process.exit(1);
});

module.exports = { start, stop };
