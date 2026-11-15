-- Release 2.2.19e (owner brief B3), migration 57: a discarded Verse gives its address back (forward).
--
-- Owner, 15 Nov 2026: creating a Verse on the iPhone failed on the last step, and every retry then said the address
-- was taken although no such Verse could be seen. `verses.slug` carries a global unique index and V2 never deletes a
-- Verse row, so a Verse that will never be finished held its address for good.
--   release_verse_address_v1   new: for a DISCARDED Verse only, replaces its address with `released--<verse_id>` so the
--                              address can be chosen again. The row, its status and its history stay: the address it
--                              held is still in its builder_config and in the owner audit log. Idempotent. Any other
--                              status is refused: an active Verse is live, an archived one can be restored, and an
--                              unfinished one must be discarded first (through the lifecycle authority).
-- Addresses containing `--` are reserved for this (the API refuses them from 2.2.19e; the app's address field can never
-- produce one). If a row already holds the plain tombstone, a short suffix keeps it unique.
-- No table, column, index, trigger or existing grant changes. Execute: service_role only.
-- Verify: PLATFORM_SWEEP_2026-11-15_57_verse_address_release.verify.sql.
-- Rollback: PLATFORM_SWEEP_2026-11-15_57_verse_address_release.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m57$ BEGIN
  IF to_regprocedure('public.release_verse_address_v1(bigint)') IS NOT NULL THEN RAISE EXCEPTION 'm57_precondition: release_verse_address_v1 exists'; END IF;
  IF to_regclass('public.idx_verses_slug_unique') IS NULL THEN RAISE EXCEPTION 'm57_precondition: the verses address index is missing'; END IF;
END $m57$;
CREATE FUNCTION public.release_verse_address_v1(p_verse_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v record;
  tomb text;
BEGIN
  SELECT x.verse_id, x.slug, x.status INTO v FROM public.verses x WHERE x.verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'verse_not_found' USING ERRCODE = 'P0002'; END IF;
  IF v.status IS DISTINCT FROM 'discarded' THEN
    RAISE EXCEPTION 'verse_address_release_refused' USING ERRCODE = 'P0001', DETAIL = 'status=' || coalesce(v.status, 'null');
  END IF;
  tomb := 'released--' || v.verse_id::text;
  IF v.slug = tomb OR v.slug LIKE (tomb || '-%') THEN
    RETURN jsonb_build_object('verseId', v.verse_id, 'released', false, 'previousSlug', v.slug, 'slug', v.slug);
  END IF;
  IF EXISTS (SELECT 1 FROM public.verses y WHERE y.slug = tomb) THEN
    tomb := tomb || '-' || substr(md5(clock_timestamp()::text || random()::text), 1, 8);
  END IF;
  UPDATE public.verses x SET slug = tomb WHERE x.verse_id = v.verse_id;
  RETURN jsonb_build_object('verseId', v.verse_id, 'released', true, 'previousSlug', v.slug, 'slug', tomb);
END $function$;
REVOKE ALL ON FUNCTION public.release_verse_address_v1(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_verse_address_v1(bigint) TO service_role;
DO $m57$ BEGIN
  IF to_regprocedure('public.release_verse_address_v1(bigint)') IS NULL THEN RAISE EXCEPTION 'm57_postcondition: release_verse_address_v1 missing'; END IF;
  IF has_function_privilege('anon', 'public.release_verse_address_v1(bigint)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.release_verse_address_v1(bigint)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.release_verse_address_v1(bigint)', 'EXECUTE') THEN
    RAISE EXCEPTION 'm57_postcondition: release_verse_address_v1 grants';
  END IF;
  RAISE NOTICE 'm57_ok';
END $m57$;
COMMIT;
