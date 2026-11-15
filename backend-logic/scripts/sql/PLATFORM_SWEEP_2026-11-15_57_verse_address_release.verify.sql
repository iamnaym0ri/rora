-- Release 2.2.19e, migration 57 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_57_verify_ok. Nothing is released: only the refusals are exercised on live rows.
BEGIN;
SET LOCAL ROLE service_role;
DO $m57v$ DECLARE live_id bigint; refused boolean; missing boolean; BEGIN
  IF to_regprocedure('public.release_verse_address_v1(bigint)') IS NULL THEN RAISE EXCEPTION 'migration_57_verify: no release function'; END IF;
  -- An unknown Verse: not found.
  missing := false;
  BEGIN PERFORM public.release_verse_address_v1(-1); EXCEPTION WHEN SQLSTATE 'P0002' THEN missing := true; END;
  IF NOT missing THEN RAISE EXCEPTION 'migration_57_verify: an unknown Verse was not refused'; END IF;
  -- A live Verse keeps its address.
  SELECT v.verse_id INTO live_id FROM public.verses v WHERE v.status = 'active' ORDER BY v.verse_id LIMIT 1;
  IF live_id IS NOT NULL THEN
    refused := false;
    BEGIN PERFORM public.release_verse_address_v1(live_id); EXCEPTION WHEN SQLSTATE 'P0001' THEN refused := SQLERRM = 'verse_address_release_refused'; END;
    IF NOT refused THEN RAISE EXCEPTION 'migration_57_verify: a live Verse was not refused'; END IF;
  END IF;
END $m57v$;
ROLLBACK;
DO $m57v$ BEGIN
  IF has_function_privilege('anon', 'public.release_verse_address_v1(bigint)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.release_verse_address_v1(bigint)', 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_57_verify: a client role can call it';
  END IF;
  RAISE NOTICE 'migration_57_verify_ok';
END $m57v$;
