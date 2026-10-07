-- Media safety 13 ★ STOP-AND-ASK (legal / child-safety record semantics; a
-- constraint on an existing table): child-safety case provenance, one open
-- case per subject, and a DISABLED, review-gated reporting outbox
-- (contract §3.9; MOD's moderationArch/childSafety/childSafetyReportingService.js).
--
-- 0. child_safety_cases.subject_type accepts the slot surfaces too (additive
--    CHECK widening: board_cover, verse_visual, verse_resource,
--    main_group_avatar join post, comment, seed_asset, main_dm_message,
--    verse_dm_message, verse_chat_message, user_profile, verse_profile), so a
--    future specialist match on a profile picture, board cover, Verse visual,
--    Resource or group avatar can open a case. No function validates the list
--    separately (open_child_safety_case_v1 relies on the CHECK). Existing rows
--    are unaffected; the constraint is re-validated over them.
-- 1. child_safety_cases gains nullable columns, no backfill:
--      origin           human_review | user_report | specialist_match | specialist_priority | legacy_automated
--      resolved_by      the privileged account that resolved it
--      acknowledged_by  the privileged account that recorded the acknowledgement
--    Existing rows keep NULL (unknown), never a guessed value.
-- 2. One open case per subject: partial unique index on (subject_type,
--    subject_id) WHERE state NOT IN ('resolved','closed_no_escalation').
--    open_child_safety_case_v1 already returns an existing open case; the
--    index makes the race between two openers fail instead of duplicating.
--    The migration first COUNTS existing duplicates and refuses (naming the
--    count) rather than merging or closing anything: that is a person's call.
-- 3. child_safety_report_submissions: one row per (case, object), the reviewed
--    intent recorded before any network call. state NULL = prepared (nothing
--    sent); submitted | finished | retracted | unknown. NO automatic path
--    creates or advances a row: only these two functions, each requiring an
--    active admin/root account; a move to submitted/unknown (anything that
--    means "we sent it") additionally requires the active moderation policy
--    to enable reporting (policy_config.mediaSafety.reporting.enabled = true),
--    which it does not at launch. The review must be a person's
--    (basis human_review | specialist_match_confirmed_by_human) and may not
--    carry classifier fields. Both functions need a live privileged session
--    of that account, as media_safety_human_decision_v1 does.
--      prepare_child_safety_report_submission_v1(p_case text, p_object uuid, p_actor uuid,
--        p_session_ref uuid, p_review jsonb, p_idempotency_key text) -> child_safety_report_submissions
--      transition_child_safety_report_submission_v1(p_id uuid, p_from text[], p_state text,
--        p_actor uuid, p_session_ref uuid, p_external_reference text, p_detail jsonb) -> child_safety_report_submissions
--    Errors: safety_operator_required, safety_operator_session_required,
--    case_not_found, submission_not_found, submission_state_conflict,
--    reporting_disabled, review_invalid.
--    Access: RLS on; service_role SELECT only (like child_safety_cases); anon,
--    authenticated nothing.
--
-- Rollback: MEDIA_SAFETY_2026-10-06_13_child_safety.rollback.sql (drops the
-- outbox -- refusing while it holds rows --, the index and the three columns).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_13_child_safety.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.child_safety_cases'::regclass
                  AND conname = 'child_safety_cases_subject_type_check' AND pg_get_constraintdef(oid) LIKE '%main_group_avatar%') THEN
    ALTER TABLE public.child_safety_cases DROP CONSTRAINT IF EXISTS child_safety_cases_subject_type_check;
    ALTER TABLE public.child_safety_cases ADD CONSTRAINT child_safety_cases_subject_type_check
      CHECK (subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text,
        'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text,
        'board_cover'::text, 'verse_visual'::text, 'verse_resource'::text, 'main_group_avatar'::text]));
  END IF;
END $$;

ALTER TABLE public.child_safety_cases ADD COLUMN IF NOT EXISTS origin text;
ALTER TABLE public.child_safety_cases ADD COLUMN IF NOT EXISTS resolved_by uuid;
ALTER TABLE public.child_safety_cases ADD COLUMN IF NOT EXISTS acknowledged_by uuid;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.child_safety_cases'::regclass AND conname = 'child_safety_cases_origin_check') THEN
    ALTER TABLE public.child_safety_cases ADD CONSTRAINT child_safety_cases_origin_check
      CHECK (origin IS NULL OR origin IN ('human_review','user_report','specialist_match','specialist_priority','legacy_automated'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.child_safety_cases'::regclass AND conname = 'child_safety_cases_resolved_by_fkey') THEN
    ALTER TABLE public.child_safety_cases ADD CONSTRAINT child_safety_cases_resolved_by_fkey
      FOREIGN KEY (resolved_by) REFERENCES public.privileged_accounts(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.child_safety_cases'::regclass AND conname = 'child_safety_cases_acknowledged_by_fkey') THEN
    ALTER TABLE public.child_safety_cases ADD CONSTRAINT child_safety_cases_acknowledged_by_fkey
      FOREIGN KEY (acknowledged_by) REFERENCES public.privileged_accounts(id);
  END IF;
END $$;

DO $$
DECLARE dup integer;
BEGIN
  SELECT count(*) INTO dup FROM (
    SELECT subject_type, subject_id FROM public.child_safety_cases
     WHERE state NOT IN ('resolved','closed_no_escalation')
     GROUP BY subject_type, subject_id HAVING count(*) > 1) d;
  IF dup > 0 THEN
    RAISE EXCEPTION 'child_safety_cases_duplicate_open: % subject(s) have more than one open case; a person must resolve them before the unique index', dup;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS child_safety_cases_one_open_per_subject
  ON public.child_safety_cases (subject_type, subject_id) WHERE state NOT IN ('resolved','closed_no_escalation');

CREATE TABLE IF NOT EXISTS public.child_safety_report_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_reference text NOT NULL REFERENCES public.child_safety_cases(case_reference),
  object_id uuid NOT NULL,
  state text CHECK (state IS NULL OR state IN ('submitted','finished','retracted','unknown')),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  provider text NOT NULL DEFAULT 'ncmec.cybertipline' CHECK (length(provider) BETWEEN 1 AND 80),
  review jsonb NOT NULL CHECK (jsonb_typeof(review) = 'object'
    AND review ->> 'decision' = 'report'
    AND review ->> 'basis' IN ('human_review','specialist_match_confirmed_by_human')
    AND NOT (review ?| ARRAY['score','scores','likelihood','likelihoods','confidence','confidenceScores','verdict',
                             'safeSearch','safe_search','classifier','signals','providerResult'])),
  prepared_by uuid NOT NULL REFERENCES public.privileged_accounts(id),
  external_reference text CHECK (external_reference IS NULL OR length(external_reference) <= 200),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  submitted_at timestamptz,
  finished_at timestamptz,
  retracted_at timestamptz,
  CONSTRAINT child_safety_report_submissions_case_object_key UNIQUE (case_reference, object_id),
  CONSTRAINT child_safety_report_submissions_idempotency_key UNIQUE (idempotency_key),
  CONSTRAINT child_safety_report_submissions_submitted_has_time CHECK (state IS DISTINCT FROM 'submitted' OR submitted_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS child_safety_report_submissions_state_idx ON public.child_safety_report_submissions (state, updated_at);
ALTER TABLE public.child_safety_report_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.child_safety_report_submissions FROM PUBLIC;
REVOKE ALL ON TABLE public.child_safety_report_submissions FROM anon, authenticated;
GRANT SELECT ON TABLE public.child_safety_report_submissions TO service_role;

-- The first draft of these two had no session parameter; a database that ran it drops it here.
DROP FUNCTION IF EXISTS public.prepare_child_safety_report_submission_v1(text, uuid, uuid, jsonb, text);
DROP FUNCTION IF EXISTS public.transition_child_safety_report_submission_v1(uuid, text[], text, uuid, text, jsonb);

-- A live privileged session of an active admin/root account.
CREATE OR REPLACE FUNCTION public.child_safety_operator_session_v1(p_actor uuid, p_session_ref uuid)
 RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.privileged_accounts WHERE id = p_actor AND status = 'active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  IF p_session_ref IS NULL OR NOT EXISTS (SELECT 1 FROM public.privileged_sessions s WHERE s.id = p_session_ref
       AND s.account_id = p_actor AND s.invalidated_at IS NULL AND s.expires_at > clock_timestamp()) THEN
    RAISE EXCEPTION 'safety_operator_session_required';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.prepare_child_safety_report_submission_v1(p_case text, p_object uuid, p_actor uuid,
  p_session_ref uuid, p_review jsonb, p_idempotency_key text)
 RETURNS public.child_safety_report_submissions LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE c public.child_safety_cases; sub public.child_safety_report_submissions;
BEGIN
  PERFORM public.child_safety_operator_session_v1(p_actor, p_session_ref);
  SELECT * INTO c FROM public.child_safety_cases WHERE case_reference = p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'case_not_found'; END IF;
  IF c.state IN ('resolved','closed_no_escalation') OR c.external_report_status <> 'not_reported' THEN
    RAISE EXCEPTION 'submission_state_conflict';
  END IF;
  IF p_object IS NULL OR p_idempotency_key IS DISTINCT FROM (p_case || ':' || lower(p_object::text))
     OR jsonb_typeof(p_review) IS DISTINCT FROM 'object' OR p_review ->> 'actorId' IS DISTINCT FROM p_actor::text THEN
    RAISE EXCEPTION 'review_invalid';
  END IF;
  INSERT INTO public.child_safety_report_submissions (case_reference, object_id, idempotency_key, review, prepared_by)
  VALUES (p_case, p_object, p_idempotency_key,
    jsonb_build_object('decision', p_review ->> 'decision', 'basis', p_review ->> 'basis',
      'reviewedAt', p_review ->> 'reviewedAt', 'actorId', p_review ->> 'actorId'), p_actor)
  ON CONFLICT (case_reference, object_id) DO NOTHING
  RETURNING * INTO sub;
  IF sub.id IS NULL THEN
    SELECT * INTO sub FROM public.child_safety_report_submissions WHERE case_reference = p_case AND object_id = p_object;
  END IF;
  RETURN sub;
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'review_invalid';
END $$;

CREATE OR REPLACE FUNCTION public.transition_child_safety_report_submission_v1(p_id uuid, p_from text[], p_state text,
  p_actor uuid, p_session_ref uuid, p_external_reference text DEFAULT NULL, p_detail jsonb DEFAULT '{}'::jsonb)
 RETURNS public.child_safety_report_submissions LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE sub public.child_safety_report_submissions; allowed boolean; enabled boolean;
BEGIN
  PERFORM public.child_safety_operator_session_v1(p_actor, p_session_ref);
  IF p_state IS NOT NULL AND p_state NOT IN ('submitted','finished','retracted','unknown') THEN RAISE EXCEPTION 'submission_state_conflict'; END IF;
  SELECT * INTO sub FROM public.child_safety_report_submissions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'submission_not_found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM unnest(coalesce(p_from, ARRAY[NULL]::text[])) f WHERE f IS NOT DISTINCT FROM sub.state) THEN
    RAISE EXCEPTION 'submission_state_conflict';
  END IF;
  allowed := CASE
    WHEN sub.state IS NULL THEN p_state IN ('submitted','unknown')
    WHEN sub.state = 'unknown' THEN p_state IS NULL OR p_state = 'submitted'
    WHEN sub.state = 'submitted' THEN p_state IN ('finished','retracted','unknown')
    ELSE false END;
  IF NOT coalesce(allowed, false) THEN RAISE EXCEPTION 'submission_state_conflict'; END IF;
  -- Anything that means "sent" needs reporting switched on by the active policy.
  IF p_state IN ('submitted','unknown') THEN
    SELECT coalesce((p.policy_config -> 'mediaSafety' -> 'reporting' -> 'enabled') = 'true'::jsonb, false) INTO enabled
      FROM public.moderation_policy_versions p WHERE p.is_active ORDER BY p.activated_at DESC NULLS LAST LIMIT 1;
    IF NOT coalesce(enabled, false) THEN RAISE EXCEPTION 'reporting_disabled'; END IF;
  END IF;
  UPDATE public.child_safety_report_submissions SET state = p_state,
         external_reference = CASE WHEN p_state = 'submitted' THEN coalesce(left(p_external_reference, 200), external_reference) ELSE external_reference END,
         detail = detail || jsonb_build_object(coalesce(p_state, 'prepared'), coalesce(p_detail, '{}'::jsonb) || jsonb_build_object('actor', p_actor, 'at', clock_timestamp())),
         submitted_at = CASE WHEN p_state = 'submitted' THEN coalesce(submitted_at, clock_timestamp()) ELSE submitted_at END,
         finished_at = CASE WHEN p_state = 'finished' THEN clock_timestamp() ELSE finished_at END,
         retracted_at = CASE WHEN p_state = 'retracted' THEN clock_timestamp() ELSE retracted_at END,
         updated_at = clock_timestamp()
   WHERE id = sub.id RETURNING * INTO sub;
  RETURN sub;
END $$;

REVOKE ALL ON FUNCTION public.child_safety_operator_session_v1(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prepare_child_safety_report_submission_v1(text, uuid, uuid, uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.transition_child_safety_report_submission_v1(uuid, text[], text, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_child_safety_report_submission_v1(text, uuid, uuid, uuid, jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.transition_child_safety_report_submission_v1(uuid, text[], text, uuid, uuid, text, jsonb) TO service_role;

COMMIT;
