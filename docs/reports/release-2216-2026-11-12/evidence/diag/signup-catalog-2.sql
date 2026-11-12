-- Release 2.2.16 design (2): grants, RLS and indexes on pending_signups; functions that touch it. Read only; catalog only.
BEGIN TRANSACTION READ ONLY;
SELECT relname, relrowsecurity, relforcerowsecurity, relacl FROM pg_class WHERE oid IN ('public.pending_signups'::regclass,'public.signup_eligibility_decisions'::regclass);
SELECT tablename, policyname, roles, cmd FROM pg_policies WHERE schemaname='public' AND tablename IN ('pending_signups','signup_eligibility_decisions');
SELECT grantee, table_name, column_name, privilege_type FROM information_schema.column_privileges WHERE table_schema='public' AND table_name='pending_signups' AND grantee IN ('anon','authenticated') LIMIT 20;
SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='pending_signups';
SELECT p.oid::regprocedure AS fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' AND p.prosrc ILIKE '%pending_signups%' ORDER BY 1;
SELECT pg_size_pretty(pg_total_relation_size('public.pending_signups')) AS size;
ROLLBACK;
