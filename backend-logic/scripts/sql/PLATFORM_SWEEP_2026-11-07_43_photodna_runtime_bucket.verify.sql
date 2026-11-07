-- Migration 43 behavioural verify (PLATFORM-SWEEP round 2.2.6 S-02; corrected for live storage by PS-SAFE-DB-116).
-- Run after the migration, as the migration identity. It writes probe rows inside its own transaction and ends with
-- ROLLBACK, so nothing persists. It must end with the notice migration_43_verify_passed; any other result: stop.
--
-- Live Supabase storage carries the statement-level BEFORE DELETE triggers protect_objects_delete and
-- protect_buckets_delete (storage.protect_delete()): any DELETE on storage.objects or storage.buckets raises 42501
-- unless storage.allow_delete_query is 'true' in the session. The Storage API sets that flag itself.
-- The verify therefore proves the bucket twice:
--   * trigger active   (flag 'false'): what a client meets today; a refused DELETE counts as refused;
--   * trigger bypassed (flag 'true', transaction-local): grants and RLS alone must still refuse every non-backend
--     role, so the bucket stays private even if the trigger were removed or the flag were on.
-- Both modes are checked by controls run as the migration identity. While active, the identity's own DELETE of a
-- probe row is refused when the protection exists (reported as present or absent). While bypassed, the same
-- DELETE must remove exactly that row, so the bypass really took effect.
-- Non-backend roles: anon and authenticated, plus any other role the API connection role (authenticator) can
-- assume, except service_role (the backend). Each must be unable to list, upload, update or delete in this bucket.
-- service_role must read the probe.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
DECLARE
  api_roles text[]; r text; mode text; n integer; protection text;
BEGIN
  SELECT array_agg(x ORDER BY x) INTO api_roles FROM (
    SELECT unnest(ARRAY['anon', 'authenticated']) AS x
    UNION
    SELECT g.rolname::text FROM pg_auth_members m JOIN pg_roles g ON g.oid = m.roleid JOIN pg_roles a ON a.oid = m.member
     WHERE a.rolname = 'authenticator' AND g.rolname <> 'service_role') s;
  FOREACH r IN ARRAY api_roles LOOP
    IF NOT pg_has_role(current_user, r, 'MEMBER') THEN
      RAISE EXCEPTION 'migration_43_verify_cannot_assume_%', r;
    END IF;
  END LOOP;
  IF NOT (has_table_privilege(current_user, 'storage.objects', 'INSERT') AND has_table_privilege(current_user, 'storage.objects', 'DELETE')) THEN
    RAISE EXCEPTION 'migration_43_verify_identity_lacks_insert_or_delete';
  END IF;
  INSERT INTO storage.objects (bucket_id, name)
  VALUES ('photodna-runtime', 'rora-verify-probe-43'), ('photodna-runtime', 'rora-verify-control-43');

  FOREACH mode IN ARRAY ARRAY['active', 'bypassed'] LOOP
    PERFORM set_config('storage.allow_delete_query', CASE mode WHEN 'bypassed' THEN 'true' ELSE 'false' END, true);
    -- Control: what the delete protection does to the migration identity in this mode.
    BEGIN
      DELETE FROM storage.objects WHERE bucket_id = 'photodna-runtime' AND name = 'rora-verify-control-43';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 1 THEN RAISE EXCEPTION 'migration_43_verify_control_row_missing (%)', mode; END IF;
      IF mode = 'active' THEN protection := 'absent'; END IF;
      INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'rora-verify-control-43');
    EXCEPTION WHEN insufficient_privilege THEN
      IF mode = 'bypassed' THEN RAISE EXCEPTION 'migration_43_verify_delete_bypass_ineffective'; END IF;
      protection := 'present';
    END;

    FOREACH r IN ARRAY api_roles LOOP
      EXECUTE format('SET LOCAL ROLE %I', r);
      PERFORM set_config('request.jwt.claims', json_build_object('role', r, 'sub', '00000000-0000-4000-8000-000000000043')::text, true);
      PERFORM set_config('request.jwt.claim.role', r, true);
      PERFORM set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000043', true);
      SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'photodna-runtime';
      IF n <> 0 THEN RAISE EXCEPTION 'migration_43_verify_%_can_list (trigger %)', r, mode; END IF;
      BEGIN
        INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'rora-verify-upload-' || r || '-' || mode);
        RAISE EXCEPTION 'migration_43_verify_%_can_upload (trigger %)', r, mode;
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
      UPDATE storage.objects SET name = name WHERE bucket_id = 'photodna-runtime';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 0 THEN RAISE EXCEPTION 'migration_43_verify_%_can_update (trigger %)', r, mode; END IF;
      BEGIN
        DELETE FROM storage.objects WHERE bucket_id = 'photodna-runtime';
        GET DIAGNOSTICS n = ROW_COUNT;
      EXCEPTION WHEN insufficient_privilege THEN
        -- Active: the protection (or a missing grant) refused it. Bypassed: only a missing DELETE grant may refuse
        -- it; with the grant held, a refusal would mean the trigger, not grants and RLS, protected the bucket.
        IF mode = 'bypassed' AND has_table_privilege(r, 'storage.objects', 'DELETE') THEN
          RAISE EXCEPTION 'migration_43_verify_%_delete_refused_by_trigger_not_rls (trigger %)', r, mode;
        END IF;
        n := 0;
      END;
      IF n <> 0 THEN RAISE EXCEPTION 'migration_43_verify_%_can_delete (trigger %)', r, mode; END IF;
      RESET ROLE;
    END LOOP;
  END LOOP;
  PERFORM set_config('storage.allow_delete_query', 'false', true);

  SET LOCAL ROLE service_role;
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'photodna-runtime' AND name = 'rora-verify-probe-43';
  IF n <> 1 THEN RAISE EXCEPTION 'migration_43_verify_service_role_cannot_read'; END IF;
  RESET ROLE;
  RAISE NOTICE 'migration_43_verify_roles: %; delete protection: %', array_to_string(api_roles, ','), protection;
  RAISE NOTICE 'migration_43_verify_passed';
END $$;
ROLLBACK;
