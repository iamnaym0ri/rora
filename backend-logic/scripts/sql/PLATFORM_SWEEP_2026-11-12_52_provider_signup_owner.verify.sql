-- Post-apply check for migration 52 (the grant session runs it after the apply). Fails CLOSED: every test is
-- "(<expected>) IS NOT TRUE -> raise". Part 1 reads the catalog only (READ ONLY). Part 2 is the runtime identity
-- (D-066): AS service_role, the API's own write, read, owner move and delete of a fixture provider signup inside a
-- transaction that is rolled back, so nothing is left behind.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  t regclass := to_regclass('public.pending_signups');
BEGIN
  IF (t IS NOT NULL) IS NOT TRUE THEN RAISE EXCEPTION 'migration_52_verify_absent'; END IF;
  IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pending_signups'
        AND ((column_name = 'owner_key' AND data_type = 'text' AND is_nullable = 'YES' AND column_default IS NULL)
          OR (column_name = 'provider_birth_date_enc' AND data_type = 'text' AND is_nullable = 'YES' AND column_default IS NULL))) <> 2 THEN
    RAISE EXCEPTION 'migration_52_verify_columns';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = t AND conname = 'pending_signups_owner_key_shape')
       IS DISTINCT FROM $c$CHECK (((owner_key IS NULL) OR (owner_key ~ '^[a-f0-9]{64}$'::text)))$c$ THEN
    RAISE EXCEPTION 'migration_52_verify_owner_check';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = t AND conname = 'pending_signups_provider_birthday_scope')
       IS DISTINCT FROM $c$CHECK (((provider_birth_date_enc IS NULL) OR ((flow = 'oauth'::text) AND (owner_key IS NOT NULL))))$c$ THEN
    RAISE EXCEPTION 'migration_52_verify_birthday_check';
  END IF;
  IF (SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'pending_signups' AND indexname = 'pending_signups_owner_key_idx')
       IS DISTINCT FROM 'CREATE INDEX pending_signups_owner_key_idx ON public.pending_signups USING btree (owner_key) WHERE (owner_key IS NOT NULL)' THEN
    RAISE EXCEPTION 'migration_52_verify_index';
  END IF;
  -- Grants and RLS exactly as before the migration (read 12 Nov): RLS on, no policy, service_role full.
  IF (SELECT relrowsecurity FROM pg_class WHERE oid = t) IS NOT TRUE
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pending_signups')
     OR has_table_privilege('service_role', t, 'SELECT,INSERT,UPDATE,DELETE') IS NOT TRUE
     OR has_table_privilege('anon', t, 'INSERT') IS NOT FALSE OR has_table_privilege('anon', t, 'UPDATE') IS NOT FALSE
     OR has_table_privilege('authenticated', t, 'INSERT') IS NOT FALSE OR has_table_privilege('authenticated', t, 'UPDATE') IS NOT FALSE THEN
    RAISE EXCEPTION 'migration_52_verify_access';
  END IF;
  RAISE NOTICE 'migration_52_verify_catalog_passed';
END $$;
ROLLBACK;
BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE
  tok uuid := gen_random_uuid();
  browser text := repeat('a', 64);
  app text := repeat('b', 64);
  refused boolean := false;
  n integer;
BEGIN
  INSERT INTO public.pending_signups (token, flow, email, provider, provider_user_id, provider_email_verified, email_verified, owner_key, provider_birth_date_enc)
  VALUES (tok, 'oauth', 'migration-52-verify@invalid.example', 'google', 'migration-52-verify', true, true, browser, 'sealed-fixture');
  UPDATE public.pending_signups SET owner_key = app WHERE token = tok AND owner_key = browser;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF (n = 1) IS NOT TRUE THEN RAISE EXCEPTION 'migration_52_verify_runtime_move'; END IF;
  IF (SELECT owner_key = app AND provider_birth_date_enc = 'sealed-fixture' FROM public.pending_signups WHERE token = tok) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_52_verify_runtime_read';
  END IF;
  BEGIN
    INSERT INTO public.pending_signups (flow, email, owner_key) VALUES ('oauth', 'migration-52-verify-2@invalid.example', 'not-a-key');
  EXCEPTION WHEN check_violation THEN refused := true; END;
  IF refused IS NOT TRUE THEN RAISE EXCEPTION 'migration_52_verify_runtime_shape'; END IF;
  DELETE FROM public.pending_signups WHERE owner_key = app;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF (n = 1) IS NOT TRUE THEN RAISE EXCEPTION 'migration_52_verify_runtime_delete'; END IF;
  RAISE NOTICE 'migration_52_verify_runtime_passed';
END $$;
ROLLBACK;
