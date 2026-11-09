-- Migration 50 (PLATFORM-SWEEP round 2.2.8; iMac #2308 PS-FUNC-API-779; pre-approved; NOT sensitive): a post made from a
-- seed asset and the carry of that asset's one-way seed likes commit TOGETHER.
--
-- In 7aff4fd2 the API called promote_seed_asset_to_post (its own transaction) and then carry_seed_asset_likes_v1 (a
-- second one). A carry that failed after the post committed was never tried again: every later call found the post
-- (created=false) and skipped the carry, so the earlier seed likers stayed unliked for good.
--
--   promote_seed_asset_with_likes_v1(<the promote arguments>) -> (post_id, created, carried)
--       Calls the LIVE promote_seed_asset_to_post unchanged (it locks the asset FOR UPDATE and answers an existing post
--       with created=false) and, ONLY when that call created the post, carry_seed_asset_likes_v1 (migration 48) in the
--       same transaction. If the carry raises, the whole call rolls back: no post, no link, no like. The next call (a
--       retry, the next first use, the 5-minute promoter) makes the post and carries again, until both succeed.
--       A carry therefore only ever runs on a post that did not exist a moment before, so no later unlike can be
--       undone by it (the carry never runs again on an existing post).
--   SECURITY INVOKER, search_path pinned, EXECUTE for service_role (the API) only. The promote function it calls keeps
--   its own SECURITY DEFINER and grants.
-- No table, column, constraint, index, RLS or table-grant change; no row touched at apply; no backfill.
-- Requires migration 48. Locks at apply: catalog only.
-- Runtime identity (D-066): no table is created; tests/pexelsAsPosts.pgproof.mjs calls it as service_role, including a
-- carry that fails inside it (nothing commits) and the retry that succeeds.
-- Verify: ..._50_seed_promotion_with_likes.verify.sql. Rollback: ..._50_seed_promotion_with_likes.rollback.sql (drops
-- the function; the API then cannot make a NEW post from a seed asset (the promotion answers an error and makes
-- nothing) until it is back: fail-closed, no post without its carry).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regprocedure('public.carry_seed_asset_likes_v1(uuid)') IS NULL THEN
    RAISE EXCEPTION 'migration_50_requires_migration_48';
  END IF;
  IF to_regprocedure('public.promote_seed_asset_to_post(uuid, bigint, bigint, text, text, jsonb, text[], jsonb)') IS NULL THEN
    RAISE EXCEPTION 'migration_50_requires_promote_seed_asset_to_post';
  END IF;
  IF to_regprocedure('public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'migration_50_already_applied';
  END IF;
END $$;

CREATE FUNCTION public.promote_seed_asset_with_likes_v1(
  p_asset_id uuid, p_user_id bigint, p_verse_subaccount_id bigint, p_verse_id text, p_caption text, p_media jsonb,
  p_hashtags text[], p_metadata jsonb)
RETURNS TABLE (post_id bigint, created boolean, carried integer)
LANGUAGE plpgsql SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE
  r record;
  v_carried integer := 0;
BEGIN
  SELECT p.post_id, p.created INTO r
    FROM public.promote_seed_asset_to_post(p_asset_id, p_user_id, p_verse_subaccount_id, p_verse_id, p_caption, p_media,
                                           p_hashtags, p_metadata) AS p
   LIMIT 1;
  IF r.post_id IS NULL THEN
    RAISE EXCEPTION 'promote_seed_asset_with_likes_no_post' USING ERRCODE = 'P0001';
  END IF;
  IF r.created IS TRUE THEN
    v_carried := public.carry_seed_asset_likes_v1(p_asset_id);
  END IF;
  RETURN QUERY SELECT r.post_id::bigint, r.created IS TRUE, v_carried;
END
$$;

REVOKE ALL ON FUNCTION public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb) TO service_role;
COMMENT ON FUNCTION public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb) IS
  'PLATFORM-SWEEP 2.2.8: makes a seed asset''s post and carries its one-way seed likes in ONE transaction (API only).';

COMMIT;
