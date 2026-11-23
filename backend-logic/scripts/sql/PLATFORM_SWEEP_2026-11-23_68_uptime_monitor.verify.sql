-- Release 2.2.19z, migration 68 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_68_verify_ok. Nothing persists. It checks the catalog (RLS on, no policy, the grants),
-- reads both tables and the overview as service_role (D-066), and proves service_role can write nothing: no insert,
-- update or delete on either table, and no call of the checker's functions.
BEGIN;
SET LOCAL ROLE service_role;
DO $m68v$
DECLARE
  refused boolean;
  o jsonb;
  n bigint;
BEGIN
  IF to_regclass('public.uptime_checks') IS NULL OR to_regclass('public.uptime_incidents') IS NULL THEN
    RAISE EXCEPTION 'migration_68_verify: a table is missing';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.uptime_checks'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.uptime_incidents'::regclass) THEN
    RAISE EXCEPTION 'migration_68_verify: RLS is off';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('uptime_checks', 'uptime_incidents')) THEN
    RAISE EXCEPTION 'migration_68_verify: a policy exists';
  END IF;
  IF has_table_privilege('anon', 'public.uptime_checks', 'SELECT') OR has_table_privilege('authenticated', 'public.uptime_checks', 'SELECT')
     OR has_table_privilege('anon', 'public.uptime_incidents', 'SELECT') OR has_table_privilege('authenticated', 'public.uptime_incidents', 'SELECT') THEN
    RAISE EXCEPTION 'migration_68_verify: anon or authenticated can read';
  END IF;
  IF has_table_privilege('service_role', 'public.uptime_checks', 'INSERT,UPDATE,DELETE,TRUNCATE')
     OR has_table_privilege('service_role', 'public.uptime_incidents', 'INSERT,UPDATE,DELETE,TRUNCATE') THEN
    RAISE EXCEPTION 'migration_68_verify: service_role holds a write privilege';
  END IF;
  IF has_function_privilege('anon', 'public.uptime_overview_v1()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.uptime_overview_v1()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.uptime_record_check_v1(text,timestamptz,boolean,integer,integer,text,boolean)', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.uptime_prune_v1()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.uptime_mark_alert_v1(bigint,text,boolean)', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.uptime_alerts_due_v1()', 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_68_verify: a function grant is wider than written';
  END IF;

  -- D-066: the runtime identity reads both tables and the overview.
  SELECT count(*) INTO n FROM public.uptime_checks WHERE checked_at > now() - interval '1 hour';
  SELECT count(*) INTO n FROM public.uptime_incidents;
  o := public.uptime_overview_v1();
  IF o IS NULL OR jsonb_typeof(o->'targets') <> 'array' OR jsonb_typeof(o->'incidents') <> 'array'
     OR jsonb_typeof(o->'hourly') <> 'array' OR jsonb_typeof(o->'daily') <> 'array' THEN
    RAISE EXCEPTION 'migration_68_verify: overview shape %', left(o::text, 200);
  END IF;

  refused := false;
  BEGIN INSERT INTO public.uptime_checks (target, checked_at, ok) VALUES ('verify', now(), true); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_68_verify: service_role inserted a check'; END IF;
  refused := false;
  BEGIN DELETE FROM public.uptime_incidents; EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_68_verify: service_role deleted incidents'; END IF;
  refused := false;
  BEGIN PERFORM public.uptime_record_check_v1('verify', now(), false, 503, 10, 'http_503', true); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_68_verify: service_role recorded a check'; END IF;
  RAISE NOTICE 'migration_68_verify_ok';
END $m68v$;
ROLLBACK;
