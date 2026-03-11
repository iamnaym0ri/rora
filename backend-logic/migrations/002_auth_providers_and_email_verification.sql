-- Migration 002: Auth Providers + Email Verification + Pending Signups
-- Supports: OAuth (Google/Discord), email verification, account linking

-- ─── 1.1 Add auth fields to rora table ────────────────────────────────
ALTER TABLE rora
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_via text NULL,
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz NULL;

-- ─── 1.2 OAuth Identities (provider linkage) ──────────────────────────
CREATE TABLE IF NOT EXISTS oauth_identities (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES rora(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_user_id text NOT NULL,
  email text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider, provider_user_id),
  UNIQUE(user_id, provider)
);

-- ─── 1.3 Email Verification Codes ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS email_verification_codes (
  id bigserial PRIMARY KEY,
  email text NOT NULL,
  purpose text NOT NULL,
  code_hash text NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 8,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_codes_lookup
  ON email_verification_codes (lower(email), purpose, created_at DESC);

-- ─── 1.4 Pending Signups ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pending_signups (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow text NOT NULL,
  email text NOT NULL,
  password_hash text NULL,
  provider text NULL,
  provider_user_id text NULL,
  provider_email_verified boolean NOT NULL DEFAULT false,
  email_verified boolean NOT NULL DEFAULT false,
  name text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes'
);

CREATE INDEX IF NOT EXISTS idx_pending_signups_email
  ON pending_signups (lower(email), created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pending_signups_expires
  ON pending_signups (expires_at);
