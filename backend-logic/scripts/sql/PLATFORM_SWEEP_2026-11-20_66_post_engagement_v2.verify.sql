-- Release 2.2.19n, migration 66 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_66_verify_ok. Reads only.
BEGIN;
SET LOCAL ROLE service_role;
DO $m66v$ DECLARE some_id bigint; refused boolean; v1 record; v2 record; BEGIN
  IF to_regprocedure('public.post_engagement_v2(bigint,bigint[])') IS NULL THEN RAISE EXCEPTION 'migration_66_verify: no v2 read'; END IF;
  refused := false;
  BEGIN PERFORM * FROM public.post_engagement_v2(NULL, ARRAY[]::bigint[]); EXCEPTION WHEN SQLSTATE '22023' THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_66_verify: an empty request was not refused'; END IF;
  -- The newest post: v2 agrees with v1 on every shared column except comments, which can only grow (replies).
  SELECT p.id INTO some_id FROM public.rora_posts p ORDER BY p.id DESC LIMIT 1;
  IF some_id IS NOT NULL THEN
    SELECT * INTO v1 FROM public.post_engagement_v1(NULL, ARRAY[some_id]);
    SELECT * INTO v2 FROM public.post_engagement_v2(NULL, ARRAY[some_id]);
    IF (v1.post_id IS NULL) <> (v2.post_id IS NULL) THEN RAISE EXCEPTION 'migration_66_verify: v1 and v2 disagree on visibility'; END IF;
    IF v1.post_id IS NOT NULL AND (v1.like_count <> v2.like_count OR v1.share_count <> v2.share_count OR v1.view_count <> v2.view_count
      OR v1.save_count <> v2.save_count OR v2.comment_count < v1.comment_count OR v2.viewed_by_me) THEN
      RAISE EXCEPTION 'migration_66_verify: v2 disagrees with v1';
    END IF;
  END IF;
END $m66v$;
ROLLBACK;
DO $m66v$ BEGIN
  IF has_function_privilege('anon', 'public.post_engagement_v2(bigint,bigint[])', 'EXECUTE')
  OR has_function_privilege('authenticated', 'public.post_engagement_v2(bigint,bigint[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_66_verify: a client role can execute the engagement read';
  END IF;
  RAISE NOTICE 'migration_66_verify_ok';
END $m66v$;
