-- PLATFORM-SWEEP 12 — the parent link (PS-AGE-API-904, Texas SCOPE Act ch. 509
-- verified-parent tools; owner option A, 30 Oct 2026: a mutual-consent adult
-- account link). Pre-approved (A3). SENSITIVE (listed separately): new tables
-- that relate a known minor's account to a parent's account and record who
-- did what, and a SECURITY DEFINER function that changes them.
--
-- WHAT
--   public.parent_links: one row per invitation, which becomes the link.
--     invited  — the teen's invitation (confirmation 1), open 7 days;
--     active   — the parent accepted (confirmation 2);
--     declined | cancelled | expired — closed before acceptance;
--     ended    — closed after acceptance (teen, parent or system).
--     One open (invited or active) row per teen (unique partial index).
--     Final states never change (the function moves only invited → active
--     and open → closed).
--   public.parent_link_events: the log both accounts read, and the
--     operation record. A write by an account carries its operation id, the
--     request's keyed fingerprint and the answer, written in the SAME
--     transaction as the change, so a retry of a lost answer is answered
--     from it and never changes anything twice. System events (expiry,
--     eligibility loss) carry no operation.
--   public.parent_link_apply_v1(...): every change, under one lock per
--     teen (one open link) and per parent (at most p_max active links),
--     with the operation record. Eligibility that needs the age signals and
--     the visitor's region is decided by the backend and passed in as
--     facts; the function re-checks state, ownership, expiry and capacity.
--   Both tables: user ids → rora ON DELETE CASCADE (the deletion manifest
--   classifies them PURGE), RLS on, no policy, service_role only.
-- No existing row is read or written.
--
-- Rollback (data-preserving): ..._12_parent_links.rollback.sql refuses while
-- any row exists, otherwise drops the function and both tables.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.parent_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teen_user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  parent_user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  parent_username_typed text NOT NULL CONSTRAINT parent_links_typed CHECK (char_length(parent_username_typed) BETWEEN 1 AND 40),
  state text NOT NULL DEFAULT 'invited' CONSTRAINT parent_links_state CHECK (state IN ('invited', 'active', 'declined', 'cancelled', 'expired', 'ended')),
  invite_region text NOT NULL CONSTRAINT parent_links_region CHECK (invite_region ~ '^US-[A-Z]{2}$'),
  teen_confirmed_at timestamptz NOT NULL DEFAULT now(),
  -- Exactly 168 hours whatever the session's time zone (a calendar '7 days' moves with daylight saving).
  invite_expires_at timestamptz NOT NULL DEFAULT now() + interval '168 hours',
  parent_confirmed_at timestamptz,
  closed_at timestamptz,
  closed_by text CONSTRAINT parent_links_closed_by CHECK (closed_by IS NULL OR closed_by IN ('teen', 'parent', 'system')),
  close_reason text CONSTRAINT parent_links_close_reason CHECK (close_reason IS NULL OR close_reason ~ '^[a-z_]{1,60}$'),
  revision integer NOT NULL DEFAULT 1 CONSTRAINT parent_links_revision CHECK (revision >= 1),
  CONSTRAINT parent_links_distinct CHECK (teen_user_id <> parent_user_id),
  -- Every side is IS NULL / IS NOT NULL or an equality on a NOT NULL column:
  -- no branch can pass on an unknown.
  CONSTRAINT parent_links_shape CHECK (
    (state = 'invited' AND parent_confirmed_at IS NULL AND closed_at IS NULL AND closed_by IS NULL AND close_reason IS NULL)
    OR (state = 'active' AND parent_confirmed_at IS NOT NULL AND closed_at IS NULL AND closed_by IS NULL AND close_reason IS NULL)
    OR (state IN ('declined', 'cancelled', 'expired') AND parent_confirmed_at IS NULL AND closed_at IS NOT NULL AND closed_by IS NOT NULL AND close_reason IS NOT NULL)
    OR (state = 'ended' AND parent_confirmed_at IS NOT NULL AND closed_at IS NOT NULL AND closed_by IS NOT NULL AND close_reason IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS parent_links_teen_open ON public.parent_links (teen_user_id) WHERE state IN ('invited', 'active');
CREATE INDEX IF NOT EXISTS parent_links_parent_open ON public.parent_links (parent_user_id) WHERE state IN ('invited', 'active');
CREATE INDEX IF NOT EXISTS parent_links_invite_expiry ON public.parent_links (invite_expires_at) WHERE state = 'invited';

CREATE TABLE IF NOT EXISTS public.parent_link_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES public.parent_links(id) ON DELETE CASCADE,
  actor_user_id bigint REFERENCES public.rora(id) ON DELETE CASCADE,
  actor_role text NOT NULL CONSTRAINT parent_link_events_role CHECK (actor_role IN ('teen', 'parent', 'system')),
  kind text NOT NULL CONSTRAINT parent_link_events_kind CHECK (kind IN ('invited', 'accepted', 'declined', 'cancelled', 'expired', 'ended',
    'controls_changed', 'data_reviewed', 'data_downloaded', 'data_deleted')),
  operation_id uuid,
  request_hash text CONSTRAINT parent_link_events_hash CHECK (request_hash IS NULL OR (request_hash ~ '^vfy\.[a-z0-9]+\.[a-z0-9][a-z0-9_.-]{0,31}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' AND char_length(request_hash) <= 512)),
  answer_status integer CONSTRAINT parent_link_events_status CHECK (answer_status IS NULL OR answer_status BETWEEN 200 AND 299),
  answer jsonb CONSTRAINT parent_link_events_answer CHECK (answer IS NULL OR (jsonb_typeof(answer) = 'object' AND pg_column_size(answer) <= 16384)),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CONSTRAINT parent_link_events_detail CHECK (jsonb_typeof(detail) = 'object' AND pg_column_size(detail) <= 4096),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- An operation record is whole (id, fingerprint, answer and an acting account) or absent;
  -- a system event has no actor and no operation.
  CONSTRAINT parent_link_events_operation_shape CHECK (
    ((operation_id IS NULL) = (request_hash IS NULL)) AND ((operation_id IS NULL) = (answer IS NULL)) AND ((operation_id IS NULL) = (answer_status IS NULL))
    AND (operation_id IS NULL OR actor_user_id IS NOT NULL)),
  CONSTRAINT parent_link_events_actor_shape CHECK ((actor_role = 'system') = (actor_user_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS parent_link_events_operation ON public.parent_link_events (actor_user_id, operation_id) WHERE operation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS parent_link_events_link ON public.parent_link_events (link_id, created_at DESC, id DESC);

ALTER TABLE public.parent_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_link_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_links, public.parent_link_events FROM PUBLIC, anon, authenticated;
-- The backend reads both tables; every change goes through parent_link_apply_v1.
GRANT SELECT ON public.parent_links, public.parent_link_events TO service_role;

-- One change and its operation record, atomically. Returns (outcome, link, answer_status, answer):
--   applied        — the change was made and recorded (link = the row after it);
--   replayed       — this account already completed this operation with the same
--                    request: its recorded answer (nothing changed now);
--   conflict       — this account used this operation id for a different request;
--   not_found      — no such link for this account in this role;
--   invitation_open — (invite) the teen already has an open invitation or link (link = it);
--   stale          — the link is not in the state this change needs (link = current);
--   expired        — (accept) the invitation's 7 days have passed: it is closed expired now;
--   eligibility_changed — (accept) the teen is no longer eligible: closed expired now;
--   capacity       — (accept) the parent already has p_max active links.
-- p_kind: invite | cancel | accept | decline | end (an account), expire | system_end (system: p_actor NULL).
CREATE OR REPLACE FUNCTION public.parent_link_apply_v1(p_actor bigint, p_operation uuid, p_request_hash text, p_kind text,
    p_link uuid, p_args jsonb DEFAULT '{}'::jsonb, p_answer jsonb DEFAULT NULL, p_max integer DEFAULT 5)
 RETURNS TABLE(outcome text, link jsonb, answer_status integer, answer jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  prior public.parent_link_events%ROWTYPE;
  row_now public.parent_links%ROWTYPE;
  role_now text;
  status_now integer;
  event_kind text;
  close_reason_now text;
BEGIN
  IF p_kind NOT IN ('invite', 'cancel', 'accept', 'decline', 'end', 'expire', 'system_end') THEN
    RAISE EXCEPTION 'parent_link_apply_v1: unknown kind %', p_kind;
  END IF;
  IF p_kind IN ('expire', 'system_end') THEN
    IF p_actor IS NOT NULL OR p_operation IS NOT NULL THEN RAISE EXCEPTION 'parent_link_apply_v1: a system change has no actor or operation'; END IF;
  ELSIF p_actor IS NULL OR p_operation IS NULL OR p_request_hash IS NULL THEN
    RAISE EXCEPTION 'parent_link_apply_v1: an account change needs its actor, operation id and fingerprint';
  END IF;

  IF p_actor IS NOT NULL THEN
    -- One completion per (account, operation id): a concurrent retry waits here.
    PERFORM pg_advisory_xact_lock(hashtextextended('parent-link-op:' || p_actor::text || ':' || p_operation::text, 0));
    SELECT * INTO prior FROM public.parent_link_events e WHERE e.actor_user_id = p_actor AND e.operation_id = p_operation;
    IF FOUND THEN
      IF prior.request_hash = p_request_hash THEN
        RETURN QUERY SELECT 'replayed'::text, NULL::jsonb, prior.answer_status, prior.answer; RETURN;
      END IF;
      RETURN QUERY SELECT 'conflict'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN;
    END IF;
  END IF;

  IF p_kind = 'invite' THEN
    -- One open link per teen: concurrent invitations serialize here (the unique index is the backstop).
    PERFORM pg_advisory_xact_lock(hashtextextended('parent-link-teen:' || p_actor::text, 0));
    SELECT * INTO row_now FROM public.parent_links l WHERE l.teen_user_id = p_actor AND l.state IN ('invited', 'active');
    IF FOUND THEN RETURN QUERY SELECT 'invitation_open'::text, to_jsonb(row_now), NULL::integer, NULL::jsonb; RETURN; END IF;
    INSERT INTO public.parent_links (teen_user_id, parent_user_id, parent_username_typed, invite_region)
    VALUES (p_actor, (p_args ->> 'parentUserId')::bigint, p_args ->> 'parentUsernameTyped', p_args ->> 'region')
    RETURNING * INTO row_now;
    role_now := 'teen'; status_now := 201; event_kind := 'invited';
  ELSE
    SELECT * INTO row_now FROM public.parent_links l WHERE l.id = p_link FOR UPDATE;
    IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN; END IF;
    role_now := CASE WHEN p_actor IS NULL THEN 'system' WHEN row_now.teen_user_id = p_actor THEN 'teen' WHEN row_now.parent_user_id = p_actor THEN 'parent' END;
    -- Who may do what: anyone else learns nothing (not_found).
    IF role_now IS NULL
       OR (p_kind = 'cancel' AND role_now <> 'teen')
       OR (p_kind IN ('accept', 'decline') AND role_now <> 'parent')
       OR (p_kind = 'end' AND role_now NOT IN ('teen', 'parent')) THEN
      RETURN QUERY SELECT 'not_found'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN;
    END IF;
    status_now := 200;
    IF p_kind IN ('cancel', 'accept', 'decline', 'expire') AND row_now.state <> 'invited' THEN
      RETURN QUERY SELECT 'stale'::text, to_jsonb(row_now), NULL::integer, NULL::jsonb; RETURN;
    END IF;
    IF p_kind IN ('end', 'system_end') AND row_now.state <> 'active' THEN
      RETURN QUERY SELECT 'stale'::text, to_jsonb(row_now), NULL::integer, NULL::jsonb; RETURN;
    END IF;

    IF p_kind = 'accept' THEN
      -- At most p_max active links per parent: concurrent acceptances serialize here.
      PERFORM pg_advisory_xact_lock(hashtextextended('parent-link-parent:' || p_actor::text, 0));
      IF row_now.invite_expires_at <= now() OR coalesce((p_args ->> 'teenEligible')::boolean, false) IS NOT TRUE THEN
        close_reason_now := CASE WHEN row_now.invite_expires_at <= now() THEN 'not_accepted' ELSE 'eligibility_changed' END;
        UPDATE public.parent_links SET state = 'expired', closed_at = now(), closed_by = 'system', close_reason = close_reason_now, revision = revision + 1
          WHERE id = row_now.id RETURNING * INTO row_now;
        INSERT INTO public.parent_link_events (link_id, actor_role, kind, detail) VALUES (row_now.id, 'system', 'expired', jsonb_build_object('reason', close_reason_now));
        RETURN QUERY SELECT (CASE WHEN close_reason_now = 'not_accepted' THEN 'expired' ELSE 'eligibility_changed' END)::text, to_jsonb(row_now), NULL::integer, NULL::jsonb; RETURN;
      END IF;
      IF (SELECT count(*) FROM public.parent_links l WHERE l.parent_user_id = p_actor AND l.state = 'active') >= p_max THEN
        RETURN QUERY SELECT 'capacity'::text, to_jsonb(row_now), NULL::integer, NULL::jsonb; RETURN;
      END IF;
      UPDATE public.parent_links SET state = 'active', parent_confirmed_at = now(), revision = revision + 1 WHERE id = row_now.id RETURNING * INTO row_now;
      event_kind := 'accepted';
    ELSIF p_kind = 'decline' THEN
      UPDATE public.parent_links SET state = 'declined', closed_at = now(), closed_by = 'parent', close_reason = 'parent_declined', revision = revision + 1
        WHERE id = row_now.id RETURNING * INTO row_now;
      event_kind := 'declined';
    ELSIF p_kind = 'cancel' THEN
      UPDATE public.parent_links SET state = 'cancelled', closed_at = now(), closed_by = 'teen', close_reason = 'teen_cancelled', revision = revision + 1
        WHERE id = row_now.id RETURNING * INTO row_now;
      event_kind := 'cancelled';
    ELSIF p_kind = 'expire' THEN
      close_reason_now := coalesce(p_args ->> 'reason', 'not_accepted');
      UPDATE public.parent_links SET state = 'expired', closed_at = now(), closed_by = 'system', close_reason = close_reason_now, revision = revision + 1
        WHERE id = row_now.id RETURNING * INTO row_now;
      event_kind := 'expired';
    ELSE -- end, system_end
      close_reason_now := CASE WHEN p_kind = 'system_end' THEN coalesce(p_args ->> 'reason', 'eligibility_changed') ELSE role_now || '_ended' END;
      UPDATE public.parent_links SET state = 'ended', closed_at = now(), closed_by = role_now, close_reason = close_reason_now, revision = revision + 1
        WHERE id = row_now.id RETURNING * INTO row_now;
      event_kind := 'ended';
    END IF;
  END IF;

  INSERT INTO public.parent_link_events (link_id, actor_user_id, actor_role, kind, operation_id, request_hash, answer_status, answer, detail)
  VALUES (row_now.id, p_actor, role_now, event_kind, p_operation, p_request_hash,
    CASE WHEN p_operation IS NULL THEN NULL ELSE status_now END,
    CASE WHEN p_operation IS NULL THEN NULL ELSE coalesce(p_answer, '{}'::jsonb) || jsonb_build_object('link', to_jsonb(row_now)) END,
    jsonb_strip_nulls(jsonb_build_object('reason', row_now.close_reason)));
  RETURN QUERY SELECT 'applied'::text, to_jsonb(row_now), CASE WHEN p_operation IS NULL THEN NULL ELSE status_now END,
    CASE WHEN p_operation IS NULL THEN NULL ELSE coalesce(p_answer, '{}'::jsonb) || jsonb_build_object('link', to_jsonb(row_now)) END;
END $$;
REVOKE ALL ON FUNCTION public.parent_link_apply_v1(bigint, uuid, text, text, uuid, jsonb, jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_apply_v1(bigint, uuid, text, text, uuid, jsonb, jsonb, integer) TO service_role;
COMMIT;
