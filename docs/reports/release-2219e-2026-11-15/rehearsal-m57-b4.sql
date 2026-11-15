\set ON_ERROR_STOP 1
BEGIN;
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
-- ===== B4 (rehearsal inside the same transaction) =====
CREATE TEMP TABLE b4_rows ON COMMIT DROP AS
  SELECT v.verse_id, v.slug AS held_slug, v.status AS before_status, v.owner_user_id, v.created_at, v.is_predefined
    FROM public.verses v WHERE v.verse_id IN (315, 316) ORDER BY v.verse_id FOR UPDATE;
DO $b4$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM b4_rows;
  IF n <> 2 THEN RAISE EXCEPTION 'b4_expected_two_rows (%)', n; END IF;
  IF to_regprocedure('public.release_verse_address_v1(bigint)') IS NULL THEN RAISE EXCEPTION 'b4_migration_57_missing'; END IF;
  IF EXISTS (SELECT 1 FROM b4_rows WHERE owner_user_id IS NULL OR owner_user_id IN (28, 30) OR is_predefined) THEN RAISE EXCEPTION 'b4_unexpected_owner'; END IF;
  IF (SELECT count(DISTINCT owner_user_id) FROM b4_rows) <> 1 THEN RAISE EXCEPTION 'b4_expected_one_owner'; END IF;
  IF EXISTS (SELECT 1 FROM b4_rows WHERE created_at > clock_timestamp() - interval '10 minutes' OR created_at < timestamptz '2026-11-15 10:40Z' OR created_at > timestamptz '2026-11-15 10:50Z') THEN
    RAISE EXCEPTION 'b4_unexpected_age';
  END IF;
  IF EXISTS (SELECT 1 FROM b4_rows WHERE NOT (before_status IN ('provisioning', 'failed') OR (before_status = 'discarded'))) THEN
    RAISE EXCEPTION 'b4_unexpected_status';
  END IF;
  IF EXISTS (SELECT 1 FROM public.verse_sub_accounts s WHERE s.verse_id IN (315, 316))
     OR EXISTS (SELECT 1 FROM public.verse_memberships m WHERE m.verse_id IN (315, 316)) THEN
    RAISE EXCEPTION 'b4_rows_have_people';
  END IF;
END $b4$;
-- 1. Discard, as the lifecycle authority writes it (status only), with its audit entry.
CREATE TEMP TABLE b4_discarded ON COMMIT DROP AS
  WITH d AS (
    UPDATE public.verses v SET status = 'discarded' FROM b4_rows r
     WHERE v.verse_id = r.verse_id AND v.status IN ('provisioning', 'failed') RETURNING v.verse_id
  ) SELECT verse_id FROM d;
INSERT INTO public.verse_owner_audit_events (verse_id, actor_user_id, action_type, target_type, target_id, summary, before_state, after_state, metadata)
  SELECT r.verse_id, NULL, 'owner.lifecycle.discarded', 'verse', r.verse_id::text,
         'Verse discarded (operator_cleanup) — ' || r.held_slug,
         jsonb_build_object('status', r.before_status), jsonb_build_object('status', 'discarded'),
         jsonb_build_object('slug', r.held_slug, 'template_key', 'aesthetic_club', 'origin', 'operator_cleanup',
                            'detail', 'release 2.2.19e B4: unfinished row from a creation that failed after the row existed')
    FROM b4_rows r JOIN b4_discarded d USING (verse_id);
-- 2. Release through migration 57, with its audit entry (Rora's own bookkeeping, no actor).
CREATE TEMP TABLE b4_released ON COMMIT DROP AS
  SELECT r.verse_id, public.release_verse_address_v1(r.verse_id) AS result FROM b4_rows r ORDER BY r.verse_id;
INSERT INTO public.verse_owner_audit_events (verse_id, actor_user_id, action_type, target_type, target_id, summary, before_state, after_state, metadata)
  SELECT x.verse_id, NULL, 'owner.lifecycle.address_released', 'verse', x.verse_id::text,
         'Address released — ' || (x.result->>'previousSlug'),
         jsonb_build_object('slug', x.result->>'previousSlug'), jsonb_build_object('slug', x.result->>'slug'),
         jsonb_build_object('reason', 'release 2.2.19e B4')
    FROM b4_released x WHERE (x.result->>'released')::boolean;
-- 3. Report (no address printed but the named one; no owner id).
SELECT r.verse_id, r.before_status, v.status AS after_status,
       CASE WHEN r.held_slug IN ('ethereal', '3ethereal') THEN r.held_slug ELSE '<' || length(r.held_slug) || ' chars>' END AS address_held,
       (v.slug LIKE 'released--%') AS address_released, (x.result->>'released')::boolean AS released_now,
       NOT EXISTS (SELECT 1 FROM public.verses y WHERE y.slug = r.held_slug) AS address_free_now
  FROM b4_rows r JOIN public.verses v USING (verse_id) JOIN b4_released x USING (verse_id) ORDER BY r.verse_id;
SELECT count(*) FILTER (WHERE action_type = 'owner.lifecycle.discarded') AS discard_audits,
       count(*) FILTER (WHERE action_type = 'owner.lifecycle.address_released') AS release_audits
  FROM public.verse_owner_audit_events WHERE verse_id IN (315, 316);
SELECT status, count(*) FROM public.verses GROUP BY status ORDER BY status;
ROLLBACK;
SELECT to_regprocedure('public.release_verse_address_v1(bigint)') IS NULL AS migration_rolled_back, (SELECT string_agg(verse_id || ':' || status || ':' || (slug LIKE 'released--%'), ',' ORDER BY verse_id) FROM public.verses WHERE verse_id IN (315,316)) AS rows_after;
