-- Release 2.2.19k (owner brief H2, client contract S5), migration 63: an event when a post's screening finishes (forward).
--
-- Owner, 19 Nov 2026: "when i posted a work and it was still being proccessed and it was blank i had to exit and re
-- enter for the verse to update so add a automatic reload whenever posts are done getting screened".
-- A held post is decided outside any request the app is waiting on: the embed worker's release or refusal
-- (rora_embed_worker.py release_publication_hold / upsert_moderation_subject_state), a person's decision
-- (decide_reviewed_post_v1, media_safety_human_decision_v1), the Reader work-file release (reader_work_file_parent_v1)
-- and the API's own moderation writes. Each of them changes moderation_subject_state and nothing else, so nothing told
-- the app. This records every change of a post's EFFECTIVE publication state in an outbox, in the same transaction as
-- the change, whoever wrote it; the API drains it onto the realtime stream (roraArch/services/postPublicationEvents.js:
-- `posts.publication.changed` to the poster, `verse.feed.changed` to the Verse's members).
--
-- The effective state of a post's moderation_subject_state row, as every reader already decides it
-- (moderationArch/moderation/readFilter.js annotateItem; post_counts_for_reader_v1, migration 36;
-- publicationReview.publicationReviewFromState):
--   removed    visibility_state = 'removed'
--   published  visibility_state = 'visible' AND decision_state <> 'pending_review'   (and a post with no row at all)
--   held       anything else: soft_hidden or quarantined, or visible while pending_review
--
--   post_publication_events                 new outbox: post id, state, previous state, lease, emitted_at. No content,
--                                           no owner, no Verse: the API reads those from the post when it emits.
--   post_publication_state_v1(text, text)   new, IMMUTABLE: the mapping above.
--   post_publication_event_record_v1()      new trigger function on moderation_subject_state (AFTER INSERT and AFTER
--                                           UPDATE, posts only, gated by WHEN): one row per change of effective state.
--                                           A row born held by the creation gate (rora_post_publication_hold_v1, in the
--                                           post's own insert) is not a change: that post was never published and its
--                                           create already answered `review`. An edit hold (metadata.editHeldAt) is.
--                                           It never fails the moderation write: an error is a WARNING and no row.
--   claim_post_publication_events_v1        new: due rows under a lease, FOR UPDATE SKIP LOCKED, so every API instance
--                                           may drain; a row is offered at most 10 times.
--   complete_post_publication_events_v1     new: marks the lease owner's rows emitted.
--   prune_post_publication_events_v1        new: deletes emitted rows after a day, and undelivered ones after 7 days.
-- A deleted state row records nothing (the post goes with it). No existing table, column, function or grant changes.
-- RLS on with no policy; service_role reads the table and executes the state helper and the three drain functions;
-- anon and authenticated get nothing; nobody may call the trigger function.
-- Locks: SHARE ROW EXCLUSIVE on moderation_subject_state while the two triggers are created (moderation writes wait,
-- reads do not); lock_timeout 5s.
-- Verify: PLATFORM_SWEEP_2026-11-19_63_post_publication_events.verify.sql.
-- Rollback: PLATFORM_SWEEP_2026-11-19_63_post_publication_events.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m63$ BEGIN
  IF to_regclass('public.post_publication_events') IS NOT NULL THEN RAISE EXCEPTION 'm63_precondition: post_publication_events exists'; END IF;
  IF to_regprocedure('public.post_publication_state_v1(text,text)') IS NOT NULL
     OR to_regprocedure('public.post_publication_event_record_v1()') IS NOT NULL
     OR to_regprocedure('public.claim_post_publication_events_v1(text,integer,integer)') IS NOT NULL
     OR to_regprocedure('public.complete_post_publication_events_v1(text,bigint[])') IS NOT NULL
     OR to_regprocedure('public.prune_post_publication_events_v1(integer)') IS NOT NULL THEN
    RAISE EXCEPTION 'm63_precondition: a migration 63 function exists';
  END IF;
  IF to_regclass('public.moderation_subject_state') IS NULL THEN RAISE EXCEPTION 'm63_precondition: moderation_subject_state is missing'; END IF;
  IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'moderation_subject_state'
        AND column_name IN ('subject_type', 'subject_id', 'visibility_state', 'decision_state', 'metadata')) <> 5 THEN
    RAISE EXCEPTION 'm63_precondition: moderation_subject_state lacks subject_type/subject_id/visibility_state/decision_state/metadata';
  END IF;
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')) <> 3 THEN
    RAISE EXCEPTION 'm63_precondition: role anon, authenticated or service_role is missing';
  END IF;
END $m63$;
LOCK TABLE public.moderation_subject_state IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE public.post_publication_events (
  id bigserial PRIMARY KEY,
  post_id bigint NOT NULL,
  state text NOT NULL CHECK (state IN ('published', 'held', 'removed')),
  previous_state text NOT NULL CHECK (previous_state IN ('published', 'held', 'removed')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_owner text CHECK (lease_owner IS NULL OR length(lease_owner) BETWEEN 1 AND 128),
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  emitted_at timestamptz,
  CHECK (state <> previous_state)
);
CREATE INDEX post_publication_events_due_idx ON public.post_publication_events (available_at, id) WHERE emitted_at IS NULL;
COMMENT ON TABLE public.post_publication_events IS
  'Migration 63 (2.2.19k H2): one row per change of a post''s effective publication state, drained by the API onto the realtime stream. No content.';
ALTER TABLE public.post_publication_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.post_publication_events FROM PUBLIC;
REVOKE ALL ON TABLE public.post_publication_events FROM anon, authenticated, service_role;
GRANT SELECT ON TABLE public.post_publication_events TO service_role;
REVOKE ALL ON SEQUENCE public.post_publication_events_id_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.post_publication_events_id_seq FROM anon, authenticated, service_role;

CREATE FUNCTION public.post_publication_state_v1(p_visibility_state text, p_decision_state text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT CASE
    WHEN p_visibility_state IS NULL THEN 'published'
    WHEN p_visibility_state = 'removed' THEN 'removed'
    WHEN p_visibility_state = 'visible' AND p_decision_state IS DISTINCT FROM 'pending_review' THEN 'published'
    ELSE 'held'
  END
$function$;
COMMENT ON FUNCTION public.post_publication_state_v1(text, text) IS
  'Migration 63: a post''s effective publication state from its moderation row (no row = published), as readFilter decides it.';

CREATE FUNCTION public.post_publication_event_record_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_state text;
  v_previous text;
BEGIN
  IF NEW.subject_type IS DISTINCT FROM 'post' OR NEW.subject_id IS NULL OR NEW.subject_id !~ '^[1-9][0-9]{0,17}$' THEN
    RETURN NULL;
  END IF;
  v_state := public.post_publication_state_v1(NEW.visibility_state, NEW.decision_state);
  IF TG_OP = 'INSERT' THEN
    -- Born held by the creation gate, in the post's own insert: never published, so no change.
    IF jsonb_typeof(NEW.metadata -> 'publicationGate') = 'object' AND NOT (NEW.metadata ? 'editHeldAt') THEN
      RETURN NULL;
    END IF;
    v_previous := 'published';
  ELSE
    v_previous := public.post_publication_state_v1(OLD.visibility_state, OLD.decision_state);
  END IF;
  IF v_state = v_previous THEN RETURN NULL; END IF;
  -- A doorbell must never undo a moderation decision: a failure here is reported and nothing is recorded.
  BEGIN
    INSERT INTO public.post_publication_events (post_id, state, previous_state)
    VALUES (NEW.subject_id::bigint, v_state, v_previous);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'post_publication_event_not_recorded' USING DETAIL = SQLSTATE || ' ' || SQLERRM;
  END;
  RETURN NULL;
END $function$;
COMMENT ON FUNCTION public.post_publication_event_record_v1() IS
  'Migration 63: records a change of a post''s effective publication state (published/held/removed) in post_publication_events.';

CREATE FUNCTION public.claim_post_publication_events_v1(p_owner text, p_limit integer DEFAULT 50, p_lease_seconds integer DEFAULT 30)
 RETURNS SETOF public.post_publication_events
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF p_owner IS NULL OR length(p_owner) NOT BETWEEN 1 AND 128 THEN
    RAISE EXCEPTION 'post_publication_events_owner_required' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY WITH due AS (
    SELECT e.id FROM public.post_publication_events e
     WHERE e.emitted_at IS NULL AND e.available_at <= clock_timestamp() AND e.attempts < 10
       AND (e.lease_until IS NULL OR e.lease_until <= clock_timestamp())
     ORDER BY e.available_at, e.id
     FOR UPDATE SKIP LOCKED
     LIMIT least(greatest(coalesce(p_limit, 50), 1), 200)
  ) UPDATE public.post_publication_events e
       SET lease_owner = p_owner, attempts = e.attempts + 1,
           lease_until = clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 30), 5), 300))
      FROM due WHERE e.id = due.id
    RETURNING e.*;
END $function$;

CREATE FUNCTION public.complete_post_publication_events_v1(p_owner text, p_ids bigint[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE n integer;
BEGIN
  IF p_owner IS NULL OR length(p_owner) NOT BETWEEN 1 AND 128 THEN
    RAISE EXCEPTION 'post_publication_events_owner_required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.post_publication_events
     SET emitted_at = clock_timestamp(), lease_owner = NULL, lease_until = NULL
   WHERE id = ANY(coalesce(p_ids, '{}'::bigint[])) AND lease_owner = p_owner AND emitted_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;

CREATE FUNCTION public.prune_post_publication_events_v1(p_limit integer DEFAULT 1000)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE n integer;
BEGIN
  WITH gone AS (
    SELECT e.id FROM public.post_publication_events e
     WHERE (e.emitted_at IS NOT NULL AND e.emitted_at < clock_timestamp() - interval '1 day')
        OR (e.emitted_at IS NULL AND e.created_at < clock_timestamp() - interval '7 days')
     ORDER BY e.id
     FOR UPDATE SKIP LOCKED
     LIMIT least(greatest(coalesce(p_limit, 1000), 1), 10000)
  ) DELETE FROM public.post_publication_events e USING gone WHERE e.id = gone.id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;

REVOKE ALL ON FUNCTION public.post_publication_state_v1(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.post_publication_event_record_v1() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.claim_post_publication_events_v1(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_post_publication_events_v1(text, bigint[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prune_post_publication_events_v1(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_publication_state_v1(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_post_publication_events_v1(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_post_publication_events_v1(text, bigint[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.prune_post_publication_events_v1(integer) TO service_role;

CREATE TRIGGER post_publication_event_on_insert AFTER INSERT ON public.moderation_subject_state
  FOR EACH ROW WHEN (NEW.subject_type = 'post' AND (NEW.visibility_state IS DISTINCT FROM 'visible' OR NEW.decision_state = 'pending_review'))
  EXECUTE FUNCTION public.post_publication_event_record_v1();
CREATE TRIGGER post_publication_event_on_update AFTER UPDATE ON public.moderation_subject_state
  FOR EACH ROW WHEN (NEW.subject_type = 'post' AND (OLD.visibility_state IS DISTINCT FROM NEW.visibility_state
                                                  OR OLD.decision_state IS DISTINCT FROM NEW.decision_state))
  EXECUTE FUNCTION public.post_publication_event_record_v1();

DO $m63$ DECLARE fn text; BEGIN
  IF to_regclass('public.post_publication_events') IS NULL THEN RAISE EXCEPTION 'm63_postcondition: post_publication_events missing'; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.post_publication_events'::regclass) THEN
    RAISE EXCEPTION 'm63_postcondition: RLS is off on post_publication_events';
  END IF;
  IF has_table_privilege('anon', 'public.post_publication_events', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('authenticated', 'public.post_publication_events', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('service_role', 'public.post_publication_events', 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR NOT has_table_privilege('service_role', 'public.post_publication_events', 'SELECT') THEN
    RAISE EXCEPTION 'm63_postcondition: post_publication_events grants';
  END IF;
  FOREACH fn IN ARRAY ARRAY['public.post_publication_state_v1(text,text)', 'public.claim_post_publication_events_v1(text,integer,integer)',
                            'public.complete_post_publication_events_v1(text,bigint[])', 'public.prune_post_publication_events_v1(integer)'] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR NOT has_function_privilege('service_role', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'm63_postcondition: % grants', fn;
    END IF;
  END LOOP;
  IF has_function_privilege('anon', 'public.post_publication_event_record_v1()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.post_publication_event_record_v1()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.post_publication_event_record_v1()', 'EXECUTE') THEN
    RAISE EXCEPTION 'm63_postcondition: the trigger function is callable';
  END IF;
  IF (SELECT count(*) FROM pg_trigger WHERE tgrelid = 'public.moderation_subject_state'::regclass AND NOT tgisinternal
        AND tgname IN ('post_publication_event_on_insert', 'post_publication_event_on_update') AND tgenabled = 'O') <> 2 THEN
    RAISE EXCEPTION 'm63_postcondition: the two triggers are not installed and enabled';
  END IF;
  RAISE NOTICE 'm63_ok';
END $m63$;
COMMIT;
