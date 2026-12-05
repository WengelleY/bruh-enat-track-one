-- GBV reporting website: database schema (PostgreSQL / Neon)
-- Safe to run again: it creates what's missing and upgrades older versions of these tables.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Anonymous sessions: no account. Only a hash of the random token is stored.
-- display_name_enc = her name as her trusted people know her (encrypted), used in the SMS.
CREATE TABLE IF NOT EXISTS sessions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash        text UNIQUE NOT NULL,
  display_name_enc  text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  last_seen         timestamptz NOT NULL DEFAULT now()
);

-- Trusted people: up to 6 per session. Name and phone encrypted.
-- message = what this person gets when she holds the sun.
CREATE TABLE IF NOT EXISTS circle_contacts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  label_enc   text NOT NULL,
  phone_enc   text NOT NULL,
  message     text NOT NULL DEFAULT 'call_me',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS circle_contacts_session_idx ON circle_contacts(session_id);

-- Alert log: type and count only. Location goes in the SMS and is never stored.
CREATE TABLE IF NOT EXISTS alerts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  type        text NOT NULL,
  sent_count  int  NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Service directory: admin-maintained, with the date each entry was last checked.
CREATE TABLE IF NOT EXISTS services (
  id             serial PRIMARY KEY,
  name           text NOT NULL,
  category       text NOT NULL CHECK (category IN ('police','legal','health','counselling','shelter','one_stop','hotline')),
  region         text NOT NULL DEFAULT 'national',
  phone          text,
  address        text,
  hours          text,
  languages      text,
  notes          text,
  verified       boolean NOT NULL DEFAULT false,
  last_verified  date
);

-- Reports are NOT linked to a session or device. The case code is stored hashed (for her lookups)
-- and encrypted (so staff can read it to her on the phone).
CREATE TABLE IF NOT EXISTS reports (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_hash          text UNIQUE NOT NULL,
  case_code_enc      text,
  service_id         int REFERENCES services(id) ON DELETE SET NULL,
  help_type          text,
  violence_type      text,
  is_emergency       boolean NOT NULL DEFAULT false,
  region             text,
  occurred_on        date,
  occurred_when      text,
  description_enc    text,
  safe_to_call       boolean NOT NULL DEFAULT false,
  contact_phone_enc  text,
  contact_note_enc   text,
  consent_research   boolean NOT NULL DEFAULT false,
  status             text NOT NULL DEFAULT 'received',
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- Research data: written ONLY when she opts in. No free text, no exact dates, no link to the report.
CREATE TABLE IF NOT EXISTS research_stats (
  id             bigserial PRIMARY KEY,
  violence_type  text,
  help_type      text,
  region         text,
  month          date NOT NULL
);

-- Evidence: encrypted chunks uploaded every few seconds while recording.
CREATE TABLE IF NOT EXISTS evidence (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id    uuid REFERENCES sessions(id) ON DELETE SET NULL,
  report_id     uuid REFERENCES reports(id) ON DELETE SET NULL,
  media_type    text NOT NULL CHECK (media_type IN ('audio','video','photo')),
  mime_type     text NOT NULL,
  chunk_count   int  NOT NULL DEFAULT 0,
  finished      boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS evidence_chunks (
  evidence_id  uuid NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  idx          int  NOT NULL,
  data         bytea NOT NULL,
  PRIMARY KEY (evidence_id, idx)
);

-- Approved information the assistant is allowed to answer from.
CREATE TABLE IF NOT EXISTS info_pages (
  id     serial PRIMARY KEY,
  slug   text UNIQUE NOT NULL,
  title  text NOT NULL,
  body   text NOT NULL
);

-- Staff of a service (or admins who see all services). Passwords hashed with scrypt.
CREATE TABLE IF NOT EXISTS staff (
  id             serial PRIMARY KEY,
  email          text UNIQUE NOT NULL,
  password_hash  text NOT NULL,
  service_id     int REFERENCES services(id) ON DELETE SET NULL,
  role           text NOT NULL DEFAULT 'staff' CHECK (role IN ('staff','admin')),
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staff_sessions (
  token_hash  text PRIMARY KEY,
  staff_id    int NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL
);

-- Staff replies to her. She reads them with her code; once read, the text is wiped.
CREATE TABLE IF NOT EXISTS report_replies (
  id          bigserial PRIMARY KEY,
  report_id   uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  staff_id    int REFERENCES staff(id) ON DELETE SET NULL,
  text_enc    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  read_at     timestamptz
);
CREATE INDEX IF NOT EXISTS report_replies_report_idx ON report_replies(report_id);

-- Who looked at or changed which report, and when.
CREATE TABLE IF NOT EXISTS staff_audit (
  id         bigserial PRIMARY KEY,
  staff_id   int REFERENCES staff(id) ON DELETE SET NULL,
  report_id  uuid REFERENCES reports(id) ON DELETE SET NULL,
  action     text NOT NULL,
  at         timestamptz NOT NULL DEFAULT now()
);

-- ---------- Upgrades for databases created with the first version ----------
ALTER TABLE sessions        ADD COLUMN IF NOT EXISTS display_name_enc text;
ALTER TABLE circle_contacts ADD COLUMN IF NOT EXISTS message text NOT NULL DEFAULT 'call_me';
ALTER TABLE services        ADD COLUMN IF NOT EXISTS hours text;
ALTER TABLE reports         ADD COLUMN IF NOT EXISTS case_code_enc text;
ALTER TABLE reports         ADD COLUMN IF NOT EXISTS service_id int REFERENCES services(id) ON DELETE SET NULL;
ALTER TABLE reports         ADD COLUMN IF NOT EXISTS help_type text;
ALTER TABLE reports         ADD COLUMN IF NOT EXISTS is_emergency boolean NOT NULL DEFAULT false;
ALTER TABLE reports         ADD COLUMN IF NOT EXISTS safe_to_call boolean NOT NULL DEFAULT false;
ALTER TABLE reports         ADD COLUMN IF NOT EXISTS contact_note_enc text;
ALTER TABLE reports         ADD COLUMN IF NOT EXISTS occurred_when text;
ALTER TABLE reports         ALTER COLUMN violence_type DROP NOT NULL;
ALTER TABLE research_stats  ADD COLUMN IF NOT EXISTS help_type text;
ALTER TABLE research_stats  ALTER COLUMN violence_type DROP NOT NULL;

-- Allowed values (dropped and re-added so older versions get the new lists)
ALTER TABLE circle_contacts DROP CONSTRAINT IF EXISTS circle_contacts_message_check;
ALTER TABLE circle_contacts ADD CONSTRAINT circle_contacts_message_check
  CHECK (message IN ('call_me','come_get_me','call_police'));
ALTER TABLE alerts DROP CONSTRAINT IF EXISTS alerts_type_check;
ALTER TABLE alerts ADD CONSTRAINT alerts_type_check
  CHECK (type IN ('silent','call_me','come_get_me','call_police','need_to_talk','sos'));
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_violence_type_check;
ALTER TABLE reports ADD CONSTRAINT reports_violence_type_check
  CHECK (violence_type IS NULL OR violence_type IN ('physical','sexual','emotional','economic','other'));
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_help_type_check;
ALTER TABLE reports ADD CONSTRAINT reports_help_type_check
  CHECK (help_type IS NULL OR help_type IN ('legal','health','counselling','shelter'));
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_occurred_when_check;
ALTER TABLE reports ADD CONSTRAINT reports_occurred_when_check
  CHECK (occurred_when IS NULL OR occurred_when IN ('today','this_week','earlier'));
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE reports ADD CONSTRAINT reports_status_check
  CHECK (status IN ('received','in_review','referred','closed'));

CREATE INDEX IF NOT EXISTS reports_service_idx ON reports(service_id, created_at DESC);
