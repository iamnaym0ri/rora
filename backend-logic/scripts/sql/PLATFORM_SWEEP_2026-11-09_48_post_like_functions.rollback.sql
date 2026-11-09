-- Rollback of migration 48 (PLATFORM-SWEEP round 2.2.8). Drops the two functions only. A like either function inserted
-- is an ordinary rora_post_likes row and stays (to remove the carried ones, roll back migration 49 FIRST: its rollback
-- reads only the seed tables and needs neither function). After it, the API answers the seed-event like with
-- 503 seed_like_unavailable and a promotion skips the carry (logged); the post routes are unaffected.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.carry_seed_asset_likes_v1(uuid);
DROP FUNCTION IF EXISTS public.ensure_post_like_v1(bigint, bigint);
COMMIT;
