-- Migration 48 (PLATFORM-SWEEP round 2.2.8 "Pexels as posts"; owner decision 8 Nov 23:58Z; pre-approved; NOT sensitive):
-- two narrow functions over the EXISTING like table, for the curated (Pexels) posts. No table, column, constraint,
-- index, RLS or table-grant change; no existing row is read for anyone or rewritten by this file; no backfill.
--
--   ensure_post_like_v1(p_post_id, p_user_id) -> (liked, inserted)
--       Idempotent "like", never an unlike. The seed-event route (an older client that still holds a seed id and
--       sends its one-way like) lands here instead of toggle_like, so a double tap or a resend can never turn into an
--       unlike. INSERT ... ON CONFLICT (post_id, user_id) DO NOTHING: a concurrent second call waits on the first's
--       row and inserts nothing. When it inserts, the stored counter moves exactly as toggle_like moves it (+1, the
--       same UPDATE toggle_like runs on every like). Every count a client sees is counted from rora_post_likes rows
--       (verse_feed_candidates_v1, verse_post_detail_v1, post_counts_for_reader_v1), not from that column.
--
--   carry_seed_asset_likes_v1(p_asset_id) -> integer (likes inserted)
--       The one-way seed likes of ONE asset, carried onto the post that asset became (verse_seed_assets.
--       promoted_post_id): one like per person (verse_sub_accounts.user_id), dated at that person's FIRST seed like
--       (the carry marker the rollback of migration 49 uses), skipping an account that is hidden (pending deletion,
--       erased, restore-restricted or under eligibility review: account_is_hidden) and a person who already likes the
--       post. Nothing happens for an asset that is not a post yet. The asset row is locked FOR SHARE so a concurrent
--       promotion (promote_seed_asset_to_post takes FOR UPDATE) is ordered before or after, never interleaved. The
--       API calls it once, right after a promotion CREATES a post (lazy materialization); migration 49 calls it once
--       per already-promoted asset.
--
-- Both: SECURITY INVOKER (like toggle_like), search_path pinned, EXECUTE for service_role (the API) only; PUBLIC, anon
-- and authenticated have none. Locks: none beyond the catalog at apply time.
-- Runtime identity (D-066): no table is created; tests/pexelsAsPosts.pgproof.mjs calls both as service_role.
-- Verify: ..._48_post_like_functions.verify.sql. Rollback: ..._48_post_like_functions.rollback.sql (drops both
-- functions; no row is kept by them: likes they inserted are ordinary likes, removed only by migration 49's rollback).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.rora_post_likes') IS NULL OR to_regclass('public.rora_posts') IS NULL
     OR to_regclass('public.verse_seed_assets') IS NULL OR to_regclass('public.verse_seed_asset_events') IS NULL
     OR to_regclass('public.verse_sub_accounts') IS NULL OR to_regprocedure('public.account_is_hidden(bigint)') IS NULL THEN
    RAISE EXCEPTION 'migration_48_requires_existing_tables';
  END IF;
  IF to_regprocedure('public.ensure_post_like_v1(bigint, bigint)') IS NOT NULL
     OR to_regprocedure('public.carry_seed_asset_likes_v1(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'migration_48_already_applied';
  END IF;
END $$;

CREATE FUNCTION public.ensure_post_like_v1(p_post_id bigint, p_user_id bigint)
RETURNS TABLE (liked boolean, inserted boolean)
LANGUAGE plpgsql SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE
  v_inserted integer;
BEGIN
  IF p_post_id IS NULL OR p_user_id IS NULL OR p_post_id <= 0 OR p_user_id <= 0 THEN
    RAISE EXCEPTION 'ensure_post_like_invalid' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.rora_post_likes (post_id, user_id) VALUES (p_post_id, p_user_id)
    ON CONFLICT (post_id, user_id) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted = 1 THEN
    UPDATE public.rora_posts p SET like_count = coalesce(p.like_count, 0) + 1 WHERE p.id = p_post_id;
  END IF;
  RETURN QUERY SELECT true, v_inserted = 1;
END
$$;

CREATE FUNCTION public.carry_seed_asset_likes_v1(p_asset_id uuid)
RETURNS integer
LANGUAGE plpgsql SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE
  v_post bigint;
  v_n integer;
BEGIN
  IF p_asset_id IS NULL THEN
    RAISE EXCEPTION 'carry_seed_asset_likes_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT a.promoted_post_id INTO v_post FROM public.verse_seed_assets a WHERE a.id = p_asset_id FOR SHARE;
  IF v_post IS NULL THEN
    RETURN 0;
  END IF;
  WITH likers AS (
    SELECT s.user_id::bigint AS user_id, min(e.created_at) AS liked_at
      FROM public.verse_seed_asset_events e
      JOIN public.verse_sub_accounts s ON s.id = e.subaccount_id
     WHERE e.asset_id = p_asset_id
       AND e.event_type = 'like'
       AND s.user_id IS NOT NULL
     GROUP BY s.user_id
  ), ins AS (
    INSERT INTO public.rora_post_likes (post_id, user_id, created_at)
    SELECT v_post, l.user_id, l.liked_at
      FROM likers l
     WHERE public.account_is_hidden(l.user_id) IS NOT TRUE
    ON CONFLICT (post_id, user_id) DO NOTHING
    RETURNING 1
  )
  SELECT count(*)::integer INTO v_n FROM ins;
  IF v_n > 0 THEN
    UPDATE public.rora_posts p SET like_count = coalesce(p.like_count, 0) + v_n WHERE p.id = v_post;
  END IF;
  RETURN v_n;
END
$$;

REVOKE ALL ON FUNCTION public.ensure_post_like_v1(bigint, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ensure_post_like_v1(bigint, bigint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_post_like_v1(bigint, bigint) TO service_role;
REVOKE ALL ON FUNCTION public.carry_seed_asset_likes_v1(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.carry_seed_asset_likes_v1(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.carry_seed_asset_likes_v1(uuid) TO service_role;
COMMENT ON FUNCTION public.ensure_post_like_v1(bigint, bigint) IS
  'PLATFORM-SWEEP 2.2.8: idempotent like (never an unlike) for the seed-event route (API only).';
COMMENT ON FUNCTION public.carry_seed_asset_likes_v1(uuid) IS
  'PLATFORM-SWEEP 2.2.8: carries one seed asset''s one-way likes onto its post (API only; one like per person, dated at the first seed like).';

COMMIT;
