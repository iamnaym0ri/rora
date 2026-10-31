-- Rollback of PLATFORM-SWEEP 16 (known-content verdicts). Drops what 16 created, except the matched-digest index
-- (kept, renamed aside: it records known matches). Data: the clearance table
-- holds transient digests (7 days at most); the evidence and the pending matches are untouched. The stage then
-- scans every upload, as before 16 (its cache calls fail, and a failed cache call always means "scan").
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.index_known_content_matched_digests_v1(uuid, text[]);
DROP FUNCTION IF EXISTS public.known_content_prior_matches_v1(text[]);
DROP FUNCTION IF EXISTS public.record_known_content_clearances_v1(bigint, text[], text);
DROP FUNCTION IF EXISTS public.known_content_clearances_v1(bigint, text[], text, integer);
DROP FUNCTION IF EXISTS public.known_content_prior_match_v1(text);
DROP TABLE IF EXISTS public.known_content_clearances;
DROP INDEX IF EXISTS public.child_safety_known_content_evidence_content_idx;
-- The matched-digest index records known matches: kept, renamed aside (review R3), never dropped.
DO $$
BEGIN
  IF to_regclass('public.known_content_matched_digests') IS NOT NULL AND to_regclass('public.known_content_matched_digests_rolled_back') IS NOT NULL THEN
    -- An earlier rollback kept a copy: move these rows into it (none is lost), then remove the live table.
    INSERT INTO public.known_content_matched_digests_rolled_back SELECT * FROM public.known_content_matched_digests ON CONFLICT DO NOTHING;
    DROP TABLE public.known_content_matched_digests;
  ELSIF to_regclass('public.known_content_matched_digests') IS NOT NULL THEN
    ALTER TABLE public.known_content_matched_digests RENAME TO known_content_matched_digests_rolled_back;
    REVOKE ALL ON public.known_content_matched_digests_rolled_back FROM PUBLIC, anon, authenticated, service_role;
  END IF;
END $$;
COMMIT;
