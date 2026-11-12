-- Release 2.2.16 design: the production catalog for pending signups and the eligibility decisions. Read only; catalog only (no rows of user data).
BEGIN TRANSACTION READ ONLY;
SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name IN ('pending_signups','signup_eligibility_decisions') ORDER BY table_name, ordinal_position;
SELECT conrelid::regclass AS tbl, conname, pg_get_constraintdef(oid) AS def
  FROM pg_constraint WHERE conrelid IN ('public.pending_signups'::regclass,'public.signup_eligibility_decisions'::regclass) ORDER BY 1, 2;
SELECT tgrelid::regclass AS tbl, tgname, pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.pending_signups'::regclass,'public.signup_eligibility_decisions'::regclass);
SELECT pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('bind_signup_eligibility_v1','read_signup_eligibility_v1','record_signup_eligibility_v1','prune_signup_eligibility_v1');
SELECT p.oid::regprocedure AS fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND pg_get_functiondef(p.oid) ILIKE '%pending_signups%';
SELECT relname, relacl FROM pg_class WHERE relname IN ('pending_signups','signup_eligibility_decisions');
SELECT jobname, schedule, command FROM cron.job WHERE command ILIKE '%pending%' OR command ILIKE '%eligib%' OR command ILIKE '%retention%';
ROLLBACK;
