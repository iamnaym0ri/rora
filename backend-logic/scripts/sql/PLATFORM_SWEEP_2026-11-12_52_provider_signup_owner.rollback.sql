-- Rollback of migration 52 (release 2.2.16). Run ONLY after the API is back on 2.2.15 (f4837f36), which never reads
-- or writes these columns. Dropping them deletes any provider birthday still sealed on a pending signup (each lives at
-- most 30 minutes); the pending signups themselves stay and expire as before.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP INDEX IF EXISTS public.pending_signups_owner_key_idx;
ALTER TABLE public.pending_signups
  DROP CONSTRAINT IF EXISTS pending_signups_provider_birthday_scope,
  DROP CONSTRAINT IF EXISTS pending_signups_owner_key_shape,
  DROP COLUMN IF EXISTS provider_birth_date_enc,
  DROP COLUMN IF EXISTS owner_key;
COMMIT;
