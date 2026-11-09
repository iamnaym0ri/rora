-- Rollback of migration 50 (PLATFORM-SWEEP round 2.2.8). Drops the wrapper only; no row is kept by it (a post and its
-- carried likes are ordinary rows). Order: roll back 50 before 48 (the wrapper calls 48's carry). After it, the API
-- cannot make a NEW post from a seed asset (promotion errors and makes nothing; existing posts are untouched): it never
-- makes a post without its carry.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb);
COMMIT;
