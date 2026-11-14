-- Migration 53 (release 2.2.18, owner item 20: active / idle / offline in Verse DMs and Look Into). NEW TABLE ONLY:
-- no existing table, row, grant or function changes. Applied with the owner's approval in the 2.2.18 grant, BEFORE
-- the API (the 2.2.18 API also tolerates its absence: a heartbeat answers recorded:false and presence reads offline).
--
-- public.verse_persona_presence: one row per Verse persona that has sent a heartbeat or a message.
--   subaccount_id   the persona (verse_sub_accounts.id); ON DELETE CASCADE, so a purged persona's row goes with it.
--   state           'active' | 'idle', the last heartbeat's state.
--   seen_at         when the last heartbeat (or send) arrived; older than 2 minutes reads as offline.
--   last_active_at  the last 'active' heartbeat or send ("last active ..." while offline).
--
-- A separate table, not columns on verse_sub_accounts, on purpose:
--   - verse_sub_accounts is readable by anon and authenticated through the table API; presence must be readable only
--     through the API, which applies the owner's Main privacy.showOnlineStatus ("hidden"), blocks and restrictions;
--   - a heartbeat every 45 s per open Verse would fire verse_sub_accounts' six row triggers (media fences, cache
--     invalidation, the content write guard) for nothing.
-- So: RLS on with no policy, and only service_role holds any privilege, exactly SELECT/INSERT/UPDATE/DELETE (Supabase's
-- default privileges would also give it TRUNCATE/REFERENCES/TRIGGER, and anon/authenticated everything; all revoked).
-- It references a persona, not an account, so it is outside DELETION_MANIFEST; the cascade covers purge.
-- Verify: ..._53_verse_persona_presence.verify.sql. Rollback (API back on 2.2.17a, or tolerant 2.2.18): ..._53_….rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.verse_sub_accounts') IS NULL THEN RAISE EXCEPTION 'migration_53_persona_table_absent'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.verse_persona_presence (
  subaccount_id bigint PRIMARY KEY REFERENCES public.verse_sub_accounts(id) ON DELETE CASCADE,
  state text NOT NULL CONSTRAINT verse_persona_presence_state CHECK (state IN ('active', 'idle')),
  seen_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz
);
COMMENT ON TABLE public.verse_persona_presence IS
  'Release 2.2.18 item 20: a Verse persona''s last heartbeat (state, seen_at) and last activity. API (service_role) only; the API applies the owner''s showOnlineStatus, blocks and restrictions.';
ALTER TABLE public.verse_persona_presence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.verse_persona_presence FROM PUBLIC;
REVOKE ALL ON TABLE public.verse_persona_presence FROM anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.verse_persona_presence TO service_role;
COMMIT;
