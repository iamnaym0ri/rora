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
--     Changed only by parent_link_controls_v1, which in ONE transaction, under
--     the link's row lock: checks the revision (compare-and-set), writes the
--     controls, writes the parent's values into the teen's rora_main_settings
--     document (and the parent's privacy choice for a loosened value, which the
--     live age guard guard_age_settings_v1 requires), returns a removed loosened
--     value to its default, and records the operation in parent_link_events
--     (iMac #1377 R1). Ending the link, a newer revision and an account purge
--     all take the same row lock, so none can interleave with a write.
--   public.account_usage_days / account_usage_sessions: a supervised teen's
--     foreground time per local day (the IANA zone of the heartbeat).
--     record_usage_beat_v1 credits at most the time since that session's
--     previous heartbeat, capped at 60 s: a repeat or a burst adds nothing; a
--     gap over 300 s marks the day incomplete. Nothing is recorded for an
--     account without an active link (as the teen).
--   parent_link_record_v1: the parent's data review / download events.
--   parent_link_delete_data_v1 (iMac #1377 R2): the parent's data deletion:
--     operation check, link lock, the child-safety legal hold check, the
--     erasure and its operation record, all in one transaction.
--   parent_link_operation_v1: an operation's status for the caller; while an
--     operation under that id is running it answers in_progress, so an absent
--     record means nothing was changed under it.
--   parent_link_closed_cleanup (AFTER UPDATE on parent_links) and
--     parent_link_purged_cleanup (BEFORE DELETE, an active link removed by an
--     account purge): every loosened setting returns to the 16-17 default
--     (restore_on_end written into the teen's document in the same
--     transaction, the parent's choice records removed), then its controls and
--     the teen's usage records are deleted. When the teen's own account is
--     being purged, its settings go with it and nothing is restored.
--     SENSITIVE: they write existing tables (rora_main_settings and
--     privacy_choices), only the parent-controlled paths.
--   Retention: usage older than 30 days is deleted by essential.parent_links.
--   Every table: RLS on, no policy; service_role SELECT only (changes go
--   through the functions; the cleanup deletes as the definer); user ids →
--   rora ON DELETE CASCADE (deletion manifest PURGE).
-- Applying it reads or writes no existing row; the functions above write existing
-- tables (rora, user_profiles, rora_main_settings, privacy_choices) only when called.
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
  IF to_regclass('public.rora_main_settings') IS NULL OR to_regclass('public.privacy_choices') IS NULL OR to_regclass('public.user_profiles') IS NULL THEN
    RAISE EXCEPTION 'parent_controls prerequisite missing: rora_main_settings, privacy_choices or user_profiles';
  END IF;
  IF to_regprocedure('public.account_child_safety_hold_v1(bigint)') IS NULL THEN
    RAISE EXCEPTION 'parent_controls prerequisite missing: account_child_safety_hold_v1 (CHILD-SAFETY-L1, release 1)';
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

-- The parent's values in the teen's settings document (internal: called only by the functions
-- below, in their transaction). p_writes: [{"path": [...], "value": v}], only privacy.* and
-- verseSystem.data.* paths. p_choices: {dotted path: value} for each value the parent LOOSENED:
-- recorded as the parent's privacy choice (source parent_link_v1) before the document is written,
-- because the live age guard (guard_age_settings_v1) refuses a protective account's looser value
-- without one. p_released: dotted paths whose parent choice record is removed. p_create: create
-- the document when the teen has none (the controls write; never during a purge). The document's
-- updated_at moves, so every compare-and-set settings writer that read it before (the teen's own
-- save, the services' read-modify-write) is refused and re-reads. Returns whether it wrote.
CREATE OR REPLACE FUNCTION public.parent_link_settings_write_v1(p_teen bigint, p_writes jsonb, p_choices jsonb, p_released text[], p_create boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  item jsonb;
  dotted text;
  segs text[];
  doc jsonb;
  guarded constant text[] := ARRAY['privacy.profileVisibility', 'privacy.directMessagePolicy', 'privacy.friendRequestPolicy',
    'verseSystem.data.allowPersonalization', 'verseSystem.data.allowTasteLearning', 'verseSystem.data.allowCooccurrenceLearning'];
BEGIN
  IF p_teen IS NULL OR jsonb_typeof(coalesce(p_writes, '[]'::jsonb)) <> 'array' OR jsonb_typeof(coalesce(p_choices, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'parent_link_settings_write_v1: teen, writes and choices are required';
  END IF;
  DELETE FROM public.privacy_choices c WHERE c.user_id = p_teen AND c.source = 'parent_link_v1' AND c.path = ANY(coalesce(p_released, '{}'::text[]));
  FOR dotted, item IN SELECT key, value FROM jsonb_each(coalesce(p_choices, '{}'::jsonb)) LOOP
    IF dotted = ANY(guarded) THEN
      INSERT INTO public.privacy_choices (user_id, path, value, source) VALUES (p_teen, dotted, item, 'parent_link_v1')
      ON CONFLICT (user_id, path) DO UPDATE SET value = excluded.value, chosen_at = clock_timestamp(), source = excluded.source;
    END IF;
  END LOOP;
  IF jsonb_array_length(coalesce(p_writes, '[]'::jsonb)) = 0 THEN RETURN false; END IF;
  IF p_create THEN
    INSERT INTO public.rora_main_settings (user_id, settings, updated_at) VALUES (p_teen, '{}'::jsonb, clock_timestamp()) ON CONFLICT (user_id) DO NOTHING;
  END IF;
  SELECT s.settings INTO doc FROM public.rora_main_settings s WHERE s.user_id = p_teen FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(p_writes) LOOP
    segs := ARRAY(SELECT jsonb_array_elements_text(item -> 'path'));
    IF NOT (item ? 'value' AND ((array_length(segs, 1) = 2 AND segs[1] = 'privacy') OR (array_length(segs, 1) = 3 AND segs[1] = 'verseSystem' AND segs[2] = 'data'))) THEN
      RAISE EXCEPTION 'parent_link_settings_write_v1: % is not a parent-controlled setting', array_to_string(segs, '.');
    END IF;
    doc := jsonb_set(coalesce(doc, '{}'::jsonb), segs[1:1], coalesce(doc -> segs[1], '{}'::jsonb), true);
    IF array_length(segs, 1) = 3 THEN doc := jsonb_set(doc, segs[1:2], coalesce(doc #> segs[1:2], '{}'::jsonb), true); END IF;
    doc := jsonb_set(doc, segs, item -> 'value', true);
  END LOOP;
  UPDATE public.rora_main_settings SET settings = doc, updated_at = clock_timestamp() WHERE user_id = p_teen;
  RETURN true;
END $$;

-- Controls: (outcome, controls, answer_status, answer):
--   applied | replayed | conflict (this operation id, another request) | not_found (not this
--   parent's link) | not_active (the link isn't active; controls = null) | revision_conflict
--   (controls = the current row, so the client can redraw).
-- On applied, in this one transaction: the controls row (revision + 1), every parent setting
-- value written into the teen's document, every previously loosened value the parent no longer
-- sets returned to its 16-17 default (and its choice record removed), and the operation record.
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
  current_revision integer := 0;
  old_locks jsonb := '{}'::jsonb;
  old_restore jsonb := '[]'::jsonb;
  locks jsonb := coalesce(p_locks, '{}'::jsonb);
  restore jsonb := coalesce(p_restore, '[]'::jsonb);
  new_paths text[];
  writes jsonb := '[]'::jsonb;
  choices jsonb;
  released text[] := '{}'::text[];
  restored text[] := '{}'::text[];
  k text;
  v jsonb;
  e jsonb;
  dotted text;
  wrote boolean;
  out_answer jsonb;
BEGIN
  IF p_actor IS NULL OR p_operation IS NULL OR p_request_hash IS NULL THEN RAISE EXCEPTION 'parent_link_controls_v1: actor, operation and fingerprint are required'; END IF;
  IF jsonb_typeof(locks) <> 'object' OR jsonb_typeof(restore) <> 'array' THEN RAISE EXCEPTION 'parent_link_controls_v1: locks must be an object and restore an array'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('parent-link-op:' || p_actor::text || ':' || p_operation::text, 0));
  SELECT * INTO prior FROM public.parent_link_events e2 WHERE e2.actor_user_id = p_actor AND e2.operation_id = p_operation;
  IF FOUND THEN
    IF prior.request_hash = p_request_hash THEN RETURN QUERY SELECT 'replayed'::text, NULL::jsonb, prior.answer_status, prior.answer; RETURN; END IF;
    RETURN QUERY SELECT 'conflict'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN;
  END IF;
  SELECT * INTO link_now FROM public.parent_links l WHERE l.id = p_link FOR UPDATE;
  IF NOT FOUND OR link_now.parent_user_id <> p_actor THEN RETURN QUERY SELECT 'not_found'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN; END IF;
  IF link_now.state <> 'active' THEN RETURN QUERY SELECT 'not_active'::text, NULL::jsonb, NULL::integer, NULL::jsonb; RETURN; END IF;
  SELECT * INTO row_now FROM public.parent_link_controls c WHERE c.link_id = p_link FOR UPDATE;
  IF FOUND THEN current_revision := row_now.revision; old_locks := row_now.settings_locks; old_restore := row_now.restore_on_end; END IF;
  IF p_revision IS DISTINCT FROM current_revision THEN
    RETURN QUERY SELECT 'revision_conflict'::text, CASE WHEN current_revision = 0 THEN NULL ELSE to_jsonb(row_now) END, NULL::integer, NULL::jsonb; RETURN;
  END IF;
  -- Every restore entry is one of the parent's setting values, in the settings document's shape
  -- (the backend computes it; checked here so the record that undoes a loosened value is sound).
  FOR e IN SELECT * FROM jsonb_array_elements(restore) LOOP
    dotted := array_to_string(ARRAY(SELECT jsonb_array_elements_text(e -> 'path')), '.');
    IF NOT (e ? 'value' AND locks ? dotted AND dotted NOT LIKE 'minorMode.%' AND (dotted ~ '^privacy\.[A-Za-z]+$' OR dotted ~ '^verseSystem\.data\.[A-Za-z]+$')) THEN
      RAISE EXCEPTION 'parent_link_controls_v1: restore entry % is not a parent setting', dotted;
    END IF;
  END LOOP;
  new_paths := ARRAY(SELECT array_to_string(ARRAY(SELECT jsonb_array_elements_text(r -> 'path')), '.') FROM jsonb_array_elements(restore) r);
  FOR k, v IN SELECT key, value FROM jsonb_each(locks) LOOP
    IF k NOT LIKE 'minorMode.%' THEN writes := writes || jsonb_build_array(jsonb_build_object('path', to_jsonb(string_to_array(k, '.')), 'value', v)); END IF;
  END LOOP;
  -- A value the parent loosened and no longer sets returns to the 16-17 default now (#1377 R1).
  FOR e IN SELECT * FROM jsonb_array_elements(coalesce(old_restore, '[]'::jsonb)) LOOP
    dotted := array_to_string(ARRAY(SELECT jsonb_array_elements_text(e -> 'path')), '.');
    IF NOT dotted = ANY(new_paths) THEN released := array_append(released, dotted); END IF;
    IF NOT locks ? dotted THEN
      writes := writes || jsonb_build_array(jsonb_build_object('path', e -> 'path', 'value', e -> 'value'));
      restored := array_append(restored, dotted);
    END IF;
  END LOOP;
  SELECT coalesce(jsonb_object_agg(np, locks -> np), '{}'::jsonb) INTO choices FROM unnest(new_paths) np;
  INSERT INTO public.parent_link_controls (link_id, teen_user_id, settings_locks, restore_on_end, daily_limit_minutes, revision, updated_at)
  VALUES (p_link, link_now.teen_user_id, locks, restore, p_limit, 1, now())
  ON CONFLICT (link_id) DO UPDATE SET settings_locks = excluded.settings_locks, restore_on_end = excluded.restore_on_end, daily_limit_minutes = excluded.daily_limit_minutes,
    revision = public.parent_link_controls.revision + 1, updated_at = now()
  RETURNING * INTO row_now;
  wrote := public.parent_link_settings_write_v1(link_now.teen_user_id, writes, choices, released, true);
  -- A removed setting lock with nothing left to write still moves the document's updated_at, so a
  -- teen's save that read the old locks is refused and re-reads.
  IF NOT wrote AND EXISTS (SELECT 1 FROM jsonb_object_keys(old_locks) ok WHERE ok NOT LIKE 'minorMode.%') THEN
    UPDATE public.rora_main_settings SET updated_at = clock_timestamp() WHERE user_id = link_now.teen_user_id;
  END IF;
  out_answer := jsonb_build_object('controls', to_jsonb(row_now));
  INSERT INTO public.parent_link_events (link_id, actor_user_id, actor_role, kind, operation_id, request_hash, answer_status, answer, detail)
  VALUES (p_link, p_actor, 'parent', 'controls_changed', p_operation, p_request_hash, 200, out_answer,
    coalesce(p_detail, '{}'::jsonb) || jsonb_build_object('restored', to_jsonb(restored)));
  RETURN QUERY SELECT 'applied'::text, to_jsonb(row_now), 200, out_answer;
END $$;

-- A data event by the linked parent of an ACTIVE link: data_reviewed / data_downloaded (no
-- operation). A deletion is parent_link_delete_data_v1 (its operation and its erasure together).
CREATE OR REPLACE FUNCTION public.parent_link_record_v1(p_actor bigint, p_link uuid, p_kind text, p_operation uuid DEFAULT NULL,
    p_request_hash text DEFAULT NULL, p_answer jsonb DEFAULT NULL, p_detail jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(outcome text, answer_status integer, answer jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  link_now public.parent_links%ROWTYPE;
BEGIN
  IF p_kind NOT IN ('data_reviewed', 'data_downloaded') THEN RAISE EXCEPTION 'parent_link_record_v1: unknown kind %', p_kind; END IF;
  IF p_operation IS NOT NULL OR p_request_hash IS NOT NULL OR p_answer IS NOT NULL THEN RAISE EXCEPTION 'parent_link_record_v1: a review carries no operation'; END IF;
  SELECT * INTO link_now FROM public.parent_links l WHERE l.id = p_link FOR SHARE;
  IF NOT FOUND OR link_now.parent_user_id <> p_actor THEN RETURN QUERY SELECT 'not_found'::text, NULL::integer, NULL::jsonb; RETURN; END IF;
  IF link_now.state <> 'active' THEN RETURN QUERY SELECT 'not_active'::text, NULL::integer, NULL::jsonb; RETURN; END IF;
  INSERT INTO public.parent_link_events (link_id, actor_user_id, actor_role, kind, detail)
  VALUES (p_link, p_actor, 'parent', p_kind, coalesce(p_detail, '{}'::jsonb));
  RETURN QUERY SELECT 'applied'::text, NULL::integer, NULL::jsonb;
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

-- A link's controls end: every loosened setting returns to the 16-17 default (p_restore), the
-- parent's choice records go, then its controls and (without another active link as the teen)
-- the teen's usage records. Only parent-controlled paths are written, only from restore_on_end.
CREATE OR REPLACE FUNCTION public.parent_link_release_v1(p_link uuid, p_teen bigint, p_restore boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  restore jsonb;
BEGIN
  SELECT c.restore_on_end INTO restore FROM public.parent_link_controls c WHERE c.link_id = p_link FOR UPDATE;
  IF p_restore AND restore IS NOT NULL AND jsonb_array_length(restore) > 0 THEN
    PERFORM public.parent_link_settings_write_v1(p_teen, restore, '{}'::jsonb,
      ARRAY(SELECT array_to_string(ARRAY(SELECT jsonb_array_elements_text(r -> 'path')), '.') FROM jsonb_array_elements(restore) r), false);
  END IF;
  DELETE FROM public.parent_link_controls WHERE link_id = p_link;
  IF NOT EXISTS (SELECT 1 FROM public.parent_links l WHERE l.teen_user_id = p_teen AND l.state = 'active' AND l.id <> p_link) THEN
    DELETE FROM public.account_usage_days WHERE user_id = p_teen;
    DELETE FROM public.account_usage_sessions WHERE user_id = p_teen;
  END IF;
END $$;

-- When a link ends, for any reason (AFTER UPDATE of its state), and when an ACTIVE link is
-- removed by an account purge (BEFORE DELETE, so its controls are still there; #1377 R1). If
-- the teen's own account is the one being purged, its settings go with it: nothing is restored.
CREATE OR REPLACE FUNCTION public.parent_link_closed_cleanup_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.parent_link_release_v1(OLD.id, OLD.teen_user_id, EXISTS (SELECT 1 FROM public.rora r WHERE r.id = OLD.teen_user_id));
    RETURN OLD;
  END IF;
  PERFORM public.parent_link_release_v1(NEW.id, NEW.teen_user_id, true);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS parent_link_closed_cleanup ON public.parent_links;
CREATE TRIGGER parent_link_closed_cleanup AFTER UPDATE OF state ON public.parent_links
  FOR EACH ROW WHEN (OLD.state = 'active' AND NEW.state <> 'active')
  EXECUTE FUNCTION public.parent_link_closed_cleanup_v1();
DROP TRIGGER IF EXISTS parent_link_purged_cleanup ON public.parent_links;
CREATE TRIGGER parent_link_purged_cleanup BEFORE DELETE ON public.parent_links
  FOR EACH ROW WHEN (OLD.state = 'active')
  EXECUTE FUNCTION public.parent_link_closed_cleanup_v1();

-- Usage retention (30 days), as the definer.
CREATE OR REPLACE FUNCTION public.parent_link_usage_retention_v1()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  DELETE FROM public.account_usage_days WHERE usage_day < (now() AT TIME ZONE 'UTC')::date - 31;
  DELETE FROM public.account_usage_sessions WHERE last_beat_at < now() - interval '31 days';
$$;

-- The parent's deletion of the teen's data (§509.103), #1377 R2: (outcome, answer_status, answer).
--   applied | replayed | conflict | not_found | not_active | held (a child-safety legal hold:
--   while known-content evidence about the account is preserved, its records stay as they are,
--   as the account purge does; nothing is written and nothing is recorded).
-- One transaction under the operation lock and the link's row lock: the replay/fingerprint check,
-- the authority check, the erasure and the operation record. A failure anywhere writes nothing;
-- an ended link or another request under the same id erases nothing. Never deletes the account,
-- its username or child-safety evidence (a separate store, no foreign key).
CREATE OR REPLACE FUNCTION public.parent_link_delete_data_v1(p_actor bigint, p_operation uuid, p_request_hash text, p_link uuid, p_scopes text[])
 RETURNS TABLE(outcome text, answer_status integer, answer jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  prior public.parent_link_events%ROWTYPE;
  link_now public.parent_links%ROWTYPE;
  scopes text[];
  teen bigint;
  out_answer jsonb;
BEGIN
  IF p_actor IS NULL OR p_operation IS NULL OR p_request_hash IS NULL THEN RAISE EXCEPTION 'parent_link_delete_data_v1: actor, operation and fingerprint are required'; END IF;
  scopes := ARRAY(SELECT DISTINCT x FROM unnest(coalesce(p_scopes, '{}'::text[])) x ORDER BY 1);
  IF cardinality(scopes) = 0 OR EXISTS (SELECT 1 FROM unnest(scopes) x WHERE x IS NULL OR x NOT IN ('avatar', 'profile_text', 'usage')) THEN
    RAISE EXCEPTION 'parent_link_delete_data_v1: scopes must be avatar, profile_text or usage';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('parent-link-op:' || p_actor::text || ':' || p_operation::text, 0));
  SELECT * INTO prior FROM public.parent_link_events e WHERE e.actor_user_id = p_actor AND e.operation_id = p_operation;
  IF FOUND THEN
    IF prior.request_hash = p_request_hash THEN RETURN QUERY SELECT 'replayed'::text, prior.answer_status, prior.answer; RETURN; END IF;
    RETURN QUERY SELECT 'conflict'::text, NULL::integer, NULL::jsonb; RETURN;
  END IF;
  SELECT * INTO link_now FROM public.parent_links l WHERE l.id = p_link FOR UPDATE;
  IF NOT FOUND OR link_now.parent_user_id <> p_actor THEN RETURN QUERY SELECT 'not_found'::text, NULL::integer, NULL::jsonb; RETURN; END IF;
  IF link_now.state <> 'active' THEN RETURN QUERY SELECT 'not_active'::text, NULL::integer, NULL::jsonb; RETURN; END IF;
  teen := link_now.teen_user_id;
  IF public.account_child_safety_hold_v1(teen) IS NOT NULL THEN RETURN QUERY SELECT 'held'::text, NULL::integer, NULL::jsonb; RETURN; END IF;
  IF 'profile_text' = ANY(scopes) THEN
    UPDATE public.rora a SET name = a.username WHERE a.id = teen;
    UPDATE public.user_profiles up SET bio = NULL WHERE up.user_id = teen;
  END IF;
  IF 'avatar' = ANY(scopes) THEN
    UPDATE public.user_profiles up SET profile_picture = NULL WHERE up.user_id = teen;
  END IF;
  IF 'usage' = ANY(scopes) THEN
    DELETE FROM public.account_usage_days WHERE user_id = teen;
    DELETE FROM public.account_usage_sessions WHERE user_id = teen;
  END IF;
  out_answer := jsonb_build_object('deleted', to_jsonb(scopes), 'notDeleted', '[]'::jsonb);
  INSERT INTO public.parent_link_events (link_id, actor_user_id, actor_role, kind, operation_id, request_hash, answer_status, answer, detail)
  VALUES (p_link, p_actor, 'parent', 'data_deleted', p_operation, p_request_hash, 200, out_answer, jsonb_build_object('scopes', to_jsonb(scopes)));
  RETURN QUERY SELECT 'applied'::text, 200, out_answer;
END $$;
DROP FUNCTION IF EXISTS public.parent_link_delete_usage_v1(bigint, uuid);

-- The caller's operation under an Idempotency-Key: (state, kind, answer_status, answer, created_at).
-- in_progress while a change under that id holds its operation lock (every parent-link change
-- takes it), recorded with the answer, or absent: then nothing was changed under that id.
CREATE OR REPLACE FUNCTION public.parent_link_operation_v1(p_actor bigint, p_operation uuid)
 RETURNS TABLE(state text, kind text, answer_status integer, answer jsonb, created_at timestamptz)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF p_actor IS NULL OR p_operation IS NULL THEN RAISE EXCEPTION 'parent_link_operation_v1: actor and operation are required'; END IF;
  IF NOT pg_try_advisory_xact_lock_shared(hashtextextended('parent-link-op:' || p_actor::text || ':' || p_operation::text, 0)) THEN
    RETURN QUERY SELECT 'in_progress'::text, NULL::text, NULL::integer, NULL::jsonb, NULL::timestamptz; RETURN;
  END IF;
  RETURN QUERY SELECT 'recorded'::text, e.kind, e.answer_status, e.answer, e.created_at FROM public.parent_link_events e
    WHERE e.actor_user_id = p_actor AND e.operation_id = p_operation;
  IF NOT FOUND THEN RETURN QUERY SELECT 'absent'::text, NULL::text, NULL::integer, NULL::jsonb, NULL::timestamptz; END IF;
END $$;

-- The settings save every compare-and-set writer uses (save_main_settings_choices_v1, live, not created
-- by a repo migration). #1387 R1: its "no row read" expectation (NULL) accepted any row another writer
-- had created since, so a teen's first save could overwrite a parent's values written by the controls
-- transaction above. Only that branch changes; the rest is the live text. Replaced only when the live
-- definition is exactly the reviewed one (md5 f4f6a57fe07e9f20b8e0bfd521b455f0, read 30 Oct) or already
-- this version; otherwise the migration stops (re-read and re-prove). Grants are kept (service_role only).
-- SENSITIVE: it changes an existing function every settings save goes through. Rollback restores the text.
DO $$
DECLARE cur text;
BEGIN
  IF to_regprocedure('public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[])') IS NULL THEN
    RAISE EXCEPTION 'parent_controls prerequisite missing: save_main_settings_choices_v1';
  END IF;
  cur := pg_get_functiondef('public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[])'::regprocedure);
  IF md5(replace(cur, chr(13), '')) <> 'f4f6a57fe07e9f20b8e0bfd521b455f0' AND position('#1387 R1' IN cur) = 0 THEN
    RAISE EXCEPTION 'save_main_settings_choices_v1 differs from the reviewed definition: re-read it and re-prove before applying 13';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.save_main_settings_choices_v1(p_user bigint, p_settings jsonb, p_expected timestamp with time zone, p_choices text[] DEFAULT '{}'::text[])
 RETURNS rora_main_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r public.rora_main_settings; p text; parts text[];
BEGIN
 IF p_expected IS NULL THEN
  -- #1387 R1: NULL means "the caller read no row". A row another writer created since (a linked
  -- parent's controls, a concurrent first save) is a stale read, refused like any stale timestamp,
  -- so the caller re-reads and re-applies. (A row without a timestamp, of which there are none live,
  -- is still accepted.)
  INSERT INTO public.rora_main_settings(user_id,settings,updated_at) VALUES(p_user,'{}',clock_timestamp()) ON CONFLICT DO NOTHING RETURNING * INTO r;
  IF NOT FOUND THEN
   SELECT * INTO r FROM public.rora_main_settings WHERE user_id=p_user FOR UPDATE;
   IF r.updated_at IS NOT NULL THEN RAISE EXCEPTION 'settings_changed_reload' USING ERRCODE='40001'; END IF;
  END IF;
  p_expected:=r.updated_at;
 END IF;
 SELECT * INTO r FROM public.rora_main_settings WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND OR r.updated_at IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'settings_changed_reload' USING ERRCODE='40001'; END IF;
 FOREACH p IN ARRAY p_choices LOOP
  IF p NOT IN ('privacy.profileVisibility','privacy.linkedAccountsVisibility','privacy.directMessagePolicy','privacy.friendRequestPolicy',
   'verseSystem.data.allowPersonalization','verseSystem.data.allowTasteLearning','verseSystem.data.allowCooccurrenceLearning') THEN CONTINUE; END IF;
  parts:=string_to_array(p,'.');
  IF p_settings #> parts IS NOT NULL THEN
   INSERT INTO public.privacy_choices(user_id,path,value,source) VALUES(p_user,p,p_settings #> parts,'settings_explicit_v1')
    ON CONFLICT(user_id,path) DO UPDATE SET value=EXCLUDED.value,chosen_at=clock_timestamp(),source=EXCLUDED.source;
  END IF;
 END LOOP;
 IF 'privacy.linkedAccountsVisibility'=ANY(p_choices) THEN
  UPDATE public.user_connectors SET metadata=jsonb_set(coalesce(metadata,'{}'),'{importAudience}',p_settings #> '{privacy,linkedAccountsVisibility}')
   WHERE user_id=p_user AND connector_type='social' AND connector_key='discord';
 END IF;
 UPDATE public.rora_main_settings SET settings=p_settings,updated_at=clock_timestamp() WHERE user_id=p_user RETURNING * INTO r;
 RETURN r;
END $function$;

REVOKE ALL ON FUNCTION public.parent_link_settings_write_v1(bigint, jsonb, jsonb, text[], boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.parent_link_release_v1(uuid, bigint, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_delete_data_v1(bigint, uuid, text, uuid, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_operation_v1(bigint, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_usage_beat_v1(bigint, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_closed_cleanup_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.parent_link_usage_retention_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.parent_link_delete_data_v1(bigint, uuid, text, uuid, text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.parent_link_operation_v1(bigint, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_usage_beat_v1(bigint, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.parent_link_usage_retention_v1() TO service_role;
COMMIT;
