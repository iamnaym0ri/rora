-- Post-apply check for migration 51 (the grant session runs it after the apply). Fails CLOSED: every test is
-- "(<expected>) IS NOT TRUE -> raise". Part 1 reads the catalog only (READ ONLY). Part 2 is the runtime-identity
-- call (D-066): AS service_role, on an account id that cannot exist (-1), so it deletes nothing; it is rolled back.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  fn regprocedure := to_regprocedure('public.disconnect_oauth_identity_v1(bigint, text)');
  f record;
  body text;
BEGIN
  IF (fn IS NOT NULL) IS NOT TRUE THEN RAISE EXCEPTION 'migration_51_verify_absent'; END IF;
  SELECT p.prosecdef, p.proconfig, p.proacl, pg_get_userbyid(p.proowner) AS owner INTO f FROM pg_proc p WHERE p.oid = fn;
  body := pg_get_functiondef(fn);
  IF (position($q$NOT IN ('google','discord','apple')$q$ IN body) > 0) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_51_verify_provider_list';
  END IF;
  IF (f.prosecdef) IS NOT TRUE OR (f.owner = 'postgres') IS NOT TRUE
     OR ('search_path=pg_catalog, public' = ANY (f.proconfig)) IS NOT TRUE OR (cardinality(f.proconfig) = 1) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_51_verify_function';
  END IF;
  IF f.proacl IS NULL
     OR EXISTS (SELECT 1 FROM aclexplode(f.proacl) a WHERE a.privilege_type = 'EXECUTE' AND a.grantee = 0)
     OR has_function_privilege('anon', fn, 'EXECUTE') IS NOT FALSE
     OR has_function_privilege('authenticated', fn, 'EXECUTE') IS NOT FALSE
     OR has_function_privilege('service_role', fn, 'EXECUTE') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_51_verify_execute';
  END IF;
  RAISE NOTICE 'migration_51_verify_catalog_passed';
END $$;
ROLLBACK;
BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE refused boolean := false;
BEGIN
  IF (public.disconnect_oauth_identity_v1(-1, 'apple') = 0) IS NOT TRUE THEN RAISE EXCEPTION 'migration_51_verify_runtime_apple'; END IF;
  IF (public.disconnect_oauth_identity_v1(-1, 'google') = 0) IS NOT TRUE THEN RAISE EXCEPTION 'migration_51_verify_runtime_google'; END IF;
  BEGIN PERFORM public.disconnect_oauth_identity_v1(-1, 'not_a_provider');
  EXCEPTION WHEN raise_exception THEN refused := (SQLERRM = 'invalid_provider'); END;
  IF refused IS NOT TRUE THEN RAISE EXCEPTION 'migration_51_verify_runtime_refusal'; END IF;
  RAISE NOTICE 'migration_51_verify_runtime_passed';
END $$;
ROLLBACK;
