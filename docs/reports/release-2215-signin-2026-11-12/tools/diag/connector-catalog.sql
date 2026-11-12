-- Release 2.2.15 diagnosis D (2): the connector table the disconnect function also cleans. Catalog + aggregate counts only.
BEGIN TRANSACTION READ ONLY;
SELECT column_name, data_type FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'user_connectors' ORDER BY ordinal_position;
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.user_connectors'::regclass ORDER BY 1;
SELECT connector_type, connector_key, count(*) FROM public.user_connectors WHERE connector_type = 'social' GROUP BY 1, 2 ORDER BY 1, 2;
SELECT provider, count(*) FROM public.oauth_identities GROUP BY 1 ORDER BY 1;
-- Other database functions that still carry a google/discord-only provider list.
SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND pg_get_functiondef(p.oid) ~* $$'google'\s*,\s*'discord'$$ ORDER BY 1;
ROLLBACK;
