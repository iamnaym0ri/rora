-- Migration 70 verify (read-only): the column, its CHECK, its comment, grants and RLS unchanged, no value set yet.
SELECT 'column', column_name, data_type, is_nullable, column_default IS NULL AS no_default
  FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'push_installations' AND column_name = 'apns_environment';
SELECT 'check', conname, convalidated, pg_get_constraintdef(oid)
  FROM pg_constraint WHERE conrelid = 'public.push_installations'::regclass AND conname = 'push_installations_apns_environment_check';
SELECT 'comment' AS tag, col_description('public.push_installations'::regclass,
  (SELECT attnum FROM pg_attribute WHERE attrelid = 'public.push_installations'::regclass AND attname = 'apns_environment')) IS NOT NULL AS has_comment;
SELECT 'grants', grantee, string_agg(privilege_type, ',' ORDER BY privilege_type)
  FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'push_installations' GROUP BY grantee ORDER BY grantee;
SELECT 'service_role_column', string_agg(privilege_type, ',' ORDER BY privilege_type)
  FROM information_schema.column_privileges WHERE table_schema = 'public' AND table_name = 'push_installations' AND column_name = 'apns_environment' AND grantee = 'service_role';
SELECT 'rls', relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid = 'public.push_installations'::regclass;
SELECT 'values', count(*) AS rows, count(apns_environment) AS set FROM public.push_installations;
SELECT 'indexes', count(*) FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'push_installations';
