-- Release 2.2.19e, B4 (rewrites rows: the owner's explicit go first). Gives back the two addresses held by the
-- unfinished Verse rows found in B1.3, the only ones in production:
--   verse 315  provisioning  created 15 Nov 10:42:31Z  holds "ethereal"
--   verse 316  provisioning  created 15 Nov 10:47:59Z  holds an 8-character address
-- Both from the iPhone creations that failed after the row existed (media_is_being_removed on the owner persona), one
-- account (not 28, 30 or the brand account), no persona, no membership, invisible to everyone, owner included.
-- For each row, exactly what 2.2.19e's code does: the lifecycle authority's discard (status -> discarded, with its
-- owner audit entry, origin operator_cleanup, no actor), then release_verse_address_v1 (migration 57) and its audit
-- entry. Nothing is deleted; the rooms and recipe instances seeded for them stay with the discarded rows.
-- A row the owner's own Assemble has already reclaimed (discarded and released) is reported and left alone.
--   psql -v apply=0|1 -v ON_ERROR_STOP=1 -f b4-release-orphan-addresses.sql      (apply=0 rehearses and rolls back)
\if :{?apply}
\else
\set apply 0
\endif
BEGIN;
SET LOCAL lock_timeout = '5s';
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
\if :apply
COMMIT;
\else
ROLLBACK;
\endif
