-- Migration 45 (PLATFORM-SWEEP round 2.2.6 S-04, owner 7 Nov; pre-approved; corrected for iMac #2152 R1 /
-- PS-SAFE-API-756 before any apply): the Cloudflare CSAM Scanning Tool notice intake. Cloudflare exposes no detection
-- API (developers.cloudflare.com cache/reference/csam-scanning, 1 May 2026): it emails the matched file paths, and the
-- owner pastes one into the portal action "Cloudflare CSAM notice" (root, step-up, audited).
--
-- Withholding the bytes is necessary but does not complete the notice: the evidence, the case, the suspension and the
-- report must follow. So each notice is a durable, RESUMABLE intake:
--   begin_cloudflare_notice_v1    ONE serialized step (an advisory lock on the object, so two FIRST callers - for whom
--                                 no row exists yet to lock - are serialized too): withhold the object (the existing
--                                 object fence + its append-only event + the durable CDN invalidation), then create or
--                                 resume the ONE intake for this withhold episode (media_object_withholds.withheld_at),
--                                 with a claim (600 s). A completed intake answers its outcome; a live claim
--                                 answers busy; anything else is resumed.
--   advance_cloudflare_notice_v1  fenced steps: open (a failed owner/byte read, retried on re-paste) -> handling (the
--                                 evidence id is recorded BEFORE the match handler runs) -> handled; or -> manual (the
--                                 bytes are gone or kept failing: the owner is alerted to handle it by hand).
--                                 iMac #2156 R1b: ONE writer per attempt. The handler heartbeats the claim before each
--                                 durable side effect; a lost claim stops it. A re-paste of an unfinished attempt
--                                 finishes it (durable record) or hands it to the owner (manual); it never runs a
--                                 second handler.
--                                 iMac #2163: a worker whose result was NOT proven durable marks the attempt
--                                 UNRESOLVED and keeps its evidence id (a lost reply may hide a committed write). The
--                                 next paste reconciles by that id: recorded -> handled; proven absent -> a new
--                                 attempt with a NEW evidence id, which this function allows ONLY when no recorded or
--                                 fallback row exists for the old id (checked in the same transaction) and the attempt
--                                 has settled for 120 s; unreadable -> manual ("a case may already exist").
--   Claims: ONE duration, 600 s (the API's NOTICE_CLAIM_SECONDS), for begin, handling and heartbeat.
--   known_content_attempt_recorded_v1  whether a handling attempt's evidence id reached the database (recorded match
--                                 or the migration 04 fallback), so a resumed notice never opens a second case.
-- Sensitivity: SENSITIVE (child-safety, byte authority). New table cloudflare_notice_intakes (RLS on, no policy;
-- service_role SELECT only; every write through the functions) and four SECURITY DEFINER functions for service_role.
-- Existing tables: no column, constraint or grant changes; the only existing rows written are the object fence's own
-- (re-withholding a previously RELEASED object, exactly what the re-check does). Withhold-only: no byte is deleted;
-- reversible only by the operator (release_media_withhold_v1, unchanged). Locks: the object's advisory lock and its
-- rows. Backfill: none.
-- Rollback (..._45_cloudflare_notice_withhold.rollback.sql): drops the four functions; drops the intake table only
-- when it is empty (locked first), otherwise keeps it; every withhold and event stays.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.media_object_withholds') IS NULL OR to_regclass('public.media_object_withhold_events') IS NULL
     OR to_regprocedure('public.enqueue_media_invalidation_v1()') IS NULL THEN
    RAISE EXCEPTION 'migration_45_requires_migration_24';
  END IF;
  IF to_regclass('public.child_safety_known_content_evidence') IS NULL OR to_regclass('public.child_safety_known_content_pending') IS NULL THEN
    RAISE EXCEPTION 'migration_45_requires_migrations_01_04';
  END IF;
  IF to_regclass('public.cloudflare_notice_intakes') IS NOT NULL THEN RAISE EXCEPTION 'migration_45_already_applied'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.withhold_media_object_v1(p_bucket text, p_key text, p_sha256 text, p_actor text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE v_now timestamptz := clock_timestamp(); w public.media_object_withholds;
BEGIN
  IF p_bucket IS NULL OR length(btrim(p_bucket)) NOT BETWEEN 1 AND 100 OR p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 1024
     OR p_bucket = 'child-safety-evidence' THEN
    RAISE EXCEPTION 'media_withhold_target_invalid' USING ERRCODE = '22023';
  END IF;
  IF p_sha256 IS NOT NULL AND p_sha256 !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'media_withhold_digest_invalid' USING ERRCODE = '22023'; END IF;
  IF p_actor IS NULL OR p_actor !~ '^[a-z_]{1,40}:[A-Za-z0-9._:-]{1,70}$' THEN RAISE EXCEPTION 'media_withhold_actor_invalid' USING ERRCODE = '22023'; END IF;
  SELECT * INTO w FROM public.media_object_withholds WHERE bucket = p_bucket AND object_key = p_key FOR UPDATE;
  IF FOUND AND w.released_at IS NULL THEN RETURN 'already_withheld'; END IF;
  INSERT INTO public.media_object_withholds (bucket, object_key, content_sha256, withheld_at)
  VALUES (p_bucket, p_key, p_sha256, v_now)
  ON CONFLICT (bucket, object_key) DO UPDATE
    SET withheld_at = EXCLUDED.withheld_at, content_sha256 = coalesce(EXCLUDED.content_sha256, media_object_withholds.content_sha256),
        released_at = NULL, released_by = NULL, release_note = NULL;
  INSERT INTO public.media_object_withhold_events (bucket, object_key, event, content_sha256, actor, at)
  VALUES (p_bucket, p_key, 'withheld', p_sha256, p_actor, v_now);
  PERFORM public.enqueue_media_invalidation_v1();
  RETURN 'withheld';
END $$;
REVOKE ALL ON FUNCTION public.withhold_media_object_v1(text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.withhold_media_object_v1(text,text,text,text) TO service_role;

CREATE TABLE public.cloudflare_notice_intakes (
  intake_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL CHECK (length(btrim(bucket)) BETWEEN 1 AND 100 AND bucket <> 'child-safety-evidence'),
  object_key text NOT NULL CHECK (length(object_key) BETWEEN 1 AND 1024),
  withheld_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','handling','unresolved','handled','manual')),
  evidence_id uuid,
  case_reference text CHECK (case_reference IS NULL OR length(case_reference) BETWEEN 1 AND 100),
  owner_state text CHECK (owner_state IS NULL OR owner_state IN ('known','absent')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 1000),
  last_failure text CHECK (last_failure IS NULL OR last_failure ~ '^[a-z0-9_]{1,60}$'),
  claim_token uuid,
  lease_until timestamptz,
  actor text NOT NULL CHECK (actor ~ '^[a-z_]{1,40}:[A-Za-z0-9._:-]{1,70}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  handling_started_at timestamptz,
  completed_at timestamptz,
  CONSTRAINT cloudflare_notice_intakes_terminal CHECK ((state IN ('handled','manual')) = (completed_at IS NOT NULL)),
  CONSTRAINT cloudflare_notice_intakes_handling CHECK (state NOT IN ('handling','unresolved','handled') OR (evidence_id IS NOT NULL AND handling_started_at IS NOT NULL AND owner_state IS NOT NULL)),
  CONSTRAINT cloudflare_notice_intakes_unresolved CHECK (state <> 'unresolved' OR last_failure IS NOT NULL),
  CONSTRAINT cloudflare_notice_intakes_manual CHECK (state <> 'manual' OR last_failure IS NOT NULL),
  CONSTRAINT cloudflare_notice_intakes_lease CHECK ((claim_token IS NULL) = (lease_until IS NULL) AND (completed_at IS NULL OR claim_token IS NULL))
);
-- One intake per withhold episode: a re-paste resumes it; a new notice after the operator released the object is new.
CREATE UNIQUE INDEX cloudflare_notice_intakes_one_per_episode ON public.cloudflare_notice_intakes (bucket, object_key, withheld_at);
ALTER TABLE public.cloudflare_notice_intakes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cloudflare_notice_intakes FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.cloudflare_notice_intakes TO service_role;
COMMENT ON TABLE public.cloudflare_notice_intakes IS
  'Round 2.2.6 S-04 / PS-SAFE-API-756: one resumable intake per Cloudflare CSAM notice and withhold episode. Written only by begin/advance_cloudflare_notice_v1. No path, URL or user data beyond the object key.';

CREATE OR REPLACE FUNCTION public.begin_cloudflare_notice_v1(p_bucket text, p_key text, p_actor text, p_lease_seconds integer DEFAULT 600)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE v_withhold text; w public.media_object_withholds; i public.cloudflare_notice_intakes; v_token uuid := gen_random_uuid(); v_created boolean := false;
BEGIN
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 3600 THEN RAISE EXCEPTION 'cloudflare_notice_lease_invalid' USING ERRCODE = '22023'; END IF;
  -- Serializes every caller for this object, two first callers included (FOR UPDATE cannot lock an absent row).
  PERFORM pg_advisory_xact_lock(hashtextextended('rora-cloudflare-notice:' || coalesce(p_bucket, '') || '/' || coalesce(p_key, ''), 0));
  v_withhold := public.withhold_media_object_v1(p_bucket, p_key, NULL, p_actor);
  SELECT * INTO w FROM public.media_object_withholds WHERE bucket = p_bucket AND object_key = p_key;
  IF NOT FOUND OR w.released_at IS NOT NULL THEN RAISE EXCEPTION 'cloudflare_notice_withhold_missing'; END IF;
  SELECT * INTO i FROM public.cloudflare_notice_intakes WHERE bucket = p_bucket AND object_key = p_key AND withheld_at = w.withheld_at FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.cloudflare_notice_intakes (bucket, object_key, withheld_at, actor) VALUES (p_bucket, p_key, w.withheld_at, p_actor) RETURNING * INTO i;
    v_created := true;
  END IF;
  IF i.completed_at IS NOT NULL THEN
    RETURN jsonb_build_object('intakeId', i.intake_id, 'state', i.state, 'created', false, 'withhold', v_withhold, 'busy', false,
      'caseReference', i.case_reference, 'evidenceId', i.evidence_id);
  END IF;
  IF i.lease_until IS NOT NULL AND i.lease_until > clock_timestamp() THEN
    RETURN jsonb_build_object('intakeId', i.intake_id, 'state', i.state, 'created', false, 'withhold', v_withhold, 'busy', true);
  END IF;
  -- Issuing a claim is not activity of the attempt: updated_at stays the last state change or heartbeat, which the
  -- orphan window and the 120 s settle check are measured from (a re-paste never restarts either).
  UPDATE public.cloudflare_notice_intakes
     SET claim_token = v_token, lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds)
   WHERE intake_id = i.intake_id;
  RETURN jsonb_build_object('intakeId', i.intake_id, 'state', i.state, 'created', v_created, 'withhold', v_withhold, 'busy', false,
    'token', v_token, 'evidenceId', i.evidence_id, 'attempts', i.attempts, 'handlingStartedAt', i.handling_started_at,
    'lastActivityAt', i.updated_at);
END $$;

-- Fenced steps under the live claim:
--   open -> open        a failure note (owner or byte read); the claim is released so a re-paste resumes at once
--   open -> handling    a new evidence id, recorded BEFORE the match handler runs
--   handling heartbeat  the handling worker, before each durable side effect: extends the claim
--   handling -> unresolved   the worker's own result was not proven durable: the SAME evidence id is kept
--   unresolved -> unresolved a failure note while reconciling (owner or byte read for the replacement failed): the
--                            attempt is counted and the claim released; the evidence id and every safeguard stay
--   unresolved -> handling   a NEW evidence id, only if no recorded or fallback row exists for the old one and the
--                            attempt has been unresolved for at least 120 s (a lost reply may hide a slow commit)
--   handling | unresolved -> handled;  open | handling | unresolved -> manual
CREATE OR REPLACE FUNCTION public.advance_cloudflare_notice_v1(p_intake uuid, p_token uuid, p_state text, p_evidence uuid DEFAULT NULL,
  p_owner_state text DEFAULT NULL, p_case text DEFAULT NULL, p_failure text DEFAULT NULL, p_lease_seconds integer DEFAULT 600)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE i public.cloudflare_notice_intakes;
BEGIN
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 3600 THEN RAISE EXCEPTION 'cloudflare_notice_lease_invalid' USING ERRCODE = '22023'; END IF;
  SELECT * INTO i FROM public.cloudflare_notice_intakes WHERE intake_id = p_intake FOR UPDATE;
  IF NOT FOUND OR i.claim_token IS NULL OR i.claim_token IS DISTINCT FROM p_token OR i.lease_until <= clock_timestamp() THEN
    RAISE EXCEPTION 'cloudflare_notice_claim_lost';
  END IF;
  IF p_state IN ('open','unresolved','manual') AND (p_failure IS NULL OR p_failure !~ '^[a-z0-9_]{1,60}$') THEN
    RAISE EXCEPTION 'cloudflare_notice_failure_required' USING ERRCODE = '22023';
  END IF;
  IF p_state = 'open' AND i.state = 'open' THEN
    UPDATE public.cloudflare_notice_intakes SET attempts = least(i.attempts + 1, 1000), last_failure = p_failure, claim_token = NULL, lease_until = NULL,
      updated_at = clock_timestamp() WHERE intake_id = p_intake;
  ELSIF p_state = 'handling' AND i.state IN ('open','unresolved') THEN
    IF p_evidence IS NULL OR p_owner_state IS NULL OR p_owner_state NOT IN ('known','absent') OR p_evidence IS NOT DISTINCT FROM i.evidence_id THEN
      RAISE EXCEPTION 'cloudflare_notice_handling_invalid' USING ERRCODE = '22023';
    END IF;
    IF i.state = 'unresolved' THEN
      IF EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence e WHERE e.evidence_id = i.evidence_id)
         OR EXISTS (SELECT 1 FROM public.child_safety_known_content_pending x WHERE x.evidence_id = i.evidence_id) THEN
        RAISE EXCEPTION 'cloudflare_notice_attempt_recorded';
      END IF;
      IF i.updated_at > clock_timestamp() - interval '120 seconds' THEN RAISE EXCEPTION 'cloudflare_notice_attempt_settling'; END IF;
    END IF;
    UPDATE public.cloudflare_notice_intakes SET state = 'handling', evidence_id = p_evidence, owner_state = p_owner_state, handling_started_at = clock_timestamp(),
      lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds), updated_at = clock_timestamp() WHERE intake_id = p_intake;
  ELSIF p_state = 'heartbeat' AND i.state = 'handling' THEN
    UPDATE public.cloudflare_notice_intakes SET lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds), updated_at = clock_timestamp()
     WHERE intake_id = p_intake;
    RETURN 'handling';
  ELSIF p_state = 'unresolved' AND i.state IN ('handling','unresolved') THEN
    UPDATE public.cloudflare_notice_intakes SET state = 'unresolved', attempts = least(i.attempts + 1, 1000), last_failure = p_failure, claim_token = NULL,
      lease_until = NULL, updated_at = clock_timestamp() WHERE intake_id = p_intake;
  ELSIF p_state = 'handled' AND i.state IN ('handling','unresolved') THEN
    IF p_case IS NOT NULL AND length(p_case) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'cloudflare_notice_case_invalid' USING ERRCODE = '22023'; END IF;
    UPDATE public.cloudflare_notice_intakes SET state = 'handled', case_reference = p_case, completed_at = clock_timestamp(), claim_token = NULL, lease_until = NULL,
      updated_at = clock_timestamp() WHERE intake_id = p_intake;
  ELSIF p_state = 'manual' AND i.state IN ('open','handling','unresolved') THEN
    UPDATE public.cloudflare_notice_intakes SET state = 'manual', last_failure = p_failure, attempts = least(i.attempts + 1, 1000), completed_at = clock_timestamp(),
      claim_token = NULL, lease_until = NULL, updated_at = clock_timestamp() WHERE intake_id = p_intake;
  ELSE
    RAISE EXCEPTION 'cloudflare_notice_transition_invalid';
  END IF;
  RETURN p_state;
END $$;

-- Whether a match-handling attempt's evidence id reached the database: a recorded match (with its case) or the
-- migration 04 fallback. The API also checks the evidence bucket's pending record and its local spool.
CREATE OR REPLACE FUNCTION public.known_content_attempt_recorded_v1(p_evidence_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence e WHERE e.evidence_id = p_evidence_id)
      THEN jsonb_build_object('state', 'recorded', 'caseReference', (SELECT e.case_reference FROM public.child_safety_known_content_evidence e WHERE e.evidence_id = p_evidence_id))
    WHEN EXISTS (SELECT 1 FROM public.child_safety_known_content_pending p WHERE p.evidence_id = p_evidence_id)
      THEN jsonb_build_object('state', 'pending', 'caseReference', NULL)
    ELSE jsonb_build_object('state', 'none', 'caseReference', NULL) END;
$$;

REVOKE ALL ON FUNCTION public.begin_cloudflare_notice_v1(text,text,text,integer), public.advance_cloudflare_notice_v1(uuid,uuid,text,uuid,text,text,text,integer),
  public.known_content_attempt_recorded_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_cloudflare_notice_v1(text,text,text,integer), public.advance_cloudflare_notice_v1(uuid,uuid,text,uuid,text,text,text,integer),
  public.known_content_attempt_recorded_v1(uuid) TO service_role;
COMMIT;
