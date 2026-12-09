// Semua konfigurasi dibaca dari environment variable (lihat .env.example).
function required(name, fallbackForDev) {
  const v = process.env[name];
  if (v && v.trim() !== '') return v;
  if (process.env.NODE_ENV === 'production' && fallbackForDev === undefined) {
    throw new Error(`Environment variable ${name} wajib diisi`);
  }
  return fallbackForDev;
}

const databaseUrl =
  process.env.DATABASE_URL ||
  `postgres://${process.env.PGUSER || 'tiketku'}:${process.env.PGPASSWORD || 'tiketku'}@${
    process.env.PGHOST || 'localhost'
  }:${process.env.PGPORT || 5432}/${process.env.PGDATABASE || 'tiketku'}`;

module.exports = {
  port: Number(process.env.PORT || 3000),
  databaseUrl,
  dbSsl: process.env.DB_SSL === 'true',
  jwtSecret: required('JWT_SECRET', 'dev-only-secret-ganti-di-produksi'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  staticDir: process.env.STATIC_DIR || '',
  seedOnStart: process.env.SEED_ON_START === 'true',
  logLevel: process.env.LOG_LEVEL || 'info',
};
