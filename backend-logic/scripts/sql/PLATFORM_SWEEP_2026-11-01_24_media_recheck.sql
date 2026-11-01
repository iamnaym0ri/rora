-- PLATFORM-SWEEP 24 (release 2.2, CS-6 item 5, PS-SAFE-API-912; contract cs6-recheck-2026-11-01.1): the rolling
-- re-check of stored media against the known-content lists (L1). Pre-approved (owner 28 Oct, A3). SENSITIVE in
-- effect, not in shape: once switched on it can suspend accounts (a match goes through the normal L1 match
-- handling), so it ships OFF and only the owner's grant switches it on (below). Additive: new tables and functions
-- only; no existing table, row, grant or RLS changes.
--
-- Why: a file cleared today can match a hash the providers add later, and the hosted APIs do not notify customers
-- when their lists change. So stored media is re-checked continuously at a low rate.
--
-- WHAT IT ADDS
--   media_recheck_control   one row: the SWITCH (mode 'off' | 'on', default 'off'), the current cycle, the batch
--                           size per tick and the minimum time between cycle starts. Cycle 1 is the first full pass.
--   media_recheck_mode_log  append-only: every mode change, with the owner's note and the database user.
--   media_recheck_items     one row per stored object (bucket, key) of the API's media buckets: the cycle it was
--                           last checked in, the outcome (clear | match | refused | excluded), retry state, and the
--                           time it was last opened (re-check on view). Location only, never content or a digest.
--   media_recheck_tick_v1(buckets, worker)   (service_role) the API's one call per scheduler tick. OFF: returns
--                           {mode:'off'} and does nothing at all. ON: starts or advances the cycle, adds new stored
--                           objects to the inventory, forgets objects that no longer exist, and claims a batch in
--                           priority order: opened since the cycle began, then media others can see (profile
--                           pictures, posts, personas, Verses, boards, Verse resources), then messages from the
--                           last 30 days, then other referenced media, then unreferenced objects; newest first in
--                           each. Deleted media (a removal fence, a deleted object record, or references that are
--                           all inactive) and media under a legal hold (child_safety_preserved_media in force) are
--                           EXCLUDED for the cycle, never sent to a matcher. A matched object is never claimed
--                           again (its case is with the operator).
--   finish_media_recheck_v1(...)             (service_role) only the claiming worker records the outcome; 'held'
--                           (a matcher or the stage could not answer) backs off and retries.
--   request_media_recheck_v1(bucket, key)    (service_role) re-check on view: an object opened while its last check
--                           predates the current cycle moves to the front. Never delays display (the API calls it in
--                           the background) and does nothing while OFF.
--   media_recheck_status_v1()                (service_role) mode, cycle and progress counts; never outcomes.
--
-- THE L1 OBJECT FENCE (byte authority; coordinator decision on #1630). A re-check that MATCHES an object withholds
-- that object at once, in the same transaction that records the outcome (finish_media_recheck_v1), whoever owns it
-- (also with no single owner, where no suspension hides it), and enqueues the existing durable CDN invalidation
-- (enqueue_media_invalidation_v1). Withhold-only: no byte is deleted (the sealed evidence is the preserved copy).
--   media_object_withholds      one row per withheld object: location, the matched bytes' sha256, when; and, once
--                               the operator releases it after review, when, by which database user and why.
--   media_object_withhold_events append-only history (review R5): one event per withhold and per release, with
--                               the actor, the digest or note and the time; a later withhold never erases it.
--   media_object_withholds_v1() (service_role) the active withholds as ONE scalar jsonb envelope (review R1):
--                               {contract, complete, count, items}; never a row set a gateway could truncate. The API
--                               (mediaArch/withheldObjects.js) trusts it only when complete and items = count, and
--                               refuses a withheld object; anything else is unknown and fails closed.
--   release_media_withhold_v1(bucket, key, note)   the operator's reversal after review: no API role can execute it
--                               (the database owner, in a direct session); it is recorded on the row.
--   set_media_recheck_mode_v1(mode, note[, batch, interval])   THE SWITCH. No API role can execute it: only the
--                           database owner, in the owner's grant session:
--                             SELECT public.set_media_recheck_mode_v1('on', '<grant reference: first full pass approved, covers PS-U.05>');
--                           Stopping it at any time:  SELECT public.set_media_recheck_mode_v1('off', '<reason>');
--
-- Locks: new objects only; lock_timeout 5s. Backfill: none (the inventory fills only while ON, in bounded batches).
-- Rollback: ..._24_media_recheck.rollback.sql (lock-first; refuses while ON, while a claim is in flight, or once the
-- switch has ever been used: then the switch, not a rollback, is the off path, and its log is kept).

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('public.media_recheck_items') IS NOT NULL OR to_regclass('public.media_object_withholds') IS NOT NULL
     OR to_regclass('public.media_object_withhold_events') IS NOT NULL THEN
    RAISE EXCEPTION 'migration 24: media_recheck_items already exists';
  END IF;
  IF to_regclass('storage.objects') IS NULL OR to_regclass('public.owned_media_objects') IS NULL
     OR to_regclass('public.media_storage_references') IS NULL OR to_regclass('public.media_storage_fences') IS NULL
     OR to_regclass('public.child_safety_preserved_media') IS NULL THEN
    RAISE EXCEPTION 'migration 24: a prerequisite table is missing (storage.objects, owned_media_objects, media_storage_references, media_storage_fences, child_safety_preserved_media)';
  END IF;
  IF to_regprocedure('public.enqueue_media_invalidation_v1()') IS NULL THEN
    RAISE EXCEPTION 'migration 24: enqueue_media_invalidation_v1() is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'migration 24: role service_role is missing';
  END IF;
END
$$;

CREATE TABLE public.media_recheck_control (
  singleton boolean PRIMARY KEY DEFAULT true CONSTRAINT media_recheck_control_singleton CHECK (singleton IS TRUE),
  mode text NOT NULL DEFAULT 'off' CONSTRAINT media_recheck_control_mode_check CHECK (mode IN ('off', 'on')),
  cycle integer NOT NULL DEFAULT 0 CONSTRAINT media_recheck_control_cycle_check CHECK (cycle >= 0),
  cycle_started_at timestamptz,
  cycle_completed_at timestamptz,
  batch_size integer NOT NULL DEFAULT 4 CONSTRAINT media_recheck_control_batch_check CHECK (batch_size BETWEEN 1 AND 20),
  min_cycle_interval interval NOT NULL DEFAULT interval '7 days'
    CONSTRAINT media_recheck_control_interval_check CHECK (min_cycle_interval >= interval '1 day'),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO public.media_recheck_control DEFAULT VALUES;

CREATE TABLE public.media_recheck_mode_log (
  id bigserial PRIMARY KEY,
  mode text NOT NULL CONSTRAINT media_recheck_mode_log_mode_check CHECK (mode IN ('off', 'on')),
  note text NOT NULL CONSTRAINT media_recheck_mode_log_note_check CHECK (length(btrim(note)) BETWEEN 8 AND 300),
  db_user text NOT NULL DEFAULT current_user,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE public.media_recheck_items (
  bucket text NOT NULL,
  object_key text NOT NULL,
  object_created_at timestamptz,
  checked_cycle integer NOT NULL DEFAULT 0,
  checked_at timestamptz,
  outcome text CONSTRAINT media_recheck_items_outcome_check CHECK (outcome IN ('clear', 'match', 'refused', 'excluded')),
  attempts integer NOT NULL DEFAULT 0 CONSTRAINT media_recheck_items_attempts_check CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  viewed_at timestamptz,
  claimed_at timestamptz,
  claimed_by text,
  PRIMARY KEY (bucket, object_key),
  CONSTRAINT media_recheck_items_claim_shape CHECK ((claimed_at IS NULL) = (claimed_by IS NULL))
);
CREATE INDEX media_recheck_items_due ON public.media_recheck_items (checked_cycle, next_attempt_at)
  WHERE outcome IS DISTINCT FROM 'match';

CREATE TABLE public.media_object_withholds (
  bucket text NOT NULL,
  object_key text NOT NULL,
  reason text NOT NULL DEFAULT 'known_content_match' CONSTRAINT media_object_withholds_reason_check CHECK (reason IN ('known_content_match')),
  content_sha256 text CONSTRAINT media_object_withholds_sha_check CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[a-f0-9]{64}$'),
  withheld_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  released_at timestamptz,
  released_by text,
  release_note text,
  PRIMARY KEY (bucket, object_key),
  CONSTRAINT media_object_withholds_release_shape CHECK ((released_at IS NULL) = (released_by IS NULL) AND (released_at IS NULL) = (release_note IS NULL))
);

-- Review R5: the history of every withhold and release. Append-only: no API role holds any privilege, and an update
-- or delete is refused for every role (the owner included) by the trigger below.
CREATE TABLE public.media_object_withhold_events (
  id bigserial PRIMARY KEY,
  bucket text NOT NULL,
  object_key text NOT NULL,
  event text NOT NULL CONSTRAINT media_object_withhold_events_event_check CHECK (event IN ('withheld', 'released')),
  content_sha256 text CONSTRAINT media_object_withhold_events_sha_check CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[a-f0-9]{64}$'),
  actor text NOT NULL CONSTRAINT media_object_withhold_events_actor_check CHECK (length(btrim(actor)) BETWEEN 1 AND 120),
  note text CONSTRAINT media_object_withhold_events_note_check CHECK (note IS NULL OR length(btrim(note)) BETWEEN 8 AND 300),
  at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT media_object_withhold_events_shape CHECK ((event = 'released') = (note IS NOT NULL))
);
CREATE INDEX media_object_withhold_events_object ON public.media_object_withhold_events (bucket, object_key, id);

CREATE FUNCTION public.media_object_withhold_events_append_only_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'media_object_withhold_events is append-only' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER media_object_withhold_events_append_only BEFORE UPDATE OR DELETE ON public.media_object_withhold_events
  FOR EACH ROW EXECUTE FUNCTION public.media_object_withhold_events_append_only_v1();

ALTER TABLE public.media_recheck_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_recheck_mode_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_recheck_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_object_withholds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_object_withhold_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_recheck_control, public.media_recheck_mode_log, public.media_recheck_items, public.media_object_withholds, public.media_object_withhold_events FROM PUBLIC;
REVOKE ALL ON public.media_recheck_control, public.media_recheck_mode_log, public.media_recheck_items, public.media_object_withholds, public.media_object_withhold_events FROM anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.media_object_withhold_events_id_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.media_object_withhold_events_id_seq FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.media_object_withhold_events_append_only_v1() FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.media_recheck_mode_log_id_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.media_recheck_mode_log_id_seq FROM anon, authenticated, service_role;

-- The switch: only the database owner (the grant session) can run it.
CREATE FUNCTION public.set_media_recheck_mode_v1(p_mode text, p_note text, p_batch_size integer DEFAULT NULL,
  p_min_cycle_interval interval DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.media_recheck_control;
BEGIN
  IF p_mode IS NULL OR p_mode NOT IN ('off', 'on') THEN
    RAISE EXCEPTION 'media_recheck_mode_invalid' USING ERRCODE = '22023';
  END IF;
  IF p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 8 AND 300 THEN
    RAISE EXCEPTION 'media_recheck_note_required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.media_recheck_control
     SET mode = p_mode,
         batch_size = coalesce(p_batch_size, batch_size),
         min_cycle_interval = coalesce(p_min_cycle_interval, min_cycle_interval),
         updated_at = clock_timestamp()
   WHERE singleton
  RETURNING * INTO c;
  INSERT INTO public.media_recheck_mode_log (mode, note) VALUES (p_mode, btrim(p_note));
  RETURN jsonb_build_object('mode', c.mode, 'cycle', c.cycle, 'batchSize', c.batch_size,
    'minCycleInterval', c.min_cycle_interval::text);
END $$;

CREATE FUNCTION public.media_recheck_tick_v1(p_buckets text[], p_worker text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.media_recheck_control;
  v_now timestamptz := clock_timestamp();
  item public.media_recheck_items;
  v_obj record;
  v_owner bigint;
  v_surface text;
  v_tier integer;
  v_out jsonb := '[]'::jsonb;
  v_excluded boolean;
BEGIN
  SELECT * INTO c FROM public.media_recheck_control WHERE singleton FOR UPDATE;
  IF NOT FOUND OR c.mode IS DISTINCT FROM 'on' THEN
    RETURN jsonb_build_object('mode', 'off');
  END IF;
  IF p_buckets IS NULL OR cardinality(p_buckets) NOT BETWEEN 1 AND 5
     OR EXISTS (SELECT 1 FROM unnest(p_buckets) b WHERE b IS NULL OR b !~ '^[a-z0-9][a-z0-9._-]{1,62}$' OR b = 'child-safety-evidence')
     OR p_worker IS NULL OR p_worker !~ '^[A-Za-z0-9._:-]{1,80}$' THEN
    RAISE EXCEPTION 'media_recheck_invalid' USING ERRCODE = '22023';
  END IF;

  -- The first full pass starts when the switch is first on; a later cycle starts once the previous one finished and
  -- the minimum interval since its start has passed.
  IF c.cycle = 0 THEN
    UPDATE public.media_recheck_control SET cycle = 1, cycle_started_at = v_now, cycle_completed_at = NULL, updated_at = v_now
     WHERE singleton RETURNING * INTO c;
  ELSIF c.cycle_completed_at IS NOT NULL AND c.cycle_started_at + c.min_cycle_interval <= v_now THEN
    UPDATE public.media_recheck_control SET cycle = c.cycle + 1, cycle_started_at = v_now, cycle_completed_at = NULL, updated_at = v_now
     WHERE singleton RETURNING * INTO c;
  END IF;

  -- Inventory: new stored objects (bounded per tick), and forget rows whose object is gone (deleted media).
  INSERT INTO public.media_recheck_items (bucket, object_key, object_created_at, next_attempt_at)
  SELECT o.bucket_id, o.name, o.created_at, v_now
    FROM storage.objects o
   WHERE o.bucket_id = ANY (p_buckets)
     AND o.name NOT LIKE '%.emptyFolderPlaceholder'
     AND NOT EXISTS (SELECT 1 FROM public.media_recheck_items i WHERE i.bucket = o.bucket_id AND i.object_key = o.name)
   ORDER BY o.created_at DESC NULLS LAST
   LIMIT 500
  ON CONFLICT DO NOTHING;
  DELETE FROM public.media_recheck_items i
   WHERE i.ctid IN (SELECT x.ctid FROM public.media_recheck_items x
                     WHERE x.claimed_at IS NULL
                       AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = x.bucket AND o.name = x.object_key)
                     LIMIT 200);

  -- Claim a batch in priority order; anything deleted or held is excluded for this cycle instead.
  FOR item IN
    SELECT i.* FROM public.media_recheck_items i
     WHERE i.bucket = ANY (p_buckets)
       AND i.checked_cycle < c.cycle
       AND i.outcome IS DISTINCT FROM 'match'
       AND i.next_attempt_at <= v_now
       AND (i.claimed_at IS NULL OR i.claimed_at < v_now - interval '10 minutes')
     ORDER BY (i.viewed_at IS NOT NULL) DESC,
              CASE
                WHEN EXISTS (SELECT 1 FROM public.media_storage_references r WHERE r.bucket = i.bucket AND r.object_key = i.object_key AND r.active
                               AND r.source_table IN ('user_profiles', 'verse_sub_accounts', 'rora_posts', 'verses', 'verse_boards', 'verse_resources')) THEN 0
                WHEN EXISTS (SELECT 1 FROM public.media_storage_references r WHERE r.bucket = i.bucket AND r.object_key = i.object_key AND r.active)
                     AND i.object_created_at > v_now - interval '30 days' THEN 1
                WHEN EXISTS (SELECT 1 FROM public.media_storage_references r WHERE r.bucket = i.bucket AND r.object_key = i.object_key AND r.active) THEN 2
                ELSE 3
              END,
              i.object_created_at DESC NULLS LAST
     LIMIT c.batch_size
     FOR UPDATE OF i SKIP LOCKED
  LOOP
    SELECT o.created_at, o.metadata INTO v_obj FROM storage.objects o WHERE o.bucket_id = item.bucket AND o.name = item.object_key;
    IF NOT FOUND THEN
      DELETE FROM public.media_recheck_items WHERE bucket = item.bucket AND object_key = item.object_key;
      CONTINUE;
    END IF;
    v_excluded :=
      EXISTS (SELECT 1 FROM public.media_storage_fences f WHERE f.bucket = item.bucket AND f.object_key = item.object_key AND f.state <> 'live')
      OR EXISTS (SELECT 1 FROM public.owned_media_objects m WHERE m.bucket = item.bucket AND m.object_key = item.object_key AND m.deleted_at IS NOT NULL)
      OR (EXISTS (SELECT 1 FROM public.media_storage_references r WHERE r.bucket = item.bucket AND r.object_key = item.object_key)
          AND NOT EXISTS (SELECT 1 FROM public.media_storage_references r WHERE r.bucket = item.bucket AND r.object_key = item.object_key AND r.active))
      OR EXISTS (SELECT 1 FROM public.child_safety_preserved_media p WHERE p.bucket = item.bucket AND p.object_key = item.object_key
                   AND p.preserve_until IS NOT NULL AND p.preserve_until > v_now);
    IF v_excluded THEN
      UPDATE public.media_recheck_items
         SET checked_cycle = c.cycle, checked_at = v_now, outcome = 'excluded', attempts = 0, viewed_at = NULL,
             claimed_at = NULL, claimed_by = NULL
       WHERE bucket = item.bucket AND object_key = item.object_key;
      CONTINUE;
    END IF;
    SELECT m.owner_user_id INTO v_owner FROM public.owned_media_objects m WHERE m.bucket = item.bucket AND m.object_key = item.object_key;
    IF v_owner IS NULL THEN
      SELECT min(r.owner_user_id) INTO v_owner FROM public.media_storage_references r
       WHERE r.bucket = item.bucket AND r.object_key = item.object_key AND r.active AND r.owner_user_id IS NOT NULL
      HAVING count(DISTINCT r.owner_user_id) = 1;
    END IF;
    SELECT r.source_table INTO v_surface FROM public.media_storage_references r
     WHERE r.bucket = item.bucket AND r.object_key = item.object_key AND r.active ORDER BY r.source_table LIMIT 1;
    UPDATE public.media_recheck_items
       SET claimed_at = v_now, claimed_by = p_worker, attempts = attempts + 1
     WHERE bucket = item.bucket AND object_key = item.object_key;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'bucket', item.bucket, 'objectKey', item.object_key, 'cycle', c.cycle,
      'ownerUserId', v_owner, 'surface', v_surface,
      'mime', nullif(v_obj.metadata->>'mimetype', ''), 'size', (v_obj.metadata->>'size')::bigint,
      'viewed', item.viewed_at IS NOT NULL, 'attempt', item.attempts + 1));
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM public.media_recheck_items i WHERE i.checked_cycle < c.cycle AND i.outcome IS DISTINCT FROM 'match')
     AND c.cycle_completed_at IS NULL THEN
    UPDATE public.media_recheck_control SET cycle_completed_at = v_now, updated_at = v_now WHERE singleton;
  END IF;
  RETURN jsonb_build_object('mode', 'on', 'cycle', c.cycle, 'items', v_out);
END $$;

CREATE FUNCTION public.finish_media_recheck_v1(p_bucket text, p_key text, p_worker text, p_cycle integer, p_outcome text,
  p_sha256 text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_now timestamptz := clock_timestamp(); n integer;
BEGIN
  IF p_outcome IS NULL OR p_outcome NOT IN ('clear', 'match', 'refused', 'held') OR p_cycle IS NULL OR p_cycle < 1
     OR (p_sha256 IS NOT NULL AND p_sha256 !~ '^[a-f0-9]{64}$') THEN
    RAISE EXCEPTION 'media_recheck_invalid' USING ERRCODE = '22023';
  END IF;
  IF p_outcome = 'held' THEN
    UPDATE public.media_recheck_items
       SET claimed_at = NULL, claimed_by = NULL,
           next_attempt_at = v_now + least(interval '24 hours', interval '5 minutes' * power(2, least(attempts, 9) - 1))
     WHERE bucket = p_bucket AND object_key = p_key AND claimed_by = p_worker AND checked_cycle < p_cycle;
  ELSE
    UPDATE public.media_recheck_items
       SET checked_cycle = p_cycle, checked_at = v_now, outcome = p_outcome, attempts = 0, viewed_at = NULL,
           claimed_at = NULL, claimed_by = NULL, next_attempt_at = v_now
     WHERE bucket = p_bucket AND object_key = p_key AND claimed_by = p_worker AND checked_cycle < p_cycle;
  END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  -- The object fence: the matched object is withheld in this same transaction (a re-withhold after a release).
  IF n = 1 AND p_outcome = 'match' THEN
    INSERT INTO public.media_object_withholds (bucket, object_key, content_sha256, withheld_at)
    VALUES (p_bucket, p_key, p_sha256, v_now)
    ON CONFLICT (bucket, object_key) DO UPDATE
      SET withheld_at = EXCLUDED.withheld_at, content_sha256 = coalesce(EXCLUDED.content_sha256, media_object_withholds.content_sha256),
          released_at = NULL, released_by = NULL, release_note = NULL;
    INSERT INTO public.media_object_withhold_events (bucket, object_key, event, content_sha256, actor, at)
    VALUES (p_bucket, p_key, 'withheld', p_sha256, 'recheck:' || p_worker, v_now);
    PERFORM public.enqueue_media_invalidation_v1();
  END IF;
  RETURN CASE WHEN n = 1 THEN 'recorded' ELSE 'stale' END;
END $$;

-- Review R1: ONE scalar jsonb value (not a row set a gateway could cap), counted and listed in the same statement
-- snapshot. Over 10,000 active withholds it says complete:false with no items, and the API refuses every byte path.
CREATE FUNCTION public.media_object_withholds_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH active AS (SELECT w.bucket, w.object_key FROM public.media_object_withholds w WHERE w.released_at IS NULL),
       n AS (SELECT count(*)::integer AS count FROM active)
  SELECT jsonb_build_object(
    'contract', 'media-withholds-v1',
    'complete', n.count <= 10000,
    'count', n.count,
    'items', CASE WHEN n.count <= 10000
                  THEN coalesce((SELECT jsonb_agg(jsonb_build_array(a.bucket, a.object_key) ORDER BY a.bucket, a.object_key) FROM active a), '[]'::jsonb)
                  ELSE '[]'::jsonb END)
  FROM n
$$;

CREATE FUNCTION public.release_media_withhold_v1(p_bucket text, p_key text, p_note text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 8 AND 300 THEN
    RAISE EXCEPTION 'media_withhold_note_required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.media_object_withholds
     SET released_at = clock_timestamp(), released_by = current_user, release_note = btrim(p_note)
   WHERE bucket = p_bucket AND object_key = p_key AND released_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 1 THEN
    INSERT INTO public.media_object_withhold_events (bucket, object_key, event, actor, note)
    VALUES (p_bucket, p_key, 'released', current_user, btrim(p_note));
  END IF;
  RETURN CASE WHEN n = 1 THEN 'released' ELSE 'not_withheld' END;
END $$;

CREATE FUNCTION public.request_media_recheck_v1(p_bucket text, p_key text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.media_recheck_control; v_checked integer; v_outcome text;
BEGIN
  SELECT * INTO c FROM public.media_recheck_control WHERE singleton;
  IF NOT FOUND OR c.mode IS DISTINCT FROM 'on' OR c.cycle < 1 THEN RETURN 'off'; END IF;
  IF p_bucket IS NULL OR p_bucket !~ '^[a-z0-9][a-z0-9._-]{1,62}$' OR p_bucket = 'child-safety-evidence'
     OR p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 1024 THEN
    RETURN 'unknown';
  END IF;
  SELECT checked_cycle, outcome INTO v_checked, v_outcome FROM public.media_recheck_items WHERE bucket = p_bucket AND object_key = p_key;
  IF FOUND THEN
    IF v_checked >= c.cycle OR v_outcome = 'match' THEN RETURN 'current'; END IF;
    UPDATE public.media_recheck_items SET viewed_at = coalesce(viewed_at, clock_timestamp())
     WHERE bucket = p_bucket AND object_key = p_key;
    RETURN 'queued';
  END IF;
  INSERT INTO public.media_recheck_items (bucket, object_key, object_created_at, viewed_at)
  SELECT o.bucket_id, o.name, o.created_at, clock_timestamp() FROM storage.objects o WHERE o.bucket_id = p_bucket AND o.name = p_key
  ON CONFLICT DO NOTHING;
  RETURN CASE WHEN FOUND THEN 'queued' ELSE 'unknown' END;
END $$;

CREATE FUNCTION public.media_recheck_status_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'mode', c.mode, 'cycle', c.cycle, 'cycleStartedAt', c.cycle_started_at, 'cycleCompletedAt', c.cycle_completed_at,
    'batchSize', c.batch_size, 'minCycleInterval', c.min_cycle_interval::text,
    'inventory', (SELECT count(*) FROM public.media_recheck_items),
    'checkedThisCycle', (SELECT count(*) FROM public.media_recheck_items i WHERE c.cycle > 0 AND i.checked_cycle >= c.cycle),
    'due', (SELECT count(*) FROM public.media_recheck_items i WHERE c.cycle > 0 AND i.checked_cycle < c.cycle AND i.outcome IS DISTINCT FROM 'match'))
  FROM public.media_recheck_control c WHERE c.singleton
$$;

REVOKE ALL ON FUNCTION public.set_media_recheck_mode_v1(text, text, integer, interval) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_media_recheck_mode_v1(text, text, integer, interval) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.release_media_withhold_v1(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_media_withhold_v1(text, text, text) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.media_object_withholds_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.media_object_withholds_v1() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_object_withholds_v1() TO service_role;
REVOKE ALL ON FUNCTION public.media_recheck_tick_v1(text[], text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finish_media_recheck_v1(text, text, text, integer, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.request_media_recheck_v1(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.media_recheck_status_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.media_recheck_tick_v1(text[], text), public.finish_media_recheck_v1(text, text, text, integer, text, text),
  public.request_media_recheck_v1(text, text), public.media_recheck_status_v1() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_recheck_tick_v1(text[], text), public.finish_media_recheck_v1(text, text, text, integer, text, text),
  public.request_media_recheck_v1(text, text), public.media_recheck_status_v1() TO service_role;

COMMENT ON TABLE public.media_recheck_control IS 'PLATFORM-SWEEP 24 (CS-6 item 5): the rolling re-check switch. OFF until the owner''s grant runs set_media_recheck_mode_v1(''on'', note).';

COMMIT;
