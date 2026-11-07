-- Migration 45 (PLATFORM-SWEEP round 2.2.6 S-04, owner 7 Nov; pre-approved): withhold ONE stored media object at once
-- from a Cloudflare CSAM Scanning Tool notice. Cloudflare exposes no detection API (developers.cloudflare.com
-- cache/reference/csam-scanning, 1 May 2026): it emails the matched file paths, and the owner pastes one into the
-- portal action "Cloudflare CSAM notice" (root, step-up, audited). The API resolves the object and calls this
-- function BEFORE the normal known-content match handling (seal, case, hold, suspension, report, alert).
--
-- Sensitivity: SENSITIVE (child-safety, byte authority). Adds one SECURITY DEFINER function for service_role that
-- writes the existing object fence (media_object_withholds + its append-only events, migration 24) and enqueues the
-- existing durable CDN invalidation (enqueue_media_invalidation_v1). No table, column or grant on a table changes;
-- no existing row is rewritten except re-withholding a previously RELEASED object (exactly what the re-check does).
-- Withhold-only: no byte is deleted. Reversible only by the operator (release_media_withhold_v1, unchanged).
-- Locks: row-level on the one withhold row. Backfill: none.
-- Rollback (..._45_cloudflare_notice_withhold.rollback.sql): drops this function only; every withhold and event stays.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.media_object_withholds') IS NULL OR to_regclass('public.media_object_withhold_events') IS NULL
     OR to_regprocedure('public.enqueue_media_invalidation_v1()') IS NULL THEN
    RAISE EXCEPTION 'migration_45_requires_migration_24';
  END IF;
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
COMMIT;
