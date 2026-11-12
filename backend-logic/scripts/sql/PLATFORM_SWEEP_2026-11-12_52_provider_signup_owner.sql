-- Migration 52 (release 2.2.16, owner brief 12 Nov 2026 "provider sign-up straight to profile setup"). SENSITIVE
-- (auth and legal semantics, AGENTS.md): applied only with the owner's approval in the 2.2.16 grant, BEFORE the API.
--
-- Until 2.2.15 a provider sign-up could only start after the birthday screen: the screened eligibility decision
-- (signup_eligibility_decisions, keyed to the session) was the row the pending signup was bound to, and the pending
-- signup had nowhere else to record which session may finish it. The owner's new rule moves the age check to
-- profile setup for the provider path, so a pending provider signup now exists BEFORE any decision. It needs:
--
--   owner_key                the session that may finish it: the same 64-hex SHA-256 of the session id that keys
--                            signup_eligibility_decisions (signupEligibilityService.eligibilityKey). Written by the
--                            provider callback; moved to the app's session when the app handoff redeems the signup.
--                            A ROW, not the session blob: every request rewrites the whole session, and a field set
--                            mid-flow can be erased by an overlapping request (the 2.2.15 root cause C).
--   provider_birth_date_enc  the provider's birthday (Google only, behind RORA_GOOGLE_BIRTHDAY_ENABLED, and only when
--                            the person let Google share a COMPLETE date), sealed with the protected-data DATA key
--                            (purpose `birthday`, context bound to the row's token). Never readable in plaintext here.
--
-- Both columns are nullable with no default: existing rows are not rewritten (no table rewrite; a 96 kB table whose
-- rows live 30 minutes). Email sign-up rows keep both NULL. The CHECKs only constrain new values. The partial index
-- serves the under-age purge (every provider pending signup a session owns is deleted at once).
--
-- Unchanged on purpose: the table's grants and RLS (anon/authenticated keep their existing table-level SELECT,
-- which RLS with no policy reduces to zero rows; changing grants on an existing table is out of this release's
-- scope), the 30-minute expires_at default, the retention prune (prune_legal_expired_records_v1, run every minute
-- by the API's essential jobs) and every function.
--
-- The 2.2.16 API writes owner_key on every provider pending signup, so this migration must be applied BEFORE the API
-- deploy. The 2.2.15 API (the rollback target) ignores both columns. Verify: ..._52_provider_signup_owner.verify.sql.
-- Rollback (only after the API is back on 2.2.15): ..._52_provider_signup_owner.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.pending_signups') IS NULL THEN RAISE EXCEPTION 'migration_52_table_absent'; END IF;
END $$;
ALTER TABLE public.pending_signups
  ADD COLUMN IF NOT EXISTS owner_key text,
  ADD COLUMN IF NOT EXISTS provider_birth_date_enc text;
-- Re-runnable: a second apply finds the constraints and leaves them as they are.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.pending_signups'::regclass AND conname = 'pending_signups_owner_key_shape') THEN
    ALTER TABLE public.pending_signups ADD CONSTRAINT pending_signups_owner_key_shape CHECK (owner_key IS NULL OR owner_key ~ '^[a-f0-9]{64}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.pending_signups'::regclass AND conname = 'pending_signups_provider_birthday_scope') THEN
    ALTER TABLE public.pending_signups ADD CONSTRAINT pending_signups_provider_birthday_scope
      CHECK (provider_birth_date_enc IS NULL OR (flow = 'oauth' AND owner_key IS NOT NULL));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS pending_signups_owner_key_idx ON public.pending_signups (owner_key) WHERE owner_key IS NOT NULL;
COMMENT ON COLUMN public.pending_signups.owner_key IS
  'Release 2.2.16: SHA-256 (hex) of the session id that may finish this provider signup; NULL for email signups and for provider signups bound to a screened eligibility decision.';
COMMENT ON COLUMN public.pending_signups.provider_birth_date_enc IS
  'Release 2.2.16: the provider''s complete birthday, sealed (protected-data purpose birthday); deleted with the row.';
COMMIT;
