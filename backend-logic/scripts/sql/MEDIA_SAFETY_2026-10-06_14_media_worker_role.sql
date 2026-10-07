-- Media safety 14 ★ STOP-AND-ASK (creates a database role and its grants):
-- the least-privilege identity for the media worker (handoff §7; contract §3.9).
--
-- Today the worker connects with the API's DATABASE_URL: the table owner
-- (`postgres`, BYPASSRLS, owner of every public table). A SECURITY DEFINER
-- function restricts nothing for a caller that can also write the tables
-- directly. This role can do only what screening needs:
--
--   rora_media_worker  NOLOGIN, NOINHERIT, NOBYPASSRLS, not a member of any role.
--     EXECUTE  media_safety_claim_jobs_v1, media_safety_fail_job_v1,
--              media_safety_apply_automated_decision_v1, media_safety_active_policy_v1,
--              media_safety_worker_legal_documents_v1, media_safety_record_worker_run_v1
--     SELECT/INSERT/UPDATE  media_screening_results (own policy; RLS stays on)
--     USAGE    schema public
--   Nothing else: no direct read or write of moderation_subject_state,
--   moderation_events, moderation_media_jobs, media_admissions, messages, posts,
--   accounts, child-safety tables or storage. The decision functions run as
--   their owner and are the only way its results reach the moderation state.
--
-- Two narrow SECURITY DEFINER helpers replace the worker's direct reads/writes
-- of RLS-protected tables, so no existing table's RLS or grants change:
--   media_safety_worker_legal_documents_v1() -> TABLE(kind, id, version, sha256, content_text)
--     the documents in force (embed-worker/legal_release.py's database fallback)
--   media_safety_record_worker_run_v1(p_process_key, p_run_id, p_started_at, p_outcome,
--     p_duration_ms, p_rows_affected, p_detail, p_release_id) -> boolean
--     the platform_process_runs heartbeat row (process key 'worker.embed' -- the existing
--     worker heartbeat the control plane reads -- or 'embed-worker%' / 'media-worker%' only)
--
-- Cutover (an OPERATOR step at release, not this migration): create a login
-- for the worker -- e.g. a role `rora_media_worker_login` LOGIN PASSWORD <secret>
-- IN ROLE rora_media_worker, or ALTER ROLE rora_media_worker LOGIN PASSWORD --
-- and give only the worker service that DATABASE_URL (through the pooler,
-- user rora_media_worker_login.<tenant>). This migration creates no credential.
-- Not covered by this role (the worker's other duties, which still use the
-- owner URL until they are split or moved behind functions): post embeddings,
-- seed assets, classification tripwire, and the legacy post-publication and
-- message screening paths that write moderation_subject_state directly.
--
-- Rollback: MEDIA_SAFETY_2026-10-06_14_media_worker_role.rollback.sql
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_14_media_worker_role.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rora_media_worker') THEN
    CREATE ROLE rora_media_worker NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
COMMENT ON ROLE rora_media_worker IS 'Media-safety worker: screening through media_safety_* functions only (MEDIA_SAFETY_2026-10-06_14).';

CREATE OR REPLACE FUNCTION public.media_safety_worker_legal_documents_v1()
 RETURNS TABLE(kind text, id text, version text, sha256 text, content_text text)
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT d.kind, d.id, d.version, d.sha256, d.content_text
    FROM public.legal_current_documents c
    JOIN public.legal_documents d ON d.id IN (c.terms_id, c.privacy_id)
   WHERE c.singleton
$$;

CREATE OR REPLACE FUNCTION public.media_safety_record_worker_run_v1(p_process_key text, p_run_id text, p_started_at timestamptz,
  p_outcome text, p_duration_ms integer, p_rows_affected integer, p_detail jsonb, p_release_id text DEFAULT NULL)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF p_process_key IS NULL OR (p_process_key <> 'worker.embed' AND p_process_key NOT LIKE 'embed-worker%' AND p_process_key NOT LIKE 'media-worker%')
     OR length(p_process_key) > 120 OR p_run_id IS NULL OR length(p_run_id) > 200 OR p_outcome NOT IN ('succeeded','failed') THEN
    RAISE EXCEPTION 'worker_run_invalid';
  END IF;
  INSERT INTO public.platform_process_runs (process_key, run_id, started_at, finished_at, outcome, duration_ms, rows_affected, detail, release_id)
  VALUES (p_process_key, p_run_id, p_started_at, now(), p_outcome, greatest(p_duration_ms, 0), p_rows_affected,
    CASE WHEN jsonb_typeof(p_detail) = 'object' THEN p_detail ELSE '{}'::jsonb END, left(p_release_id, 120))
  ON CONFLICT (process_key, run_id) DO NOTHING;
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.media_safety_worker_legal_documents_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_record_worker_run_v1(text, text, timestamptz, text, integer, integer, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_worker_legal_documents_v1() TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_record_worker_run_v1(text, text, timestamptz, text, integer, integer, jsonb, text) TO service_role;

GRANT USAGE ON SCHEMA public TO rora_media_worker;
GRANT EXECUTE ON FUNCTION public.media_safety_active_policy_v1() TO rora_media_worker;
GRANT EXECUTE ON FUNCTION public.media_safety_claim_jobs_v1(text, integer, text[]) TO rora_media_worker;
GRANT EXECUTE ON FUNCTION public.media_safety_fail_job_v1(bigint, text, integer, text, integer, integer) TO rora_media_worker;
GRANT EXECUTE ON FUNCTION public.media_safety_apply_automated_decision_v1(bigint, text, integer, uuid, text, uuid, jsonb) TO rora_media_worker;
GRANT EXECUTE ON FUNCTION public.media_safety_worker_legal_documents_v1() TO rora_media_worker;
GRANT EXECUTE ON FUNCTION public.media_safety_record_worker_run_v1(text, text, timestamptz, text, integer, integer, jsonb, text) TO rora_media_worker;
GRANT SELECT, INSERT, UPDATE ON TABLE public.media_screening_results TO rora_media_worker;
DROP POLICY IF EXISTS media_screening_results_worker ON public.media_screening_results;
CREATE POLICY media_screening_results_worker ON public.media_screening_results
  FOR ALL TO rora_media_worker USING (true) WITH CHECK (true);

COMMIT;
