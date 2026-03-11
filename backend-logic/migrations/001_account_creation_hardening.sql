-- Migration 001: Account Creation V1 — DB Hardening
-- Applied: 2026-03-10 via Supabase MCP (migration name: account_creation_hardening_v2)
-- Project: tsghhaohnxlbdsrawsbc

-- ════════════════════════════════════════════════════════════════════
-- 1.1 Username uniqueness (case-insensitive)
-- ════════════════════════════════════════════════════════════════════

-- Replaced case-sensitive unique constraint with case-insensitive functional index
ALTER TABLE rora DROP CONSTRAINT IF EXISTS rora_username_key;

CREATE UNIQUE INDEX IF NOT EXISTS rora_username_lower_uniq
  ON rora (lower(username));

-- Ensure username is trimmed (no leading/trailing whitespace)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'rora_username_trimmed'
      AND table_name = 'rora'
  ) THEN
    ALTER TABLE rora
      ADD CONSTRAINT rora_username_trimmed CHECK (username = btrim(username));
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════════════
-- 1.2 Email uniqueness (case-insensitive)
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE rora DROP CONSTRAINT IF EXISTS rora_email_key;

CREATE UNIQUE INDEX IF NOT EXISTS rora_email_lower_uniq
  ON rora (lower(email));

-- ════════════════════════════════════════════════════════════════════
-- 1.3 Profile row integrity — FK if not present
-- ════════════════════════════════════════════════════════════════════
-- user_profiles_user_id_key (unique on user_id) already existed

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'user_profiles_user_id_fkey'
      AND table_name = 'user_profiles'
  ) THEN
    ALTER TABLE user_profiles
      ADD CONSTRAINT user_profiles_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES rora(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════════════
-- 1.4 Counter columns — SKIPPED
-- No counter columns exist on user_profiles (only id, user_id,
-- profile_picture, banner_picture, bio, background_image, privacy_settings).
-- Counters are computed at query time or stored elsewhere.
-- ════════════════════════════════════════════════════════════════════
