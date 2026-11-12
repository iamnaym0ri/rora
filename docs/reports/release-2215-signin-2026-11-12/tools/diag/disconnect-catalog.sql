-- Release 2.2.15 diagnosis D: the production catalog for the disconnect function. Read only; catalog only (no rows of user data).
BEGIN TRANSACTION READ ONLY;
SELECT p.oid::regprocedure AS signature, pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS security_definer,
       p.proconfig AS config, p.proacl AS acl
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE p.proname = 'disconnect_oauth_identity_v1';
SELECT pg_get_functiondef(p.oid) FROM pg_proc p WHERE p.proname = 'disconnect_oauth_identity_v1';
SELECT conrelid::regclass AS tbl, conname, pg_get_constraintdef(oid) AS def
  FROM pg_constraint WHERE conrelid IN ('public.oauth_identities'::regclass) ORDER BY 1, 2;
SELECT column_name, data_type, is_nullable FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'oauth_identities' ORDER BY ordinal_position;
ROLLBACK;
