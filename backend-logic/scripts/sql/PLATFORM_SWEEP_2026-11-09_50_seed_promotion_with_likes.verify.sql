-- Post-apply check for migration 50 (read-only). Fails CLOSED: "(<expected>) IS NOT TRUE -> raise".
-- Behaviour (one transaction: a failing carry commits nothing; the retry makes the post and carries; an existing post
-- is never carried again) is proven on PostgreSQL 17 by backend-logic/tests/pexelsAsPosts.pgproof.mjs.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  fn regprocedure := to_regprocedure('public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb)');
  f record;
BEGIN
  IF (fn IS NOT NULL) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_50_verify_absent';
  END IF;
  SELECT p.prosecdef, p.provolatile, p.proconfig, p.proacl INTO f FROM pg_proc p WHERE p.oid = fn;
  IF (f.prosecdef IS FALSE) IS NOT TRUE OR (f.provolatile = 'v') IS NOT TRUE
     OR ('search_path=pg_catalog, public' = ANY (f.proconfig)) IS NOT TRUE OR (cardinality(f.proconfig) = 1) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_50_verify_function';
  END IF;
  IF f.proacl IS NULL
     OR EXISTS (SELECT 1 FROM aclexplode(f.proacl) a WHERE a.privilege_type = 'EXECUTE' AND a.grantee = 0)
     OR has_function_privilege('anon', fn, 'EXECUTE') IS NOT FALSE
     OR has_function_privilege('authenticated', fn, 'EXECUTE') IS NOT FALSE
     OR has_function_privilege('service_role', fn, 'EXECUTE') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_50_verify_execute';
  END IF;
  -- The API identity must be able to run both functions it calls.
  IF has_function_privilege('service_role', 'public.promote_seed_asset_to_post(uuid, bigint, bigint, text, text, jsonb, text[], jsonb)', 'EXECUTE') IS NOT TRUE
     OR has_function_privilege('service_role', 'public.carry_seed_asset_likes_v1(uuid)', 'EXECUTE') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_50_verify_runtime_privileges';
  END IF;
  RAISE NOTICE 'migration_50_verify_passed';
END $$;
ROLLBACK;
