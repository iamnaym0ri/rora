-- Rollback of PLATFORM-SWEEP 16 (known-content verdicts). Drops only what 16 created. Data: the clearance table
-- holds transient digests (7 days at most); the evidence and the pending matches are untouched. The stage then
-- scans every upload, as before 16 (its cache calls fail, and a failed cache call always means "scan").
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.record_known_content_clearances_v1(bigint, text[], text);
DROP FUNCTION IF EXISTS public.known_content_clearances_v1(bigint, text[], text, integer);
DROP FUNCTION IF EXISTS public.known_content_prior_match_v1(text);
DROP TABLE IF EXISTS public.known_content_clearances;
DROP INDEX IF EXISTS public.child_safety_known_content_evidence_content_idx;
COMMIT;
