-- CHILD-SAFETY CASES — internal handling and external reporting, kept apart
-- (Track B / Phase 7.5, §7)
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. Applied to the isolated proof database
-- and verified there. Additive: one table, one function. Nothing existing is
-- changed. NO LIVE EXTERNAL SUBMISSION HAPPENS ANYWHERE IN THIS PHASE.
--
-- ─── WHAT EXISTS ALREADY, AND WHY THIS IS NOT IT ────────────────────────────
--
-- `csam` is one of three HARD_POLICY_REASONS, so a single report quarantines
-- the content immediately with no threshold. That part works and is untouched.
--
-- What it is NOT is a report to anybody. `/child-safety` states a reporting
-- position; the code reports to no one, has no case, no assignment, no
-- preservation step and no record of whether anything was ever escalated. The
-- support catalog admits it in as many words: "CSAM/illegal-content checks are
-- stubbed pending integration."
--
-- ─── THE ONE RULE THIS TABLE EXISTS TO ENFORCE ──────────────────────────────
--
-- A CASE IS NOT A REPORT. Quarantining content, opening a case, assigning a
-- reviewer and exporting evidence are all internal acts. None of them is a
-- submission to NCMEC or to anyone else, and the brief is explicit that a
-- status change must never be taken as proof that an external report was made.
--
-- So the case state and the external-report state are two columns, not one.
-- `state` can reach `resolved` with `external_report_status = 'not_reported'`,
-- which is the correct record of a case reviewed and found not to warrant a
-- report. And `external_report_status` cannot become `reported` without a
-- reference and a timestamp — see `record_child_safety_report_v1`, which is the
-- only supported way to set it.
--
-- ─── MINIMISED BY CONSTRUCTION ──────────────────────────────────────────────
--
-- There is no column here for a description of the material, a caption, a
-- filename, a URL or a body. The case points at a subject by type and id, the
-- same pair `moderation_subject_state` uses, and at an assessment reference in
-- the access-restricted operational store. Raw suspect material must not reach
-- ordinary logs, analytics, emails or notifications, and the simplest way to
-- guarantee that is to give it nowhere to live.
--
-- NO FOREIGN KEY TO `public.rora`, deliberately, for two reasons. The purge
-- walks every FK referencing that table and raises `unclassified_account_reference`
-- for any the manifest has not classified — so an FK here would be a
-- deletion-breaking change. And the policy already published on `/child-safety`
-- says moderation records about an account are kept after the account is
-- deleted, with the reporter's identity removed. A subject recorded as
-- `(subject_type, subject_id)` survives that deletion, which is the intent.

BEGIN;

CREATE TABLE IF NOT EXISTS public.child_safety_cases (
  -- The same `RORA-<uuid>` shape `preserve_safety_media_v1` already validates,
  -- so a case reference and a hold's case reference are the same string.
  case_reference          text        PRIMARY KEY
                                      CHECK (case_reference ~ '^RORA-[0-9a-f-]{36}$'),
  subject_type            text        NOT NULL
                                      CHECK (subject_type = ANY (ARRAY[
                                        'post','comment','seed_asset','main_dm_message',
                                        'verse_dm_message','verse_chat_message',
                                        'user_profile','verse_profile'])),
  subject_id              text        NOT NULL,

  -- INTERNAL HANDLING.
  state                   text        NOT NULL DEFAULT 'open'
                                      CHECK (state = ANY (ARRAY[
                                        'open','assessing','awaiting_external_report',
                                        'resolved','closed_no_escalation'])),
  opened_at               timestamptz NOT NULL DEFAULT now(),
  opened_by               uuid        REFERENCES public.privileged_accounts(id),
  assigned_to             uuid        REFERENCES public.privileged_accounts(id),
  -- A pointer into the access-restricted operational store. Never the material.
  assessment_ref          text,

  -- EXTERNAL REPORTING. A separate axis, and it moves only through the
  -- function below.
  external_report_status  text        NOT NULL DEFAULT 'not_reported'
                                      CHECK (external_report_status = ANY (ARRAY[
                                        'not_reported','reported','acknowledged'])),
  external_report_reference text,
  external_reported_at    timestamptz,
  acknowledgment_reference text,
  acknowledged_at         timestamptz,
  reported_by             uuid        REFERENCES public.privileged_accounts(id),

  resolved_at             timestamptz,
  resolution              text,
  updated_at              timestamptz NOT NULL DEFAULT now(),

  -- `reported` is not a label somebody can simply apply. It requires the
  -- reference and the time the report was actually made.
  CONSTRAINT child_safety_cases_reported_has_evidence CHECK (
    external_report_status = 'not_reported'
    OR (external_report_reference IS NOT NULL AND external_reported_at IS NOT NULL)
  ),
  -- And an acknowledgment cannot exist without the report it acknowledges.
  CONSTRAINT child_safety_cases_ack_requires_report CHECK (
    external_report_status <> 'acknowledged'
    OR (acknowledgment_reference IS NOT NULL AND acknowledged_at IS NOT NULL)
  ),
  CONSTRAINT child_safety_cases_resolved_has_time CHECK (
    state NOT IN ('resolved','closed_no_escalation') OR resolved_at IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_child_safety_cases_open
  ON public.child_safety_cases (opened_at)
  WHERE state <> 'resolved' AND state <> 'closed_no_escalation';

CREATE INDEX IF NOT EXISTS idx_child_safety_cases_subject
  ON public.child_safety_cases (subject_type, subject_id);

COMMENT ON TABLE public.child_safety_cases IS
  'Child-safety case handling. `state` is internal; `external_report_status` is whether a report was actually made to an external authority. They are separate on purpose: a case is not a report (Phase 7.5).';
COMMENT ON COLUMN public.child_safety_cases.assessment_ref IS
  'A pointer into the access-restricted operational store. Never a description of the material, never a URL, never a filename.';

ALTER TABLE public.child_safety_cases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_safety_cases FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.child_safety_cases TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- Open a case. Idempotent on the subject: one open case per piece of content,
-- so a second report does not multiply irreversible action.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.open_child_safety_case_v1(
  p_actor uuid, p_subject_type text, p_subject_id text, p_assessment text
) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE existing text; new_ref text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  IF p_subject_id IS NULL OR btrim(p_subject_id) = '' THEN RAISE EXCEPTION 'subject_required'; END IF;
  IF p_assessment IS NULL OR length(btrim(p_assessment)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'assessment_reference_required';
  END IF;

  SELECT case_reference INTO existing FROM child_safety_cases
   WHERE subject_type=p_subject_type AND subject_id=p_subject_id
     AND state NOT IN ('resolved','closed_no_escalation')
   LIMIT 1;
  IF FOUND THEN RETURN existing; END IF;

  new_ref := 'RORA-' || gen_random_uuid()::text;
  INSERT INTO child_safety_cases(case_reference, subject_type, subject_id, opened_by, assessment_ref, state)
  VALUES (new_ref, p_subject_type, p_subject_id, p_actor, btrim(p_assessment), 'open');
  RETURN new_ref;
END $function$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Record that an external report was ACTUALLY made. The only supported way to
-- move `external_report_status` off `not_reported`.
--
-- It takes the reference the external body issued and the time the submission
-- was made, and it refuses a future timestamp. There is no argument that means
-- "we intend to report" — intent is the `awaiting_external_report` state, and
-- that state is set by the ordinary update path, not by this function.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.record_child_safety_report_v1(
  p_case text, p_actor uuid, p_reference text, p_reported timestamptz
) RETURNS timestamptz
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c child_safety_cases;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  IF p_reference IS NULL OR length(btrim(p_reference)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'external_reference_required';
  END IF;
  IF p_reported IS NULL OR p_reported > clock_timestamp() THEN
    RAISE EXCEPTION 'report_time_must_be_actual';
  END IF;

  SELECT * INTO c FROM child_safety_cases WHERE case_reference=p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'case_not_found'; END IF;
  -- Recording the same submission twice is a no-op, not a second report.
  IF c.external_report_status <> 'not_reported' THEN RETURN c.external_reported_at; END IF;

  UPDATE child_safety_cases
     SET external_report_status='reported',
         external_report_reference=btrim(p_reference),
         external_reported_at=p_reported,
         reported_by=p_actor,
         state=CASE WHEN state IN ('resolved','closed_no_escalation') THEN state ELSE 'awaiting_external_report' END,
         updated_at=now()
   WHERE case_reference=p_case;
  RETURN p_reported;
END $function$;

REVOKE ALL ON FUNCTION public.open_child_safety_case_v1(uuid,text,text,text),
                       public.record_child_safety_report_v1(text,uuid,text,timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_child_safety_case_v1(uuid,text,text,text),
                          public.record_child_safety_report_v1(text,uuid,text,timestamptz)
  TO service_role;

COMMIT;
