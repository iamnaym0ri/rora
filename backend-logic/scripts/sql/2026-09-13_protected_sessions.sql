-- Protected sessions — the database side of `roraArch/services/protectedSessionStore.js`.
--
-- ADDITIVE and compatible with the running code: the table keeps its three
-- columns and every existing reader of `sess->'user'->>'id'` and
-- `sess->>'lastActivity'` keeps working, because the new store leaves exactly
-- those two keys in the clear and seals the rest.
--
-- 1. An expression index on the account id, so listing an account's sessions
--    and purging them is an index lookup instead of a scan of every row.
-- 2. A narrow role for the session store. Today the store connects as the
--    `postgres` superuser through DATABASE_URL. `rora_session_store` may only
--    read and write this one table, through one policy; it cannot read
--    accounts, messages or keys, and it has no BYPASSRLS. Its password is set
--    by `scripts/provisionSessionRole.mjs` in-process, never in SQL text.
BEGIN;

CREATE INDEX IF NOT EXISTS session_user_id_idx ON public.session ((sess->'user'->>'id'));
CREATE INDEX IF NOT EXISTS session_expire_idx ON public.session (expire);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rora_session_store') THEN
    CREATE ROLE rora_session_store LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
      CONNECTION LIMIT 12 PASSWORD NULL;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO rora_session_store;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.session TO rora_session_store;

-- `session` carries row security with no policies (service_role bypasses it).
-- This role does not bypass anything, so it needs one explicit policy.
DROP POLICY IF EXISTS session_store_rows ON public.session;
CREATE POLICY session_store_rows ON public.session
  FOR ALL TO rora_session_store USING (true) WITH CHECK (true);

COMMIT;
