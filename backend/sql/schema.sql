-- TiketKu: skema database (idempoten, aman dijalankan ulang setiap backend start)

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(80)  NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tickets (
  id              SERIAL PRIMARY KEY,
  user_id         INT          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           VARCHAR(120) NOT NULL,
  provider        VARCHAR(80)  NOT NULL,
  ref_number      VARCHAR(60)  NOT NULL DEFAULT '',
  category        VARCHAR(20)  NOT NULL
                  CHECK (category IN ('internet','listrik','air','elektronik','kendaraan','hunian','lainnya')),
  priority        VARCHAR(10)  NOT NULL DEFAULT 'sedang'
                  CHECK (priority IN ('rendah','sedang','tinggi')),
  status          VARCHAR(10)  NOT NULL DEFAULT 'baru'
                  CHECK (status IN ('baru','diproses','menunggu','selesai')),
  description     TEXT         NOT NULL DEFAULT '',
  follow_up_date  DATE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tickets_user_created ON tickets (user_id, created_at DESC);

-- Role tanpa login yang dipakai backend lewat SET LOCAL ROLE.
-- Role ini bukan pemilik tabel, jadi policy RLS di bawah berlaku untuknya.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tiketku_app') THEN
    CREATE ROLE tiketku_app NOLOGIN;
  END IF;
END $$;

DO $$
BEGIN
  EXECUTE format('GRANT tiketku_app TO %I', current_user);
EXCEPTION WHEN others THEN
  RAISE NOTICE 'GRANT tiketku_app dilewati: %', SQLERRM;
END $$;

GRANT USAGE ON SCHEMA public TO tiketku_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tickets TO tiketku_app;
GRANT USAGE, SELECT ON SEQUENCE tickets_id_seq TO tiketku_app;

-- Row-Level Security: satu baris tiket hanya terlihat oleh pemiliknya.
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tickets_owner_only ON tickets;
CREATE POLICY tickets_owner_only ON tickets
  FOR ALL TO tiketku_app
  USING      (user_id = NULLIF(current_setting('app.user_id', true), '')::int)
  WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::int);
