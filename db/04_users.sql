-- 04_users.sql  —  login accounts for the MOV Monitor app
-- Run once in psql connected to Neon:   \i C:/path/to/mov-monitor-ui/db/04_users.sql
-- Safe to run twice. (The app also creates this table by itself on first start.)
--
-- user_type
--   admin = PENRO. Sees every office, uploads the physical report, manages Memory and Users.
--   user  = CENRO / office staff. Sees and edits only the rows of office_code.
-- office_code  = PCAG, CALC, CAPA, CSOL, CSMI or STUG (same codes as drive_files.office_code)

CREATE TABLE IF NOT EXISTS users (
  id             serial PRIMARY KEY,
  email          text        NOT NULL,
  full_name      text        NOT NULL,
  password_hash  text        NOT NULL,
  user_type      text        NOT NULL CHECK (user_type IN ('admin', 'user')),
  office_code    text        CHECK (office_code IN ('PCAG', 'CALC', 'CAPA', 'CSOL', 'CSMI', 'STUG')),
  is_active      boolean     NOT NULL DEFAULT true,
  token_version  integer     NOT NULL DEFAULT 0,      -- +1 signs the person out everywhere
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at  timestamptz,
  CONSTRAINT users_office_required CHECK (user_type = 'admin' OR office_code IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));

-- The first PENRO admin is created from the login page the first time the app opens
-- (it asks for it while this table is empty). Add the CENRO accounts on the Users page.
