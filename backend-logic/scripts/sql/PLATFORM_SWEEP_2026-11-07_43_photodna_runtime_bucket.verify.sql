-- Post-apply BEHAVIOURAL check for migration 43 (coordinator review of 5b140fbb). The migration's policy guard is a
-- text match, so a policy such as `bucket_id <> 'x'` would pass it yet reach photodna-runtime. This script proves the
-- actual behaviour instead: anon and authenticated can neither list/read, upload, update nor delete an object in
-- photodna-runtime, and service_role can read it. It writes ONE probe object and ROLLS EVERYTHING BACK: nothing
-- persists. Run it in the owner's grant session right after migration 43, as the migration owner.
-- Any exposure raises migration_43_verify_<role>_can_<action>; success ends with the notice
-- migration_43_verify_passed and a ROLLBACK.
BEGIN;
SET LOCAL lock_timeout = '5s';
INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'rora-verify-probe-43');
DO $$
DECLARE r text; n integer;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET LOCAL ROLE %I', r);
    -- A request as a signed-in or anonymous API user (policies may read the JWT claims).
    PERFORM set_config('request.jwt.claims', json_build_object('role', r, 'sub', '00000000-0000-4000-8000-000000000043')::text, true);
    PERFORM set_config('request.jwt.claim.role', r, true);
    PERFORM set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000043', true);
    SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'photodna-runtime';
    IF n <> 0 THEN RAISE EXCEPTION 'migration_43_verify_%_can_list', r; END IF;
    BEGIN
      INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'rora-verify-upload-' || r);
      RAISE EXCEPTION 'migration_43_verify_%_can_upload', r;
    EXCEPTION WHEN insufficient_privilege THEN NULL; -- refused by RLS or by the grant: what we want
    END;
    UPDATE storage.objects SET name = name WHERE bucket_id = 'photodna-runtime';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'migration_43_verify_%_can_update', r; END IF;
    DELETE FROM storage.objects WHERE bucket_id = 'photodna-runtime';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'migration_43_verify_%_can_delete', r; END IF;
    RESET ROLE;
  END LOOP;
  SET LOCAL ROLE service_role;
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'photodna-runtime' AND name = 'rora-verify-probe-43';
  IF n <> 1 THEN RAISE EXCEPTION 'migration_43_verify_service_role_cannot_read'; END IF;
  RESET ROLE;
  RAISE NOTICE 'migration_43_verify_passed';
END $$;
ROLLBACK;
