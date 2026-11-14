-- Release 2.2.19, migration 56 verify (in a transaction that is rolled back). Expect NOTICE migration_56_verify_ok.
BEGIN;
DO $m56v$ DECLARE u bigint; before_n int; after_n int; BEGIN
  IF md5(pg_get_functiondef('public.queue_learning_cleanup_v1'::regproc)) <> '3c6eba9438f2bc5ae87586ff2964b228' THEN RAISE EXCEPTION 'migration_56_verify: queue_learning_cleanup_v1 is not migration 56''s'; END IF;
  IF to_regprocedure('public.verse_pair_stats_window_v1(integer)') IS NULL THEN RAISE EXCEPTION 'migration_56_verify: no co-occurrence function'; END IF;
  PERFORM count(*) FROM public.verse_pair_stats_window_v1(30);
  -- Switching learning off queues no cleanup (rolled back below).
  SELECT user_id INTO u FROM public.rora_main_settings ORDER BY user_id LIMIT 1;
  IF u IS NOT NULL THEN
    SELECT count(*) INTO before_n FROM public.learning_cleanup_state WHERE pending;
    UPDATE public.rora_main_settings SET settings = jsonb_set(coalesce(settings,'{}'), '{verseSystem}', coalesce(settings->'verseSystem','{}') || jsonb_build_object('data', coalesce(settings #> '{verseSystem,data}','{}') || '{"allowTasteLearning":false}'::jsonb)) WHERE user_id = u;
    SELECT count(*) INTO after_n FROM public.learning_cleanup_state WHERE pending;
    IF after_n <> before_n THEN RAISE EXCEPTION 'migration_56_verify: a switch-off queued a cleanup'; END IF;
  END IF;
END $m56v$;
ROLLBACK;
DO $m56v$ BEGIN RAISE NOTICE 'migration_56_verify_ok'; END $m56v$;
