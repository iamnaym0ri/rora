-- Migration 49 (PLATFORM-SWEEP round 2.2.8 "Pexels as posts"; owner decision 8 Nov 23:58Z "existing one-way seed likes
-- carry over (count and likedByMe stay right)"). SENSITIVE: it ADDS rows to an existing table (rora_post_likes) on
-- existing posts and moves their stored counter, in the name of the people who seed-liked. Listed separately for the
-- owner; nothing else in round 2.2.8 depends on it (without it, a carried like appears only when an asset is first
-- promoted from now on).
--
-- What it does, once: for every seed asset that is ALREADY a post (verse_seed_assets.promoted_post_id) and has at least
-- one one-way 'like' event, call carry_seed_asset_likes_v1 (migration 48): one like per person on that post, dated at
-- the person's first seed like, never for a hidden account, never a second like (ON CONFLICT DO NOTHING). Live sizes
-- (audit role, 8-9 Nov, counts only): verse_seed_asset_events 56 rows of ALL six kinds, every one created before
-- 2026-06-01; the like share is not countable by the audit role (event_type is not a listed column), so the receipt
-- reports the inserted count.
-- Known limit, disclosed: a person who seed-liked an image and later unliked the same image AS A POST gets the like
-- back; toggle_like keeps no record of an unlike, so it cannot be told apart.
--
-- Rows: INSERT into rora_post_likes only; UPDATE rora_posts.like_count (+n) on the touched posts, the same statement
-- toggle_like runs on every like (its triggers fire as they do for any like). No row is deleted or otherwise rewritten.
-- Locks: row locks on the touched assets (FOR SHARE) and posts; lock_timeout 5 s; one transaction (all or nothing).
-- Applied record: the function comment of carry_seed_asset_likes_v1 gains 'migration_49_applied'; a second run refuses.
-- Verify: ..._49_seed_like_carryover.verify.sql. Rollback: ..._49_seed_like_carryover.rollback.sql (removes exactly the
-- carried likes, by their marker, keeping any like the person made through the post routes; needs the release's
-- verified restore point named first, as a row delete).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regprocedure('public.carry_seed_asset_likes_v1(uuid)') IS NULL THEN
    RAISE EXCEPTION 'migration_49_requires_migration_48';
  END IF;
  IF coalesce(obj_description('public.carry_seed_asset_likes_v1(uuid)'::regprocedure, 'pg_proc'), '') LIKE '%migration_49_applied%' THEN
    RAISE EXCEPTION 'migration_49_already_applied';
  END IF;
END $$;

CREATE TEMP TABLE m49_carried ON COMMIT DROP AS
  SELECT a.id AS asset_id, public.carry_seed_asset_likes_v1(a.id) AS inserted
    FROM public.verse_seed_assets a
   WHERE a.promoted_post_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.verse_seed_asset_events e WHERE e.asset_id = a.id AND e.event_type = 'like')
   ORDER BY a.id;

DO $$
DECLARE
  n_assets integer;
  n_likes integer;
BEGIN
  SELECT count(*)::integer, coalesce(sum(inserted), 0)::integer INTO n_assets, n_likes FROM m49_carried;
  EXECUTE format('COMMENT ON FUNCTION public.carry_seed_asset_likes_v1(uuid) IS %L',
    'PLATFORM-SWEEP 2.2.8: carries one seed asset''s one-way likes onto its post (API only; one like per person, dated at '
    || 'the first seed like). migration_49_applied ' || to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    || ' assets=' || n_assets || ' likes=' || n_likes);
  RAISE NOTICE 'migration_49 assets=% likes_inserted=%', n_assets, n_likes;
END $$;

COMMIT;
