-- PLATFORM-SWEEP 08 — held subjects that have NO media review job
-- (PS-SAFE-API-002; owner 29 Oct "re-create missing jobs for held subjects";
-- the iMac's review of bd51af75). Pre-approved (A3). NOT sensitive: one
-- read-only function; no table, row, RLS or grant on an existing table changes.
--
-- WHY: the recovery sweep paged the held subjects first and dropped the ones
-- with a job afterwards, from page zero every tick, so a stable first 1,000
-- held subjects WITH jobs starved a later subject WITHOUT one forever. This
-- function applies the "no job" filter BEFORE the limit, in keyset order, so
-- repeated bounded ticks reach every missing subject (a recreated subject
-- drops out of the result; a failing one is retried, and the caller's cursor
-- moves past it).
--
-- Reads moderation_subject_state (idx_mod_subject_unique for the order) and
-- moderation_media_jobs (moderation_media_jobs_subject_url_uidx leads with
-- subject_type, subject_id for the NOT EXISTS). SECURITY INVOKER: it runs as
-- the caller (the backend's service_role, BYPASSRLS as live); EXECUTE for
-- service_role only.
--
-- Rollback (data-preserving; nothing stored): PLATFORM_SWEEP_2026-10-29_08_missing_media_jobs.rollback.sql.
-- The backend falls back to its bounded rotating scan when the function is absent.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.held_subjects_missing_media_jobs_v1(
  p_after_type text DEFAULT NULL,
  p_after_id text DEFAULT NULL,
  p_limit integer DEFAULT 200
) RETURNS TABLE (subject_type text, subject_id text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT s.subject_type, s.subject_id
    FROM public.moderation_subject_state s
   WHERE s.decision_state = 'pending_review'
     AND s.metadata -> 'publicationGate' -> 'checks' -> 'media' ->> 'required' = 'true'
     -- Keyset: strictly after the caller's last row (NULL type = from the start).
     AND (p_after_type IS NULL OR (s.subject_type, s.subject_id) > (p_after_type, coalesce(p_after_id, '')))
     AND NOT EXISTS (
       SELECT 1 FROM public.moderation_media_jobs j
        WHERE j.subject_type = s.subject_type AND j.subject_id = s.subject_id)
   ORDER BY s.subject_type, s.subject_id
   -- Bounded whatever the caller asks: 1..1000 (NULL or < 1 -> 200).
   LIMIT CASE WHEN p_limit IS NULL OR p_limit < 1 THEN 200 ELSE least(p_limit, 1000) END;
$$;

COMMENT ON FUNCTION public.held_subjects_missing_media_jobs_v1(text, text, integer) IS
  'PS-SAFE-API-002: gate-held subjects (pending_review, media check required) with no moderation_media_jobs row, keyset-paged; read-only.';

REVOKE ALL ON FUNCTION public.held_subjects_missing_media_jobs_v1(text, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.held_subjects_missing_media_jobs_v1(text, text, integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.held_subjects_missing_media_jobs_v1(text, text, integer) TO service_role;

COMMIT;
