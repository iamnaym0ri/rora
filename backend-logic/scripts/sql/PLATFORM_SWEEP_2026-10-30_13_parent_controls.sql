-- PLATFORM-SWEEP 13 — parent controls, time use and the data log (PS-AGE-API-904
-- part 2; Texas SCOPE §509.054 and §509.103; owner option A). Requires 12.
-- Pre-approved (A3). SENSITIVE (listed separately): a known minor's daily
-- usage time and the settings a linked parent locks.
--
-- WHAT
--   public.parent_link_controls: one row per ACTIVE link: the settings the
--     parent set (settings_locks, flat paths such as privacy.directMessagePolicy;
--     any value an adult account can choose: owner decision 30 Oct, the
--     backend checks the values), restore_on_end (for every value LOOSER than
--     the 16-17 default: the path and that default) and the daily limit
--     (15..1440 minutes, step 15).
--     Changed only by parent_link_controls_v1 (revision compare-and-set, the
--     operation record in parent_link_events in the same transaction).
--   public.account_usage_days / account_usage_sessions: a supervised teen's
--     foreground time per local day (the IANA zone of the heartbeat).
--     record_usage_beat_v1 credits at most the time since that session's
--     previous heartbeat, capped at 60 s: a repeat or a burst adds nothing; a
--     gap over 300 s marks the day incomplete. Nothing is recorded for an
--     account without an active link (as the teen).
--   parent_link_record_v1: the parent's data review / download (no operation)
--     and data deletion (with its operation record) events.
--   parent_link_closed_cleanup (AFTER UPDATE on parent_links): when a link
--     ends, for ANY reason, every loosened setting returns to the 16-17 default
--     (restore_on_end written into the teen's rora_main_settings document in the
--     same transaction), then its controls and the teen's usage records are
--     deleted. SENSITIVE: it writes an existing table (rora_main_settings),
--     only the restore paths, only toward the default.
--   Retention: usage older than 30 days is deleted by essential.parent_links.
--   Every table: RLS on, no policy; service_role SELECT only (changes go
--   through the functions; the cleanup deletes as the definer); user ids →
--   rora ON DELETE CASCADE (deletion manifest PURGE).
-- No existing row is read or written.
--
-- Rollback (data-preserving): ..._13_parent_controls.rollback.sql refuses while
-- any controls or usage row exists, otherwise drops the trigger, functions and tables.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF to_regclass('public.parent_links') IS NULL OR to_regclass('public.parent_link_events') IS NULL THEN
    RAISE EXCEPTION 'parent_controls prerequisite missing: apply migration 12 first';
  END IF;
  IF to_regclass('public.rora_main_settings') IS NULL THEN
    RAISE EXCEPTION 'parent_controls prerequisite missing: rora_main_settings';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.parent_link_controls (
  link_id uuid PRIMARY KEY REFERENCES public.parent_links(id) ON DELETE CASCADE,
  teen_user_id bigint NOT NULL UNIQUE REFERENCES public.rora(id) ON DELETE CASCADE,
  settings_locks jsonb NOT NULL DEFAULT '{}'::jsonb CONSTRAINT parent_link_controls_locks CHECK (jsonb_typeof(settings_locks) = 'object' AND pg_column_size(settings_locks) <= 4096),
  -- [{"path": ["privacy", "directMessagePolicy"], "value": "friends"}, ...]: written back when the link ends.
  restore_on_end jsonb NOT NULL DEFAULT '[]'::jsonb CONSTRAINT parent_link_controls_restore CHECK (jsonb_typeof(restore_on_end) = 'array' AND pg_column_size(restore_on_end) <= 4096),
  daily_limit_minutes integer CONSTRAINT parent_link_controls_limit CHECK (daily_limit_minutes IS NULL OR (daily_limit_minutes BETWEEN 15 AND 1440 AND daily_limit_minutes % 15 = 0)),
  revision integer NOT NULL DEFAULT 1 CONSTRAINT parent_link_controls_revision CHECK (revision >= 1),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS parent_link_controls_limited ON public.parent_link_controls (teen_user_id) WHERE daily_limit_minutes IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.account_usage_days (
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  usage_day date NOT NULL,
  time_zone text NOT NULL CONSTRAINT account_usage_days_zone CHECK (char_length(time_zone) BETWEEN 1 AND 64),
  seconds integer NOT NULL DEFAULT 0 CONSTRAINT account_usage_days_seconds CHECK (seconds BETWEEN 0 AND 86400),
  gap boolean NOT NULL DEFAULT false,
  last_beat_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, usage_day)
);
CREATE INDEX IF NOT EXISTS account_usage_days_retention ON public.account_usage_days (usage_day);
CREATE TABLE IF NOT EXISTS public.account_usage_sessions (
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  last_beat_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, session_id)
);
CREATE INDEX IF NOT EXISTS account_usage_sessions_retention ON public.account_usage_sessions (last_beat_at);

ALTER TABLE public.parent_link_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_usage_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_usage_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_link_controls, public.account_usage_days, public.account_usage_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.parent_link_controls, public.account_usage_days, public.account_usage_sessions TO service_role;

-- Controls: (outcome, controls, answer_status, answer):
--   applied | replayed | conflict (this operation id, another request) | not_found (not this
--   parent's link) | not_active (the link isn't active; controls = null) | revision_conflict
--   (controls = the current row, so the client can redraw).
CREATE OR REPLACE FUNCTION public.parent_link_controls_v1(p_actor bigint, p_operation uuid, p_request_hash text, p_link uuid,
    p_revision integer, p_locks jsonb, p_limit integer, p_detail jsonb DEFAULT '{}'::jsonb, p_restore jsonb DEFAULT '[]'::jsonb)
 RETURNS TABLE(outcome text, controls jsonb, answer_status integer, answer jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  prior public.parent_link_events%ROWTYPE;
  link_now public.parent_links%ROWTYPE;
  row_now public.parent_link_controls%ROWTYPE;
  current_revision integer;
  out_answer jsonb;
BEGIN
  IF p_actor IS NULL OR p_operation IS NULL OR p_request_hash IS NULL THEN RAISE EXCEPTION 'parent_link_controls_v1: actor, operation and fingerprint are required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('parent-link-op:' || p_actor::text || ':' || p_operation::text, 0));
  SELECT * INTO prior FROM public.parent_link_events e WHERE e.actor_user_id = p_actor AND e.operation_id = p_operation;
  IF FOUND THEN
    IF prior.request_hash = p_request_hash THEN RETURN QUERY SELECT 'replayed'::text, NULL::jsonb, prior.answer_status, prior.answer; RETURN; END IF;
    RETURN QUERY SELECT 'conflict'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN;
  END IF;
  SELECT * INTO link_now FROM public.parent_links l WHERE l.id = p_link FOR UPDATE;
  IF NOT FOUND OR link_now.parent_user_id <> p_actor THEN RETURN QUERY SELECT 'not_found'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN; END IF;
  IF link_now.state <> 'active' THEN RETURN QUERY SELECT 'not_active'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN; END IF;
  SELECT * INTO row_now FROM public.parent_link_controls c WHERE c.link_id = p_link FOR UPDATE;
  current_revision := CASE WHEN FOUND THEN row_now.revision ELSE 0 END;
  IF p_revision IS DISTINCT FROM current_revision THEN
    RETURN QUERY SELECT 'revision_conflict'::text, CASE WHEN current_revision = 0 THEN NULL ELSE to_jsonb(row_now) END, NULL::integer, NULL::jsonb; RETURN;
  END IF;
  INSERT INTO public.parent_link_controls (link_id, teen_user_id, settings_locks, restore_on_end, daily_limit_minutes, revision, updated_at)
  VALUES (p_link, link_now.teen_user_id, coalesce(p_locks, '{}'::jsonb), coalesce(p_restore, '[]'::jsonb), p_limit, 1, now())
  ON CONFLICT (link_id) DO UPDATE SET settings_locks = excluded.settings_locks, restore_on_end = excluded.restore_on_end, daily_limit_minutes = excluded.daily_limit_minutes,
    revision = public.parent_link_controls.revision + 1, updated_at = now()
  RETURNING * INTO row_now;
  out_answer := jsonb_build_object('controls', to_jsonb(row_now));
  INSERT INTO public.parent_link_events (link_id, actor_user_id, actor_role, kind, operation_id, request_hash, answer_status, answer, detail)
  VALUES (p_link, p_actor, 'parent', 'controls_changed', p_operation, p_request_hash, 200, out_answer, coalesce(p_detail, '{}'::jsonb));
  RETURN QUERY SELECT 'applied'::text, to_jsonb(row_now), 200, out_answer;
END $$;

-- A data event by the linked parent of an ACTIVE link: data_reviewed / data_downloaded (no
-- operation) or data_deleted (with its operation record, replay and conflict as above).
CREATE OR REPLACE FUNCTION public.parent_link_record_v1(p_actor bigint, p_link uuid, p_kind text, p_operation uuid DEFAULT NULL,
    p_request_hash text DEFAULT NULL, p_answer jsonb DEFAULT NULL, p_detail jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(outcome text, answer_status integer, answer jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  prior public.parent_link_events%ROWTYPE;
  link_now public.parent_links%ROWTYPE;
BEGIN
  IF p_kind NOT IN ('data_reviewed', 'data_downloaded', 'data_deleted') THEN RAISE EXCEPTION 'parent_link_record_v1: unknown kind %', p_kind; END IF;
  IF (p_kind = 'data_deleted') <> (p_operation IS NOT NULL AND p_request_hash IS NOT NULL) THEN RAISE EXCEPTION 'parent_link_record_v1: only a deletion carries an operation'; END IF;
  IF p_operation IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('parent-link-op:' || p_actor::text || ':' || p_operation::text, 0));
    SELECT * INTO prior FROM public.parent_link_events e WHERE e.actor_user_id = p_actor AND e.operation_id = p_operation;
    IF FOUND THEN
      IF prior.request_hash = p_request_hash THEN RETURN QUERY SELECT 'replayed'::text, prior.answer_status, prior.answer; RETURN; END IF;
      RETURN QUERY SELECT 'conflict'::text, NULL::integer, NULL::jsonb; RETURN;
    END IF;
  END IF;
  SELECT * INTO link_now FROM public.parent_links l WHERE l.id = p_link FOR SHARE;
  IF NOT FOUND OR link_now.parent_user_id <> p_actor THEN RETURN QUERY SELECT 'not_found'::text, NULL::integer, NULL::jsonb; RETURN; END IF;
  IF link_now.state <> 'active' THEN RETURN QUERY SELECT 'not_active'::text, NULL::integer, NULL::jsonb; RETURN; END IF;
  INSERT INTO public.parent_link_events (link_id, actor_user_id, actor_role, kind, operation_id, request_hash, answer_status, answer, detail)
  VALUES (p_link, p_actor, 'parent', p_kind, p_operation, p_request_hash, CASE WHEN p_operation IS NULL THEN NULL ELSE 200 END,
    CASE WHEN p_operation IS NULL THEN NULL ELSE coalesce(p_answer, '{}'::jsonb) END, coalesce(p_detail, '{}'::jsonb));
  RETURN QUERY SELECT 'applied'::text, CASE WHEN p_operation IS NULL THEN NULL ELSE 200 END, CASE WHEN p_operation IS NULL THEN NULL ELSE coalesce(p_answer, '{}'::jsonb) END;
END $$;

-- One foreground heartbeat of a supervised teen: (recorded, day, seconds_today, zone).
-- p_zone must be a valid IANA zone (the backend checks it and passes 'UTC' otherwise).
-- (The output names differ from the table's columns, so no reference is ambiguous.)
CREATE OR REPLACE FUNCTION public.record_usage_beat_v1(p_user bigint, p_session uuid, p_zone text)
 RETURNS TABLE(recorded boolean, day date, seconds_today integer, zone text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  prev timestamptz;
  credit integer := 0;
  is_gap boolean := false;
  day_now date;
  total integer;
BEGIN
  IF p_user IS NULL OR p_session IS NULL OR p_zone IS NULL THEN RAISE EXCEPTION 'record_usage_beat_v1: user, session and zone are required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.parent_links l WHERE l.teen_user_id = p_user AND l.state = 'active') THEN
    RETURN QUERY SELECT false, NULL::date, NULL::integer, p_zone; RETURN;
  END IF;
  day_now := (now() AT TIME ZONE p_zone)::date;
  -- One heartbeat at a time per account: the credit is measured against the session's previous one.
  PERFORM pg_advisory_xact_lock(hashtextextended('usage-beat:' || p_user::text, 0));
  SELECT s.last_beat_at INTO prev FROM public.account_usage_sessions s WHERE s.user_id = p_user AND s.session_id = p_session;
  IF prev IS NOT NULL THEN
    credit := least(60, greatest(0, floor(extract(epoch FROM now() - prev))))::integer;
    is_gap := now() - prev > interval '300 seconds';
  END IF;
  INSERT INTO public.account_usage_sessions (user_id, session_id, last_beat_at) VALUES (p_user, p_session, now())
  ON CONFLICT (user_id, session_id) DO UPDATE SET last_beat_at = greatest(public.account_usage_sessions.last_beat_at, excluded.last_beat_at);
  INSERT INTO public.account_usage_days (user_id, usage_day, time_zone, seconds, gap, last_beat_at)
  VALUES (p_user, day_now, p_zone, credit, is_gap, now())
  ON CONFLICT (user_id, usage_day) DO UPDATE SET seconds = least(86400, public.account_usage_days.seconds + excluded.seconds),
    gap = public.account_usage_days.gap OR excluded.gap, time_zone = excluded.time_zone,
    last_beat_at = greatest(public.account_usage_days.last_beat_at, excluded.last_beat_at)
  RETURNING seconds INTO total;
  RETURN QUERY SELECT true, day_now, total, p_zone;
END $$;

-- When a link ends, for any reason: every loosened setting returns to the 16-17 default, then
-- its controls go and the teen's usage records go. Only settings paths under privacy or
-- verseSystem are ever written, and only from restore_on_end (the default for that path).
CREATE OR REPLACE FUNCTION public.parent_link_closed_cleanup_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  restore jsonb;
  item jsonb;
  doc jsonb;
  path text[];
BEGIN
  SELECT c.restore_on_end INTO restore FROM public.parent_link_controls c WHERE c.link_id = NEW.id;
  IF restore IS NOT NULL AND jsonb_array_length(restore) > 0 THEN
    SELECT s.settings INTO doc FROM public.rora_main_settings s WHERE s.user_id = NEW.teen_user_id FOR UPDATE;
    IF FOUND THEN
      FOR item IN SELECT * FROM jsonb_array_elements(restore) LOOP
        path := ARRAY(SELECT jsonb_array_elements_text(item -> 'path'));
        IF array_length(path, 1) BETWEEN 2 AND 3 AND path[1] IN ('privacy', 'verseSystem') AND item ? 'value' THEN
          doc := jsonb_set(coalesce(doc, '{}'::jsonb), path[1:1], coalesce(doc -> path[1], '{}'::jsonb), true);
          IF array_length(path, 1) = 3 THEN doc := jsonb_set(doc, path[1:2], coalesce(doc #> path[1:2], '{}'::jsonb), true); END IF;
          doc := jsonb_set(doc, path, item -> 'value', true);
        END IF;
      END LOOP;
      UPDATE public.rora_main_settings SET settings = doc, updated_at = now() WHERE user_id = NEW.teen_user_id;
    END IF;
  END IF;
  DELETE FROM public.parent_link_controls WHERE link_id = NEW.id;
  IF NOT EXISTS (SELECT 1 FROM public.parent_links l WHERE l.teen_user_id = NEW.teen_user_id AND l.state = 'active' AND l.id <> NEW.id) THEN
    DELETE FROM public.account_usage_days WHERE user_id = NEW.teen_user_id;
    DELETE FROM public.account_usage_sessions WHERE user_id = NEW.teen_user_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS parent_link_closed_cleanup ON public.parent_links;
CREATE TRIGGER parent_link_closed_cleanup AFTER UPDATE OF state ON public.parent_links
  FOR EACH ROW WHEN (OLD.state = 'active' AND NEW.state <> 'active')
  EXECUTE FUNCTION public.parent_link_closed_cleanup_v1();

-- Usage retention (30 days) and the profile-data deletion a parent asked for run as the definer.
CREATE OR REPLACE FUNCTION public.parent_link_usage_retention_v1()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  DELETE FROM public.account_usage_days WHERE usage_day < (now() AT TIME ZONE 'UTC')::date - 31;
  DELETE FROM public.account_usage_sessions WHERE last_beat_at < now() - interval '31 days';
$$;
CREATE OR REPLACE FUNCTION public.parent_link_delete_usage_v1(p_actor bigint, p_link uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE teen bigint;
BEGIN
  SELECT l.teen_user_id INTO teen FROM public.parent_links l WHERE l.id = p_link AND l.parent_user_id = p_actor AND l.state = 'active';
  IF teen IS NULL THEN RETURN false; END IF;
  DELETE FROM public.account_usage_days WHERE user_id = teen;
  DELETE FROM public.account_usage_sessions WHERE user_id = teen;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_usage_beat_v1(bigint, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_closed_cleanup_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_usage_retention_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_delete_usage_v1(bigint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_usage_beat_v1(bigint, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.parent_link_usage_retention_v1() TO service_role;
GRANT EXECUTE ON FUNCTION public.parent_link_delete_usage_v1(bigint, uuid) TO service_role;
COMMIT;
