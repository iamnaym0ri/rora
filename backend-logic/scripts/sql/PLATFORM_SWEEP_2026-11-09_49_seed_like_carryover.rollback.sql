-- Rollback of migration 49 (PLATFORM-SWEEP round 2.2.8). A ROW DELETE: name the release's verified restore point first.
-- Removes exactly the carried likes: a like on a seed asset's post by a person who seed-liked that asset, dated EXACTLY
-- at that person's first seed like (the carry marker). A like the person made through the post routes carries its own
-- time and stays; a carried like the person has since removed is already gone. Like migration 49, it also covers a
-- like carried by a later lazy promotion (the API's call of carry_seed_asset_likes_v1): rolling back means "no seed
-- like carries over". The stored counter moves back by the number removed (never below 0), the inverse of the carry.
-- The applied record is cleared so migration 49 can run again. Locks first (rollbackLockFirst), then reads.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.rora_post_likes IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF to_regclass('public.rora_post_likes') IS NULL OR to_regclass('public.verse_seed_asset_events') IS NULL THEN
    RAISE EXCEPTION 'migration_49_rollback_requires_tables';
  END IF;
END $$;

WITH markers AS (
  SELECT a.promoted_post_id AS post_id, s.user_id::bigint AS user_id, min(e.created_at) AS liked_at
    FROM public.verse_seed_asset_events e
    JOIN public.verse_seed_assets a ON a.id = e.asset_id
    JOIN public.verse_sub_accounts s ON s.id = e.subaccount_id
   WHERE e.event_type = 'like' AND a.promoted_post_id IS NOT NULL AND s.user_id IS NOT NULL
   GROUP BY 1, 2
), removed AS (
  DELETE FROM public.rora_post_likes l
   USING markers m
   WHERE l.post_id = m.post_id AND l.user_id = m.user_id AND l.created_at = m.liked_at
  RETURNING l.post_id
), per_post AS (
  SELECT post_id, count(*)::bigint AS n FROM removed GROUP BY post_id
)
UPDATE public.rora_posts p
   SET like_count = greatest(coalesce(p.like_count, 0) - per_post.n, 0)
  FROM per_post
 WHERE p.id = per_post.post_id;

DO $$ BEGIN
  IF to_regprocedure('public.carry_seed_asset_likes_v1(uuid)') IS NOT NULL THEN
    COMMENT ON FUNCTION public.carry_seed_asset_likes_v1(uuid) IS
      'PLATFORM-SWEEP 2.2.8: carries one seed asset''s one-way likes onto its post (API only; one like per person, dated at the first seed like).';
  END IF;
END $$;
COMMIT;
