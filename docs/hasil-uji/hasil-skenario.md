# Hasil uji skenario TiketKu

Target: http://127.0.0.1:3000  
Waktu: 2026-12-08T10:16:04.126Z  
Sesuai harapan: 16/17

| ID | Kelompok | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
|---|---|---|---|---|---|
| P1 | Persistensi | Buat tiket, keluar, lalu masuk lagi | Tiket yang sama muncul kembali (HTTP 200, judul sama) | POST 201, logout 204, login ulang 200, GET tiket 200, judul "Internet mati sejak pagi" | Sesuai |
| C1 | Pencarian | Cari "indihome" (huruf kecil) di akun A | 1 tiket: "Internet mati sejak pagi" | HTTP 200, 1 tiket: "Internet mati sejak pagi" | Sesuai |
| C2 | Pencarian | Cari sebagian nomor tiket penyedia "PLN-UJI" | 1 tiket: "Token listrik belum masuk" | HTTP 200, 1 tiket: "Token listrik belum masuk" | Sesuai |
| C3 | Pencarian | Cari "internet" di akun A (cocok di judul dan catatan) | 2 tiket milik A (1 cocok di judul, 1 di catatan); tiket internet milik B tidak ikut | HTTP 200, 2 tiket: "Kuota terpotong dua kali", "Internet mati sejak pagi" | Sesuai |
| C4 | Pencarian | Cari kata yang tidak ada | 0 tiket, HTTP 200 (bukan error) | HTTP 200, 0 tiket | Sesuai |
| C5 | Pencarian | Cari karakter wildcard "%" | 0 tiket (karakter % di-escape, tidak mencocokkan semua baris) | HTTP 200, 0 tiket | Sesuai |
| C6 | Pencarian | Gabungan kata kunci "pln" + filter status "baru" | 1 tiket | HTTP 200, 1 tiket | Sesuai |
| D1 | Akses dua akun | Akun B membuka daftar tiket | Hanya 2 tiket milik B, tiket A tidak terlihat | HTTP 200, 2 tiket, tiket A tidak terlihat | Sesuai |
| D2 | Akses dua akun | Akun B mencari "indihome" (kata yang hanya ada di tiket A) | 0 tiket | HTTP 200, 0 tiket | Sesuai |
| D3 | Akses dua akun | Akun B membaca, mengubah, dan menghapus tiket A lewat ID (176) | Ketiganya 404; tiket A tetap utuh dengan status awal | GET 404, PATCH 404, DELETE 404; tiket A masih ada (HTTP 200, status "baru") | Sesuai |
| D4 | Akses dua akun | Akses tanpa token dan dengan token yang dipalsukan | Keduanya 401 | tanpa token 401, token palsu 401 | Sesuai |
| V1 | Validasi | Kirim tiket dengan judul kosong dan kategori tidak dikenal | HTTP 400 dengan pesan per field, tidak ada baris baru | HTTP 400, field bermasalah: title, provider, category | Sesuai |
| V2 | Validasi | Kirim body JSON rusak | HTTP 400 | HTTP 400 | Sesuai |
| M1 | Monitoring | GET /health saat semua layanan hidup | HTTP 200, status "ok", db "up" | HTTP 200, status "ok", db "up", latensi DB 1 ms | Sesuai |
| M2 | Monitoring | GET /api/metrics setelah rangkaian uji | Ada hitungan request, error 5xx, serta p50/p95 per endpoint | HTTP 200, total 29 request, 4xx 7, 5xx 0; GET /api/tickets p50 2.77 ms, p95 11.56 ms | Sesuai |
| K1 | Keterbatasan | Pakai lagi token lama A setelah A menekan "Keluar" | Idealnya 401 (sesi sudah ditutup) | HTTP 200: token lama masih diterima sampai kedaluwarsa (JWT stateless) | Tidak sesuai |
| D5 | Akses dua akun | Query SQL langsung sebagai B tanpa klausa WHERE user_id (uji RLS) | SELECT tiket A = 0 baris, UPDATE = 0 baris, INSERT atas nama A ditolak | SELECT tiket A 0 baris, total terlihat 2 baris (milik B), UPDATE 0 baris, INSERT: "new row violates row-level security policy for table "tickets"" | Sesuai |
