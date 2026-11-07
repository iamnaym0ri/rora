-- Rollback for migration 43 (PLATFORM-SWEEP round 2.2.6 S-02; corrected for live storage by PS-SAFE-DB-116).
-- Lock-first: blocks new uploads into storage.objects, locks the bucket row, then removes the bucket only while it
-- holds no object and no unfinished multipart upload. Otherwise it refuses and changes nothing, so the owner's
-- files are never deleted by a rollback.
-- Live storage refuses any direct DELETE on storage.buckets (protect_buckets_delete -> storage.protect_delete(),
-- 42501) unless storage.allow_delete_query is 'true'. That flag is the opt-in the trigger defines and the one the
-- Storage API sets for its own deletes; its bucket delete likewise refuses a non-empty bucket. The flag is set
-- transaction-locally after the emptiness checks, around the one DELETE, and cleared straight after it.
-- The equivalent operator alternative is the Storage API's bucket delete with service authority (it needs the
-- service key, so it is an operator step, never a relay one).
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE storage.objects IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE n integer;
BEGIN
  PERFORM 1 FROM storage.buckets WHERE id = 'photodna-runtime' FOR UPDATE;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'photodna-runtime') THEN
    RAISE EXCEPTION 'migration_43_rollback_bucket_not_empty';
  END IF;
  IF to_regclass('storage.s3_multipart_uploads') IS NOT NULL THEN
    EXECUTE 'SELECT count(*)::int FROM storage.s3_multipart_uploads WHERE bucket_id = $1' INTO n USING 'photodna-runtime';
    IF n <> 0 THEN RAISE EXCEPTION 'migration_43_rollback_bucket_has_unfinished_uploads'; END IF;
  END IF;
  PERFORM set_config('storage.allow_delete_query', 'true', true);
  DELETE FROM storage.buckets WHERE id = 'photodna-runtime';
  PERFORM set_config('storage.allow_delete_query', 'false', true);
END $$;
COMMIT;
