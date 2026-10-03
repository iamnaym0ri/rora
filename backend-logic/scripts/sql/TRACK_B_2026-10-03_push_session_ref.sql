-- Track B, Phase 8B round 2: which session registered an installation.
--
-- docs/mobile/phase8b-notification-contract-v2.md r5, §8 (account boundaries).
--
-- Ending ONE session from the account-security page ("sign out that device",
-- DELETE /rora/main/account/sessions/:id) deleted the session but left the push
-- installation that session had registered attached. The phone that was signed
-- out kept receiving the account's notifications, and under protocol 2 its
-- display credential (bound to the installation, not the session) would keep
-- resolving names for up to 30 days.
--
-- The session blob cannot answer "which installation did this session
-- register": concurrent requests can erase the field (the D3 lost update), and
-- a website session never registers one, so a fallback of "detach every
-- device" would bring back the D3 bug for every ordinary browser revoke. The
-- installation row therefore records the session that last registered it, as
-- the session store's own row key (a domain-separated SHA-256 lookup hash of
-- the random session id, `protectedSessionStore.sessionRowKey`, never the raw
-- id). Revoking a session
-- detaches exactly the installations that name it; revoking a browser session
-- detaches nothing. Logout uses it as a third carrier beside the session field
-- and the session-bound cookie.
--
-- ADDITIVE ONLY: a nullable column with no default (catalog-only, no rewrite).
-- Not personal data: an opaque hash that only identifies a session row; it is
-- purged with the installation row (deletion manifest: push_installations by
-- user_id; retention: retired rows are deleted). Grants are table-level
-- (service_role only), so no new grant.
--
-- Rollback: `alter table public.push_installations drop column session_ref;`
-- The code tolerates the column's absence (it then falls back to today's
-- carriers and leaves a revoked session's installation attached, as before).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_push_session_ref.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.push_installations
  ADD COLUMN IF NOT EXISTS session_ref text
    CONSTRAINT push_installations_session_ref_shape CHECK (session_ref IS NULL OR char_length(session_ref) BETWEEN 16 AND 128);

COMMENT ON COLUMN public.push_installations.session_ref IS
  'Row key (lookup hash) of the session that last registered this installation, so revoking that one session detaches exactly this device. Never the raw session id.';

COMMIT;

NOTIFY pgrst, 'reload schema';
