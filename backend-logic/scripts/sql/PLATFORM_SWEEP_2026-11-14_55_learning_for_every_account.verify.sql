-- Release 2.2.19, migration 55 verify: the installed definitions and their runtime behaviour (in a transaction that
-- is rolled back: nothing it writes stays). Expect NOTICE migration_55_verify_ok.
BEGIN;
DO $m55v$ BEGIN
  IF md5(pg_get_functiondef('public.guard_age_settings_v1'::regproc)) <> '886bd23573cbea05feb9ef483811febb' OR md5(pg_get_functiondef('public.protective_settings_v1'::regproc)) <> 'c6050a40dfae13c623971ec1fa5cc665' OR md5(pg_get_functiondef('public.guard_optional_learning_v1'::regproc)) <> 'e5cc42cd02fa5b2ab3c7839e09c992ae' THEN
    RAISE EXCEPTION 'migration_55_verify: a definition is not migration 55''s';
  END IF;
  IF public.protective_settings_v1('{"verseSystem":{"data":{"allowTasteLearning":true}}}'::jsonb) #>> '{verseSystem,data,allowTasteLearning}' <> 'true' THEN
    RAISE EXCEPTION 'migration_55_verify: the baseline still writes learning';
  END IF;
  IF public.protective_settings_v1('{"privacy":{"profileVisibility":"public"}}'::jsonb) #>> '{privacy,profileVisibility}' <> 'friends' THEN
    RAISE EXCEPTION 'migration_55_verify: the baseline lost its privacy defaults';
  END IF;
END $m55v$;
DO $m55v$ DECLARE u bigint; got jsonb;
BEGIN
  -- A minor-mode account may now save learning on without a recorded choice (rolled back below).
  SELECT s.user_id INTO u FROM public.rora_main_settings s JOIN public.rora r ON r.id = s.user_id
   WHERE coalesce(public.protective_age_v2(r.is_minor, r.birth_date), true) ORDER BY s.user_id LIMIT 1;
  IF u IS NOT NULL THEN
    UPDATE public.rora_main_settings SET settings = jsonb_set(coalesce(settings,'{}'), '{verseSystem}', coalesce(settings->'verseSystem','{}') || '{"data":{"allowPersonalization":true,"allowTasteLearning":true,"allowCooccurrenceLearning":true}}'::jsonb) WHERE user_id = u RETURNING settings INTO got;
    IF got #>> '{verseSystem,data,allowTasteLearning}' <> 'true' THEN RAISE EXCEPTION 'migration_55_verify: the guard wrote learning back'; END IF;
  END IF;
END $m55v$;
ROLLBACK;
DO $m55v$ BEGIN RAISE NOTICE 'migration_55_verify_ok'; END $m55v$;
