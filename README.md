# TiketKu: Pelacak Tiket Layanan

TiketKu adalah aplikasi web untuk mencatat tiket layanan pribadi. Contohnya gangguan internet, token listrik, servis HP/laptop, bengkel, atau keluhan ke pemilik kos. Setiap tiket menyimpan penyedia layanan, nomor tiket dari penyedia, status, prioritas, catatan, dan tanggal follow-up. Tiket hanya terlihat oleh pemiliknya.

| Lapisan | Teknologi |
|---|---|
| Frontend | React 18 + Vite, disajikan Nginx |
| Backend | Node.js 20 + Express, JWT (`jsonwebtoken`), bcrypt (`bcryptjs`), log JSON |
| Database | PostgreSQL 16, tabel `users` + `tickets`, Row-Level Security |
| Container | Docker + Docker Compose (3 service, 2 network, 1 volume) |
| Deploy | Railway (`railway.json` + `Dockerfile` root) atau Render (`render.yaml`) |
| Alat ukur | `tools/bench.js` (p50/p95), `tools/uji-skenario.js`, `tools/uji-gangguan.js` |

## Struktur folder

```
program/
├── compose.yml            3 service: frontend, backend, db
├── .env.example           contoh konfigurasi (tanpa rahasia asli)
├── Dockerfile             image satu-service untuk Railway/Render
├── railway.json, render.yaml
├── backend/
│   ├── Dockerfile         node:20-alpine, user non-root, HEALTHCHECK /health
│   ├── sql/schema.sql     tabel, indeks, role tiketku_app, policy RLS
│   ├── data/dummy_data.json  2 akun demo + 16 tiket dummy
│   ├── src/
│   │   ├── index.js       start: migrasi -> seed (opsional) -> listen
│   │   ├── app.js         route, /health, /api/metrics, error handler
│   │   ├── db.js          pool, migrate(), withUser() (SET LOCAL ROLE + app.user_id)
│   │   ├── auth.js        tanda tangan & verifikasi JWT
│   │   ├── validate.js    validasi input
│   │   ├── metrics.js     hitung request, error, p50/p95 per rute
│   │   ├── logger.js      log JSON satu baris
│   │   ├── seed.js        isi data dummy
│   │   └── routes/        auth.js, tickets.js
│   └── test/              unit test (node --test)
├── frontend/
│   ├── Dockerfile         build Vite -> Nginx
│   ├── nginx.conf         proxy /api -> backend:3000
│   └── src/               App.jsx, api.js, pages/ (Auth, Tickets, Status)
├── tools/                 skrip uji, benchmark, Postgres lokal tanpa Docker
└── docs/
    ├── hasil-uji/         bukti pengujian (JSON, MD, CSV)
    ├── screenshots/       tangkapan layar aplikasi
    ├── figures/           diagram arsitektur + grafik latensi (paper)
    └── make_figures.py
```

## 1. Menjalankan dengan Docker Compose (cara utama)

Syarat: Docker Desktop.

```bash
cd program
cp .env.example .env        # lalu ganti POSTGRES_PASSWORD dan JWT_SECRET
docker compose up --build
```

- Web: http://localhost:8080
- API: http://localhost:3000/health
- Akun demo: `rina@tiketku.test` / `DemoTiketKu#1` dan `dimas@tiketku.test` / `DemoTiketKu#2`

Perintah untuk demo di kelas:

```bash
docker compose ps                     # 3 container, status (healthy)
docker images | grep tiketku          # image yang dibangun
docker volume ls | grep pgdata        # volume penyimpanan
docker compose logs -f backend        # log JSON tiap request
docker compose exec backend wget -qO- http://127.0.0.1:3000/health

# Bukti persistensi: buat container ulang TANPA menghapus volume
docker compose down && docker compose up -d
# (docker compose down -v akan menghapus volume dan data)

# Uji gangguan: matikan database, lihat /health jadi 503, lalu pulihkan
docker compose stop db
curl -i http://localhost:3000/health
docker compose start db
```

## 2. Menjalankan tanpa Docker (untuk pengembangan)

Laptop tanpa Docker bisa memakai PostgreSQL lokal dari paket `embedded-postgres`:

```bash
cd program/tools && npm install
node dev-db.js init      # sekali saja
node dev-db.js start     # Postgres di port 5433

cd ../backend && npm install
# PowerShell:
$env:DATABASE_URL="postgres://tiketku:tiketku@localhost:5433/tiketku"; $env:JWT_SECRET="isi-string-acak-panjang"; $env:SEED_ON_START="true"; npm start
# Git Bash:
DATABASE_URL=postgres://tiketku:tiketku@localhost:5433/tiketku JWT_SECRET=isi-string-acak-panjang SEED_ON_START=true npm start

cd ../frontend && npm install && npm run dev   # http://localhost:5173
```

## 3. Pengujian

```bash
cd program/backend && npm test                      # 11 unit test validasi & metrik

cd program/tools
# skenario fungsional (persistensi, pencarian, dua akun, validasi, monitoring, keterbatasan)
BASE_URL=http://127.0.0.1:3000 DATABASE_URL=postgres://... node uji-skenario.js
# gangguan database (Docker)
node uji-gangguan.js
# gangguan database (tanpa Docker)
STOP_CMD="node dev-db.js stop" START_CMD="node dev-db.js start" node uji-gangguan.js
# p50/p95, 100 request per endpoint
BASE_URL=http://127.0.0.1:3000 N=100 LABEL=lokal node bench.js
BASE_URL=https://<app>.up.railway.app N=100 LABEL=railway node bench.js
```

Hasil tersimpan di `docs/hasil-uji/`. Hasil terakhir (lokal, 8 Desember 2026):

| Uji | Hasil |
|---|---|
| Skenario otomatis | 16/17 sesuai harapan. K1 (token lama setelah logout masih diterima) adalah temuan keterbatasan |
| Restart backend + DB | Tiket tetap ada |
| Gangguan DB | `/health` 503 (ECONNREFUSED), pulih 48 ms setelah DB hidup |
| p50 / p95 POST /tickets | 3,28 / 5,88 ms |
| p50 / p95 GET /tickets | 4,93 / 8,12 ms |

Pakai `127.0.0.1`, bukan `localhost`, dan biarkan `lib.js` memakai modul `http`. Di Windows, `fetch()` bawaan Node menambah ~13 ms per request di sisi klien.

## 4. Deploy ke Railway

1. Push folder `program/` ke repo GitHub. Root repo boleh `program/` itu sendiri; kalau tidak, isi **Root Directory** di Railway dengan `program`.
2. Railway → **New Project** → **Deploy from GitHub repo** → pilih repo. Railway membaca `railway.json` dan membangun `Dockerfile` (React + Express dalam satu image).
3. Di project yang sama: **New** → **Database** → **PostgreSQL**.
4. Di service aplikasi → **Variables**:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (reference variable)
   - `JWT_SECRET` = string acak panjang
   - `SEED_ON_START` = `true` (isi 2 akun demo saat database masih kosong)
5. **Settings** → **Networking** → **Generate Domain**. URL seperti `https://tiketku-production.up.railway.app` inilah yang dicoba dosen.
6. Cek `https://<domain>/health`, lalu jalankan `uji-skenario.js` dan `bench.js` dengan `BASE_URL=https://<domain>` untuk bukti online.

Render: pilih **New → Blueprint** lalu arahkan ke repo; `render.yaml` sudah menyiapkan web service + database gratis.

## 5. API ringkas

| Method | Path | Keterangan |
|---|---|---|
| POST | `/api/auth/register` | `{name, email, password}` → `{token, user}` |
| POST | `/api/auth/login` | `{email, password}` → `{token, user}` |
| GET | `/api/auth/me` | profil dari token |
| POST | `/api/auth/logout` | 204 (token hanya dihapus di klien) |
| GET | `/api/tickets?q=&status=&category=&limit=&offset=` | daftar + pencarian milik sendiri |
| POST | `/api/tickets` | buat tiket |
| GET/PATCH/DELETE | `/api/tickets/:id` | 404 bila bukan milik sendiri |
| GET | `/health`, `/api/health` | 200 ok / 503 database down |
| GET | `/api/metrics` | jumlah request, error 5xx, p50/p95 per rute |
