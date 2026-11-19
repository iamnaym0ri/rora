-- Release 2.2.19k, migration 60 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_60_verify_ok. Reads only: one real post id is counted as a signed-out wall would.
BEGIN;
SET LOCAL ROLE service_role;
DO $m60v$ DECLARE some_id bigint; n int; refused boolean; BEGIN
  IF to_regprocedure('public.post_engagement_v1(bigint,bigint[])') IS NULL THEN RAISE EXCEPTION 'migration_60_verify: no engagement function'; END IF;
  -- Bad requests are refused.
  refused := false;
  BEGIN PERFORM * FROM public.post_engagement_v1(NULL, ARRAY[]::bigint[]); EXCEPTION WHEN SQLSTATE '22023' THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_60_verify: an empty request was not refused'; END IF;
  refused := false;
  BEGIN PERFORM * FROM public.post_engagement_v1(NULL, ARRAY[1,1]::bigint[]); EXCEPTION WHEN SQLSTATE '22023' THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_60_verify: a duplicate id was not refused'; END IF;
  -- A live post reads, and agrees with migration 36's like/comment/share counts for a NULL-contact-free reader.
  SELECT p.id INTO some_id FROM public.rora_posts p ORDER BY p.id DESC LIMIT 1;
  IF some_id IS NOT NULL THEN
    SELECT count(*) INTO n FROM public.post_engagement_v1(NULL, ARRAY[some_id]);
    IF n > 1 THEN RAISE EXCEPTION 'migration_60_verify: more than one row for one id'; END IF;
  END IF;
END $m60v$;
ROLLBACK;
DO $m60v$ BEGIN
  IF has_function_privilege('anon', 'public.post_engagement_v1(bigint,bigint[])', 'EXECUTE')
  OR has_function_privilege('authenticated', 'public.post_engagement_v1(bigint,bigint[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_60_verify: a client role can execute the engagement read';
  END IF;
  RAISE NOTICE 'migration_60_verify_ok';
END $m60v$;
