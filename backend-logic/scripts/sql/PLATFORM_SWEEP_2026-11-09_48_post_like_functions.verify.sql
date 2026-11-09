-- Post-apply check for migration 48 (read-only; the grant session runs it after the apply). Fails CLOSED: every test
-- is "(<expected>) IS NOT TRUE -> raise", so an absent function, a NULL setting or a NULL ACL is a failure.
-- Behaviour (idempotence, the concurrent double like, the carry and its skips, the API identity's calls, refusal for
-- anon/authenticated) is proven on PostgreSQL 17 by backend-logic/tests/pexelsAsPosts.pgproof.mjs.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  fns regprocedure[] := ARRAY[to_regprocedure('public.ensure_post_like_v1(bigint, bigint)'),
                              to_regprocedure('public.carry_seed_asset_likes_v1(uuid)')];
  fn regprocedure;
  f record;
BEGIN
  IF (array_position(fns, NULL) IS NULL) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_48_verify_absent';
  END IF;
  FOREACH fn IN ARRAY fns LOOP
    SELECT p.prosecdef, p.provolatile, p.proconfig, p.proacl INTO f FROM pg_proc p WHERE p.oid = fn;
    IF (f.prosecdef IS FALSE) IS NOT TRUE OR (f.provolatile = 'v') IS NOT TRUE
       OR ('search_path=pg_catalog, public' = ANY (f.proconfig)) IS NOT TRUE OR (cardinality(f.proconfig) = 1) IS NOT TRUE THEN
      RAISE EXCEPTION 'migration_48_verify_function (%)', fn;
    END IF;
    IF f.proacl IS NULL
       OR EXISTS (SELECT 1 FROM aclexplode(f.proacl) a WHERE a.privilege_type = 'EXECUTE' AND a.grantee = 0)
       OR has_function_privilege('anon', fn, 'EXECUTE') IS NOT FALSE
       OR has_function_privilege('authenticated', fn, 'EXECUTE') IS NOT FALSE
       OR has_function_privilege('service_role', fn, 'EXECUTE') IS NOT TRUE THEN
      RAISE EXCEPTION 'migration_48_verify_execute (%)', fn;
    END IF;
  END LOOP;
  -- The functions run with the caller's rights: the API identity must hold what they touch.
  IF has_table_privilege('service_role', 'public.rora_post_likes', 'INSERT') IS NOT TRUE
     OR has_table_privilege('service_role', 'public.rora_posts', 'UPDATE') IS NOT TRUE
     OR has_table_privilege('service_role', 'public.verse_seed_assets', 'SELECT') IS NOT TRUE
     OR has_table_privilege('service_role', 'public.verse_seed_asset_events', 'SELECT') IS NOT TRUE
     OR has_function_privilege('service_role', 'public.account_is_hidden(bigint)', 'EXECUTE') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_48_verify_runtime_privileges';
  END IF;
  RAISE NOTICE 'migration_48_verify_passed';
END $$;
ROLLBACK;
