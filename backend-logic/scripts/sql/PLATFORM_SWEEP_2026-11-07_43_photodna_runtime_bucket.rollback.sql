-- Rollback of migration 43: remove the private photodna-runtime bucket ONLY while it is empty. Lock first, then
-- the emptiness guard (PS-SEC-DB-063 pattern), so an upload in flight is either seen or blocked. If the owner has
-- uploaded the bundle, this refuses and deletes nothing (the PhotoDNA code is OFF without its variables anyway).
-- A storage version that forbids direct DELETE on storage.buckets also refuses here; nothing changes then.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE storage.objects IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'photodna-runtime') THEN
    RAISE EXCEPTION 'migration_43_rollback_bucket_not_empty';
  END IF;
  DELETE FROM storage.buckets WHERE id = 'photodna-runtime';
END $$;
COMMIT;
