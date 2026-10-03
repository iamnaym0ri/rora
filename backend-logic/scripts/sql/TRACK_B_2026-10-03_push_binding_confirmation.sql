-- Track B, Phase 8B follow-up: a push binding is delivered to only after the
-- request that wrote it has confirmed its session was still live.
--
-- docs/mobile/phase8b-notification-contract-v2.md r5, §8 (account boundaries).
--
-- Round 3 closed the logout/registration race with write-then-look: every
-- write that creates, re-labels or (from this change) transfers a binding is
-- followed by a fresh read of the writing session, and a request whose
-- session has ended undoes exactly its own write. The undo is two conditional
-- writes; when BOTH fail (the database or PostgREST unavailable at that
-- moment), the binding stayed attached to a phone that had signed out and was
-- delivered to until its 90-day attachment expiry. A logged error was the
-- only trace.
--
-- From this change such a binding is never delivered to:
--   * the new code writes `binding_confirmed_at = NULL` in the same statement
--     that creates, attaches, transfers or re-labels a binding, and sets it
--     only after the look after the write has seen the session live;
--   * the dispatcher retries (never sends) a delivery whose binding is not
--     confirmed;
--   * `push_settle_unconfirmed_bindings_v1`, called by the dispatcher about
--     once a minute, settles a binding left unconfirmed for longer than its
--     minimum age: confirmed when the session that wrote it (`session_ref`) is
--     still live and the account's, detached (revision bump, which also
--     revokes its display credential) otherwise. Durable: the decision is
--     taken from the rows, not from the request that failed.
--
-- Existing rows and rows written by code that predates this change are
-- confirmed (the column's default), which is exactly today's behaviour.
--
-- ADDITIVE: one nullable column with a non-volatile default (catalog-only, no
-- rewrite), one small partial index, one function. Not personal data: a
-- timestamp on the installation row, purged with it. Grants: the table's are
-- unchanged (service_role only); the function is EXECUTE for service_role only.
--
-- Rollback: TRACK_B_2026-10-03_push_binding_confirmation.rollback.sql. The code
-- tolerates the column's and the function's absence (it then writes and
-- delivers as before this change).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_push_binding_confirmation.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.push_installations
  ADD COLUMN IF NOT EXISTS binding_confirmed_at timestamptz DEFAULT now();

COMMENT ON COLUMN public.push_installations.binding_confirmed_at IS
  'When the request that last created, attached, transferred or re-labelled this binding confirmed, after its write, that its session was still live. NULL: not confirmed; the dispatcher does not send to it and push_settle_unconfirmed_bindings_v1 settles it.';

CREATE INDEX IF NOT EXISTS push_installations_unconfirmed_idx
  ON public.push_installations (last_seen_at)
  WHERE binding_confirmed_at IS NULL AND user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.push_settle_unconfirmed_bindings_v1(
  p_min_age_seconds integer DEFAULT 120,
  p_limit integer DEFAULT 200
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_confirmed integer := 0;
  v_detached integer := 0;
  v_count integer;
  r record;
BEGIN
  FOR r IN
    SELECT i.installation_id, i.attachment_revision, i.user_id, i.session_ref
      FROM public.push_installations i
     WHERE i.user_id IS NOT NULL
       AND i.binding_confirmed_at IS NULL
       AND i.last_seen_at < now() - make_interval(secs => GREATEST(COALESCE(p_min_age_seconds, 120), 30))
     ORDER BY i.last_seen_at
     LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 200), 1000))
       -- NO KEY: the updates below change no referenced key, so concurrent
       -- push_deliveries inserts (their foreign-key checks) are not blocked.
       FOR NO KEY UPDATE SKIP LOCKED
  LOOP
    IF r.session_ref IS NOT NULL AND EXISTS (
         SELECT 1 FROM public.session s
          WHERE s.sid = r.session_ref
            AND s.expire > now()
            AND (s.sess -> 'user' ->> 'id') = r.user_id::text) THEN
      -- The session that wrote the binding is still live and still this
      -- account's: only the confirmation was lost.
      UPDATE public.push_installations
         SET binding_confirmed_at = now()
       WHERE installation_id = r.installation_id
         AND attachment_revision = r.attachment_revision
         AND user_id = r.user_id
         AND binding_confirmed_at IS NULL;
      GET DIAGNOSTICS v_count = ROW_COUNT;
      v_confirmed := v_confirmed + v_count;
    ELSE
      -- Written by a session that has ended (or by none): the phone it came
      -- from signed out while the binding was being written.
      UPDATE public.push_installations
         SET user_id = NULL,
             attached_at = NULL,
             detached_at = now(),
             detached_reason = 'binding_unconfirmed',
             attachment_revision = attachment_revision + 1
       WHERE installation_id = r.installation_id
         AND attachment_revision = r.attachment_revision
         AND user_id = r.user_id
         AND binding_confirmed_at IS NULL;
      GET DIAGNOSTICS v_count = ROW_COUNT;
      v_detached := v_detached + v_count;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('confirmed', v_confirmed, 'detached', v_detached);
END;
$$;

COMMENT ON FUNCTION public.push_settle_unconfirmed_bindings_v1(integer, integer) IS
  'Settles push bindings left unconfirmed past a minimum age (30 s floor): confirmed when the writing session is live and the account''s, detached otherwise. Called by the push dispatcher.';

REVOKE ALL ON FUNCTION public.push_settle_unconfirmed_bindings_v1(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_settle_unconfirmed_bindings_v1(integer, integer) TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
