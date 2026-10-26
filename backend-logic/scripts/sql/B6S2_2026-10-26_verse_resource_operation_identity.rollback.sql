-- VERSE-B6S2 CP05-RECOVERY-01 rollback. Owner-run only, under the same grant,
-- AFTER the API is rolled back (the new API needs the columns for keyed creates).
-- Drops the index and the three operation-key columns; resources are untouched.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP INDEX IF EXISTS public.verse_resources_client_operation_key;
ALTER TABLE public.verse_resources
  DROP COLUMN IF EXISTS client_requested_placement,
  DROP COLUMN IF EXISTS client_request_hash,
  DROP COLUMN IF EXISTS client_operation_id;
COMMIT;
