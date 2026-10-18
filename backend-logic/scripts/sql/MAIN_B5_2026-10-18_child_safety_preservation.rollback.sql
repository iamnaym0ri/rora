-- Rollback of MAIN_B5_2026-10-18_child_safety_preservation.sql.
-- REFUSES, changing nothing, while any preservation row exists: preserved
-- evidence is never dropped by a rollback. With no rows, it removes the gate's
-- extra check (restoring the live definition exactly), the two functions and
-- the two empty tables. Run only after the API no longer calls them.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $rollback$
DECLARE
  def text;
  hold_check constant text := 'IF EXISTS(SELECT 1 FROM safety_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION ''media_safety_evidence_hold''; END IF;';
  preserved_check constant text := 'IF EXISTS(SELECT 1 FROM child_safety_preserved_media WHERE bucket=p_bucket AND object_key=p_key AND preserve_until>clock_timestamp()) THEN RAISE EXCEPTION ''media_safety_evidence_hold''; END IF;';
BEGIN
  IF to_regclass('public.child_safety_preservations') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.child_safety_preservations) OR EXISTS (SELECT 1 FROM public.child_safety_preserved_media) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'child-safety preservations exist; refusing to roll back';
    END IF;
  END IF;
  def := pg_get_functiondef('public.begin_media_storage_removal_v1(text,text,text,text,uuid)'::regprocedure);
  IF position(preserved_check IN def) > 0 THEN
    EXECUTE replace(def, hold_check || E'\n ' || preserved_check, hold_check);
  END IF;
END
$rollback$;
DROP FUNCTION IF EXISTS public.child_safety_preservation_status_v1(text[]);
DROP FUNCTION IF EXISTS public.preserve_child_safety_report_subject_v1(text, uuid, uuid);
DROP TABLE IF EXISTS public.child_safety_preserved_media;
DROP TABLE IF EXISTS public.child_safety_preservations;
COMMIT;
