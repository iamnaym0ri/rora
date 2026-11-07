-- Migration 43 (PLATFORM-SWEEP round 2.2.6 S-02, owner 7 Nov; pre-approved): the private storage bucket for the
-- owner's PhotoDNA runtime bundle (their hasher.mjs, the SDK's WebAssembly files and selfcheck.jpg).
--
-- Purpose: the API downloads these files at start with service authority, checks each SHA-256 against
-- PHOTODNA_RUNTIME_PINS and imports the hasher (mediaArch/knownContent/matchers/photoDna.js). Agents never upload,
-- read or list it; only the owner uploads to it (licence).
-- Sensitivity: SENSITIVE (child-safety infrastructure). It adds one storage.buckets row; no existing row is
-- rewritten and no grant or policy on an existing table changes. service_role only: the bucket is private, and
-- the migration refuses when a storage.objects policy for an API role (anon, authenticated, PUBLIC) is not tied
-- to a named bucket (it would reach this one) or names this bucket.
-- Locks: storage.buckets row insert only. Backfill: none. Compatibility: the code is OFF until the owner sets the
-- three PHOTODNA_* variables; an empty bucket changes nothing.
-- Rollback (..._43_photodna_runtime_bucket.rollback.sql): lock-first; removes the bucket only while it is empty,
-- so the owner's uploads are never deleted by a rollback.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
DECLARE p record;
BEGIN
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE EXCEPTION 'migration_43_storage_schema_missing';
  END IF;
  FOR p IN SELECT policyname, roles, coalesce(qual, '') || ' ' || coalesce(with_check, '') AS expr
             FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' LOOP
    IF p.roles && ARRAY['anon', 'authenticated', 'public']::name[] THEN
      IF position('bucket_id' IN p.expr) = 0 THEN
        RAISE EXCEPTION 'migration_43_api_role_policy_on_every_bucket: %', p.policyname;
      END IF;
      IF position('photodna-runtime' IN p.expr) > 0 THEN
        RAISE EXCEPTION 'migration_43_api_role_policy_names_bucket: %', p.policyname;
      END IF;
    END IF;
  END LOOP;
  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('photodna-runtime', 'photodna-runtime', false, 52428800, NULL)
  ON CONFLICT (id) DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'photodna-runtime' AND public IS NOT DISTINCT FROM false) THEN
    RAISE EXCEPTION 'migration_43_bucket_not_private';
  END IF;
END $$;
COMMIT;
