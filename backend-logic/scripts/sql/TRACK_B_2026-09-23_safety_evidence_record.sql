-- SAFETY EVIDENCE HOLDS AND THE ESSENTIAL-WORKER LEASE — RECORDING WHAT PRODUCTION ALREADY HAS
-- (Track B / Phase 7.5, §7)
--
-- THIS FILE ADDS NOTHING. Every object below already exists in the production
-- database, exactly as written here. It was read out of the live catalog on
-- 2026-09-23 with `pg_get_functiondef`, `information_schema` and `pg_constraint`,
-- and transcribed. Applying it to production is a no-op; applying it to a
-- disposable proof database makes that database match production.
--
-- WHY IT HAS TO EXIST. `safety_media_holds` and `essential_worker_state` are the
-- only two tables in the production `public` schema with no CREATE in this
-- repository. They were applied straight to the live database under the older
-- AGENTS rule, which invited exactly that. The cost is not theoretical: a proof
-- database built the documented way — the 2026-09-10 recovery point, plus the
-- eleven `protectedDataMigrations` files, `2026-09-20_platform_growth_activity`
-- and the six applied `TRACK_A_` migrations — comes up WITHOUT them, so every
-- proof written against it silently skipped the safety-hold path and the
-- worker lease. A migration nobody wrote is a schema nobody can reproduce.
--
-- The drift was measured, not guessed: 234 base tables in production, 232 in the
-- reproduced schema, and these two are the whole difference.
--
-- READ `preserve_safety_media_v1` BEFORE CHANGING ANYTHING NEAR IT. It is the
-- writer for evidence holds and it is deliberately strict in ways that matter to
-- Phase 7.5's child-safety work:
--
--   * it refuses any caller that is not an active root/admin privileged account
--     (`safety_operator_required`) — a hold is an operator act, not a job's;
--   * it refuses a hold that does not cite BOTH an assessment reference and an
--     actual external report reference, with a report timestamp in the past
--     (`reviewed_actual_report_required`). The database already enforces the
--     rule Phase 7.5 is asked to honour: a case is not a report, and creating
--     one must never look like filing the other;
--   * retention is derived, never chosen — `expires_at = reported_at + 1 year`,
--     with a CHECK that pins it to that window. There is no indefinite hold to
--     invent and no retention period for an executor to pick;
--   * it refuses an object whose removal has already started, and it touches the
--     storage fence so ordinary cleanup cannot delete the bytes underneath a
--     live hold.
--
-- Nothing here weakens any of that. `service_role` keeps SELECT only on both
-- tables; every write goes through a SECURITY DEFINER function, which is why the
-- grants are reproduced verbatim rather than widened.

BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- Safety evidence holds.
--
-- One row fences one stored object for one case. The primary key is the triple,
-- so re-preserving the same object for the same case is idempotent — which is
-- what `ON CONFLICT DO NOTHING` in the writer relies on.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.safety_media_holds (
  case_reference   text        NOT NULL,
  bucket           text        NOT NULL,
  object_key       text        NOT NULL,
  assessment_ref   text        NOT NULL,
  report_reference text        NOT NULL,
  reported_at      timestamptz NOT NULL,
  expires_at       timestamptz NOT NULL,
  review_at        timestamptz NOT NULL,
  CONSTRAINT safety_media_holds_pkey PRIMARY KEY (case_reference, bucket, object_key),
  -- Retention is bounded at both ends: a hold must outlive the report and must
  -- not outlive it by more than the one-year preservation period.
  CONSTRAINT safety_media_holds_check  CHECK (expires_at > reported_at AND expires_at <= reported_at + interval '1 year'),
  CONSTRAINT safety_media_holds_check1 CHECK (review_at <= expires_at)
);

ALTER TABLE public.safety_media_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.safety_media_holds FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.safety_media_holds TO service_role;

COMMENT ON TABLE public.safety_media_holds IS
  'Evidence preservation fences for safety cases. Written only by preserve_safety_media_v1, which requires an operator and a real external report reference. Recorded in the repo 2026-09-23 (Phase 7.5); the table predates this file.';

-- ─────────────────────────────────────────────────────────────────────────────
-- The essential-worker lease.
--
-- One row per scheduled essential job. `accountLifecycleScheduler` claims,
-- renews and closes a lease through `essential_worker_v1`; the deletion sweep
-- and `prune_safety_media_holds_v1` both run under it.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.essential_worker_state (
  name              text        NOT NULL,
  token             uuid,
  lease_until       timestamptz,
  last_started_at   timestamptz,
  last_succeeded_at timestamptz,
  next_due_at       timestamptz,
  first_failed_at   timestamptz,
  error_code        text,
  runs              bigint      NOT NULL DEFAULT 0,
  summary           jsonb       NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT essential_worker_state_pkey PRIMARY KEY (name)
);

ALTER TABLE public.essential_worker_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.essential_worker_state FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.essential_worker_state TO service_role;

COMMENT ON TABLE public.essential_worker_state IS
  'Lease and outcome for each scheduled essential job. Written only by essential_worker_v1. Recorded in the repo 2026-09-23 (Phase 7.5); the table predates this file.';

-- ─────────────────────────────────────────────────────────────────────────────
-- The three functions, transcribed from the live catalog.
-- ─────────────────────────────────────────────────────────────────────────────

-- Place an evidence hold. Operator-only, and only against an actual report.
CREATE OR REPLACE FUNCTION public.preserve_safety_media_v1(
  p_case text, p_actor uuid, p_object uuid, p_assessment text,
  p_report text, p_reported timestamptz, p_review timestamptz
) RETURNS timestamptz
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE o owned_media_objects; expiry timestamptz;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN RAISE EXCEPTION 'safety_operator_required'; END IF;
 IF p_case !~ '^RORA-[0-9a-f-]{36}$' OR length(btrim(p_assessment)) NOT BETWEEN 1 AND 300 OR length(btrim(p_report)) NOT BETWEEN 1 AND 300 OR p_reported IS NULL OR p_reported>clock_timestamp() OR p_review IS NULL OR p_review<=clock_timestamp() OR p_review>clock_timestamp()+interval '30 days' THEN RAISE EXCEPTION 'reviewed_actual_report_required'; END IF;
 expiry:=p_reported+interval '1 year';IF expiry<=clock_timestamp() THEN RAISE EXCEPTION 'report_preservation_period_elapsed'; END IF;
 SELECT * INTO o FROM owned_media_objects WHERE id=p_object AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'preservation_object_unavailable'; END IF;
 PERFORM touch_media_fence_v1(o.bucket,o.object_key);
 IF EXISTS(SELECT 1 FROM media_storage_fences WHERE bucket=o.bucket AND object_key=o.object_key AND state<>'live') THEN RAISE EXCEPTION 'preservation_object_removal_started'; END IF;
 INSERT INTO safety_media_holds VALUES(p_case,o.bucket,o.object_key,p_assessment,p_report,p_reported,expiry,least(p_review,expiry)) ON CONFLICT DO NOTHING;
 RETURN expiry;
END $function$;

-- Release holds whose preservation period has elapsed. Bounded per run.
CREATE OR REPLACE FUNCTION public.prune_safety_media_holds_v1()
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE n integer; BEGIN
 DELETE FROM safety_media_holds h USING(SELECT case_reference,bucket,object_key FROM safety_media_holds WHERE expires_at<=clock_timestamp() LIMIT 50) d WHERE (h.case_reference,h.bucket,h.object_key)=(d.case_reference,d.bucket,d.object_key);GET DIAGNOSTICS n=ROW_COUNT;RETURN n;END $function$;

-- Claim, renew and close an essential job's lease.
CREATE OR REPLACE FUNCTION public.essential_worker_v1(
  p_name text, p_action text, p_token uuid DEFAULT NULL::uuid, p_summary jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r public.essential_worker_state; new_token uuid;
BEGIN
 IF p_name !~ '^essential\.[a-z_]{1,50}$' THEN RAISE EXCEPTION 'invalid_worker'; END IF;
 IF p_action='claim' THEN
  INSERT INTO public.essential_worker_state(name) VALUES(p_name) ON CONFLICT DO NOTHING;
  SELECT * INTO r FROM public.essential_worker_state WHERE name=p_name FOR UPDATE;
  IF r.lease_until>clock_timestamp() OR r.next_due_at>clock_timestamp() THEN RETURN NULL; END IF;
  new_token:=gen_random_uuid();
  UPDATE public.essential_worker_state SET token=new_token,lease_until=clock_timestamp()+interval '2 minutes',last_started_at=clock_timestamp(),runs=runs+1 WHERE name=p_name RETURNING * INTO r;
 ELSIF p_action='renew' THEN
  UPDATE public.essential_worker_state SET lease_until=clock_timestamp()+interval '2 minutes'
    WHERE name=p_name AND token=p_token AND lease_until>clock_timestamp() RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'worker_claim_lost'; END IF;
 ELSIF p_action IN ('succeeded','failed') THEN
  UPDATE public.essential_worker_state SET token=NULL,lease_until=NULL,next_due_at=clock_timestamp()+interval '60 seconds',
   last_succeeded_at=CASE WHEN p_action='succeeded' THEN clock_timestamp() ELSE last_succeeded_at END,
   first_failed_at=CASE WHEN p_action='failed' THEN coalesce(first_failed_at,clock_timestamp()) ELSE NULL END,
   error_code=CASE WHEN p_action='failed' THEN left(coalesce(p_summary->>'code','essential_job_failed'),80) ELSE NULL END,
   summary=p_summary-'code'
   WHERE name=p_name AND token=p_token AND lease_until>clock_timestamp() RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'worker_claim_lost'; END IF;
 ELSE RAISE EXCEPTION 'invalid_worker_action'; END IF;
 RETURN to_jsonb(r);
END $function$;

REVOKE ALL ON FUNCTION public.preserve_safety_media_v1(text,uuid,uuid,text,text,timestamptz,timestamptz),
                       public.prune_safety_media_holds_v1(),
                       public.essential_worker_v1(text,text,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preserve_safety_media_v1(text,uuid,uuid,text,text,timestamptz,timestamptz),
                          public.prune_safety_media_holds_v1(),
                          public.essential_worker_v1(text,text,uuid,jsonb) TO service_role;

COMMIT;
