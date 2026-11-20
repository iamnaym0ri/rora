-- Release 2.2.19n, migration 65 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_65_verify_ok. Reads only.
BEGIN;
SET LOCAL ROLE service_role;
DO $m65v$ DECLARE some_user bigint; total bigint; alert bigint; BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='main_message_participants'
    AND column_name='muted_until' AND data_type='timestamp with time zone' AND is_nullable='YES' AND column_default IS NULL) THEN
    RAISE EXCEPTION 'migration_65_verify: muted_until is missing or has the wrong shape';
  END IF;
  -- The runtime identity reads the column (D-066) and no row is muted yet.
  IF EXISTS(SELECT 1 FROM public.main_message_participants WHERE muted_until IS NOT NULL) THEN
    RAISE EXCEPTION 'migration_65_verify: a seat is already muted';
  END IF;
  -- With nothing muted, the alert total equals today's unread total, for an account that has seats.
  SELECT p.user_id INTO some_user FROM public.main_message_participants p ORDER BY p.joined_at DESC LIMIT 1;
  IF some_user IS NOT NULL THEN
    SELECT public.main_unread_message_count_v1(some_user) INTO total;
    SELECT public.main_unread_alert_count_v1(some_user) INTO alert;
    IF total IS DISTINCT FROM alert THEN RAISE EXCEPTION 'migration_65_verify: the alert total differs with nothing muted'; END IF;
  END IF;
  IF public.main_unread_alert_count_v1(9007199254740991) <> 0 THEN RAISE EXCEPTION 'migration_65_verify: an unknown account counts'; END IF;
END $m65v$;
ROLLBACK;
DO $m65v$ BEGIN
  IF has_function_privilege('anon', 'public.main_unread_alert_count_v1(bigint)', 'EXECUTE')
  OR has_function_privilege('authenticated', 'public.main_unread_alert_count_v1(bigint)', 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_65_verify: a client role can execute the alert total';
  END IF;
  RAISE NOTICE 'migration_65_verify_ok';
END $m65v$;
