-- Post-apply check for migration 47 (read-only; the grant session runs it after the apply). Fails CLOSED: every test is
-- "(<expected>) IS NOT TRUE -> raise", so a missing function, a NULL setting or a NULL ACL is a failure.
-- Behaviour (owner scoping, key bounds, the API identity's read, refusal for anon/authenticated) is proven on
-- PostgreSQL 17 by backend-logic/tests/composerStageConsumers.pgproof.mjs.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  fn regprocedure := to_regprocedure('public.composer_stage_consumer_v1(bigint, text[])');
  f record;
BEGIN
  SELECT p.prosecdef, p.provolatile, p.proconfig, p.proacl, p.proowner, p.prorettype, p.proretset INTO f FROM pg_proc p WHERE p.oid = fn;
  IF f.prosecdef IS NOT TRUE OR (f.provolatile = 's') IS NOT TRUE OR f.proretset IS NOT TRUE
     OR ('search_path=pg_catalog, public' = ANY (f.proconfig)) IS NOT TRUE OR (cardinality(f.proconfig) = 1) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_47_verify_function (%)', coalesce(fn::text, 'absent');
  END IF;
  IF f.proacl IS NULL
     OR EXISTS (SELECT 1 FROM aclexplode(f.proacl) a WHERE a.privilege_type = 'EXECUTE' AND a.grantee = 0)
     OR has_function_privilege('anon', fn, 'EXECUTE') IS NOT FALSE
     OR has_function_privilege('authenticated', fn, 'EXECUTE') IS NOT FALSE
     OR has_function_privilege('service_role', fn, 'EXECUTE') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_47_verify_execute';
  END IF;
  IF has_table_privilege('service_role', 'public.composer_stage_consumers', 'SELECT') IS NOT FALSE THEN
    RAISE EXCEPTION 'migration_47_verify_table_still_private';
  END IF;
  RAISE NOTICE 'migration_47_verify_passed';
END $$;
ROLLBACK;
