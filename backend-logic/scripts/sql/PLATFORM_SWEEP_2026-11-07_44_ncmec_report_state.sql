-- Migration 44 (PLATFORM-SWEEP round 2.2.6 S-03, owner 7 Nov; pre-approved): the per-case state of an automated
-- NCMEC CyberTipline report, so a known-content case is reported EXACTLY ONCE, survives a crash, and never yields a
-- duplicate. The reporter code is OFF until the owner sets NCMEC_CYBERTIP_USERNAME / _PASSWORD / _ENVIRONMENT.
--
-- Sensitivity: SENSITIVE (child-safety records). Adds nullable columns to child_safety_cases (2 rows live, no
-- trigger, RLS on with no policy, service_role SELECT) and three SECURITY DEFINER functions for service_role.
-- No existing row is rewritten: the new columns start NULL / '{}' (a constant default is metadata-only).
-- Locks: ACCESS EXCLUSIVE on child_safety_cases for the ALTER only (brief; 5 s lock timeout). Backfill: none.
-- Compatibility: existing readers select named columns; record_child_safety_report_v1 (the manual path) is
-- unchanged and keeps working. A case with a recorded manual report is never claimed for an automated one, and a
-- finished PRODUCTION report records the NCMEC report ID the same way the manual path does.
-- State machine (one row = one case):
--   NULL --claim--> claimed --/submit ok--> opened --/upload ok--> uploaded --/fileinfo ok--> described --/finish--> finished
--   any non-terminal --failure or crash without the bytes--> manual   (the owner files by hand; the manual alert stands)
--   a lease (claim token) fences every step; an expired lease can be reclaimed once, never two writers.
-- Rollback (..._44_ncmec_report_state.rollback.sql): drops the three functions only; the columns and every
-- recorded report ID and state are KEPT (data-preserving).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.child_safety_cases') IS NULL THEN RAISE EXCEPTION 'migration_44_child_safety_cases_missing'; END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.child_safety_cases'::regclass AND attname LIKE 'ncmec_%' AND NOT attisdropped)
  THEN RAISE EXCEPTION 'migration_44_already_applied'; END IF;
END $$;
ALTER TABLE public.child_safety_cases
  ADD COLUMN ncmec_report_state text,
  ADD COLUMN ncmec_environment text,
  ADD COLUMN ncmec_report_id text,
  ADD COLUMN ncmec_claim_token uuid,
  ADD COLUMN ncmec_lease_until timestamptz,
  ADD COLUMN ncmec_detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN ncmec_updated_at timestamptz,
  ADD CONSTRAINT child_safety_cases_ncmec_state_check
    CHECK (ncmec_report_state IS NULL OR ncmec_report_state IN ('claimed','opened','uploaded','described','finished','manual')),
  ADD CONSTRAINT child_safety_cases_ncmec_environment_check
    CHECK ((ncmec_report_state IS NULL) = (ncmec_environment IS NULL)
       AND (ncmec_environment IS NULL OR ncmec_environment IN ('test','production'))),
  ADD CONSTRAINT child_safety_cases_ncmec_report_id_check
    CHECK ((ncmec_report_id IS NULL OR length(ncmec_report_id) BETWEEN 1 AND 100)
       AND (ncmec_report_state IS NULL OR ncmec_report_state NOT IN ('opened','uploaded','described','finished') OR ncmec_report_id IS NOT NULL)),
  ADD CONSTRAINT child_safety_cases_ncmec_detail_check
    CHECK (jsonb_typeof(ncmec_detail) = 'object' AND pg_column_size(ncmec_detail) <= 8192),
  ADD CONSTRAINT child_safety_cases_ncmec_lease_check
    CHECK ((ncmec_claim_token IS NULL) = (ncmec_lease_until IS NULL)
       AND (ncmec_report_state IS NULL OR ncmec_report_state NOT IN ('finished','manual') OR ncmec_claim_token IS NULL));
COMMENT ON COLUMN public.child_safety_cases.ncmec_report_state IS
  'Automated CyberTipline report (round 2.2.6 S-03): claimed|opened|uploaded|described|finished|manual. NULL = never attempted (manual path only). Written only by claim/advance_ncmec_report_v1.';

-- Claim (or reclaim after an expired lease) the case's one automated report. Returns NULL when the case is not
-- eligible: unknown, not a known-content match (origin specialist_match), already reported, closed, terminal, or
-- held by a live lease. A reclaim returns the stored state, report id and detail so recovery continues exactly.
CREATE OR REPLACE FUNCTION public.claim_ncmec_report_v1(p_case text, p_environment text, p_lease_seconds integer DEFAULT 600)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE c public.child_safety_cases; v_token uuid := gen_random_uuid(); v_reclaim boolean := false;
BEGIN
  IF p_environment IS NULL OR p_environment NOT IN ('test','production') THEN RAISE EXCEPTION 'ncmec_environment_invalid'; END IF;
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 3600 THEN RAISE EXCEPTION 'ncmec_lease_invalid'; END IF;
  SELECT * INTO c FROM public.child_safety_cases WHERE case_reference = p_case FOR UPDATE;
  IF NOT FOUND OR c.origin IS DISTINCT FROM 'specialist_match' OR c.state IN ('resolved','closed_no_escalation') THEN RETURN NULL; END IF;
  IF c.ncmec_report_state IS NULL THEN
    IF c.external_report_status IS DISTINCT FROM 'not_reported' THEN RETURN NULL; END IF;
  ELSE
    IF c.ncmec_report_state IN ('finished','manual') THEN RETURN NULL; END IF;
    IF c.ncmec_environment IS DISTINCT FROM p_environment THEN RETURN NULL; END IF;
    IF c.ncmec_lease_until IS NOT NULL AND c.ncmec_lease_until > clock_timestamp() THEN RETURN NULL; END IF;
    v_reclaim := true;
  END IF;
  UPDATE public.child_safety_cases
     SET ncmec_report_state = coalesce(c.ncmec_report_state, 'claimed'), ncmec_environment = p_environment,
         ncmec_claim_token = v_token, ncmec_lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds),
         ncmec_updated_at = clock_timestamp()
   WHERE case_reference = p_case;
  RETURN jsonb_build_object('token', v_token, 'state', coalesce(c.ncmec_report_state, 'claimed'), 'reclaimed', v_reclaim,
    'reportId', c.ncmec_report_id, 'environment', p_environment, 'detail', c.ncmec_detail);
END $$;

-- Advance one step under a live claim. Only the listed transitions; the report id is set once (at opened) and can
-- never change. A finished PRODUCTION report records the NCMEC report id as the case's external report (as the
-- manual path does) unless a report was recorded by hand meanwhile; a finished TEST report changes nothing else.
CREATE OR REPLACE FUNCTION public.advance_ncmec_report_v1(p_case text, p_token uuid, p_state text, p_report_id text DEFAULT NULL,
  p_detail jsonb DEFAULT '{}'::jsonb, p_lease_seconds integer DEFAULT 600)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE c public.child_safety_cases; v_terminal boolean := p_state IN ('finished','manual');
BEGIN
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 3600 THEN RAISE EXCEPTION 'ncmec_lease_invalid'; END IF;
  IF p_detail IS NULL OR jsonb_typeof(p_detail) <> 'object' THEN RAISE EXCEPTION 'ncmec_detail_invalid'; END IF;
  SELECT * INTO c FROM public.child_safety_cases WHERE case_reference = p_case FOR UPDATE;
  IF NOT FOUND OR c.ncmec_claim_token IS NULL OR c.ncmec_claim_token IS DISTINCT FROM p_token
     OR c.ncmec_lease_until IS NULL OR c.ncmec_lease_until <= clock_timestamp() THEN RAISE EXCEPTION 'ncmec_claim_lost'; END IF;
  IF NOT ((c.ncmec_report_state, p_state) IN (('claimed','opened'),('opened','uploaded'),('uploaded','described'),('described','finished'))
          OR (p_state = 'manual' AND c.ncmec_report_state IN ('claimed','opened','uploaded','described'))) THEN
    RAISE EXCEPTION 'ncmec_transition_invalid';
  END IF;
  IF p_state = 'opened' THEN
    IF p_report_id IS NULL OR length(btrim(p_report_id)) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'ncmec_report_id_required'; END IF;
  ELSIF p_report_id IS NOT NULL AND p_report_id IS DISTINCT FROM c.ncmec_report_id THEN
    RAISE EXCEPTION 'ncmec_report_id_mismatch';
  END IF;
  UPDATE public.child_safety_cases
     SET ncmec_report_state = p_state,
         ncmec_report_id = CASE WHEN p_state = 'opened' THEN btrim(p_report_id) ELSE c.ncmec_report_id END,
         ncmec_detail = c.ncmec_detail || p_detail,
         ncmec_claim_token = CASE WHEN v_terminal THEN NULL ELSE c.ncmec_claim_token END,
         ncmec_lease_until = CASE WHEN v_terminal THEN NULL ELSE clock_timestamp() + make_interval(secs => p_lease_seconds) END,
         ncmec_updated_at = clock_timestamp(),
         external_report_status = CASE WHEN p_state = 'finished' AND c.ncmec_environment = 'production' AND c.external_report_status = 'not_reported'
                                       THEN 'reported' ELSE c.external_report_status END,
         external_report_reference = CASE WHEN p_state = 'finished' AND c.ncmec_environment = 'production' AND c.external_report_status = 'not_reported'
                                       THEN c.ncmec_report_id ELSE c.external_report_reference END,
         external_reported_at = CASE WHEN p_state = 'finished' AND c.ncmec_environment = 'production' AND c.external_report_status = 'not_reported'
                                       THEN clock_timestamp() ELSE c.external_reported_at END,
         state = CASE WHEN p_state = 'finished' AND c.ncmec_environment = 'production' AND c.external_report_status = 'not_reported'
                       AND c.state NOT IN ('resolved','closed_no_escalation') THEN 'awaiting_external_report' ELSE c.state END,
         updated_at = CASE WHEN p_state = 'finished' THEN now() ELSE c.updated_at END
   WHERE case_reference = p_case;
  RETURN p_state;
END $$;

-- Cases whose automated report stopped mid-way (an expired lease on a non-terminal state): recovery reclaims each.
CREATE OR REPLACE FUNCTION public.list_stale_ncmec_reports_v1(p_limit integer DEFAULT 20)
RETURNS TABLE(case_reference text, ncmec_report_state text, ncmec_environment text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
  SELECT c.case_reference, c.ncmec_report_state, c.ncmec_environment FROM public.child_safety_cases c
   WHERE c.ncmec_report_state IN ('claimed','opened','uploaded','described') AND c.ncmec_lease_until <= clock_timestamp()
   ORDER BY c.ncmec_updated_at NULLS FIRST LIMIT least(greatest(coalesce(p_limit, 20), 1), 100);
$$;

REVOKE ALL ON FUNCTION public.claim_ncmec_report_v1(text,text,integer), public.advance_ncmec_report_v1(text,uuid,text,text,jsonb,integer),
  public.list_stale_ncmec_reports_v1(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ncmec_report_v1(text,text,integer), public.advance_ncmec_report_v1(text,uuid,text,text,jsonb,integer),
  public.list_stale_ncmec_reports_v1(integer) TO service_role;
COMMIT;
