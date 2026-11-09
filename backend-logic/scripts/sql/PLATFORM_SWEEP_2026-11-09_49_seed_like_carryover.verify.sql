-- Post-apply check for migration 49 (read-only). Fails CLOSED. Checks, with counts only:
--   * the applied record is present;
--   * every carryable one-way seed like (asset already a post, person not hidden) is now a like on that post;
--   * no post carries two likes from one person (the existing unique constraints, re-checked).
-- Reports the number of likes that carry the migration's marker (dated at a first seed like).
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  n_missing bigint;
  n_marked bigint;
  n_dupes bigint;
BEGIN
  IF (coalesce(obj_description('public.carry_seed_asset_likes_v1(uuid)'::regprocedure, 'pg_proc'), '') LIKE '%migration_49_applied%') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_49_verify_not_applied';
  END IF;
  WITH carryable AS (
    SELECT a.promoted_post_id AS post_id, s.user_id::bigint AS user_id, min(e.created_at) AS liked_at
      FROM public.verse_seed_asset_events e
      JOIN public.verse_seed_assets a ON a.id = e.asset_id
      JOIN public.verse_sub_accounts s ON s.id = e.subaccount_id
     WHERE e.event_type = 'like' AND a.promoted_post_id IS NOT NULL AND s.user_id IS NOT NULL
     GROUP BY 1, 2
  )
  SELECT count(*) FILTER (WHERE l.post_id IS NULL AND public.account_is_hidden(c.user_id) IS NOT TRUE),
         count(*) FILTER (WHERE l.created_at = c.liked_at)
    INTO n_missing, n_marked
    FROM carryable c
    LEFT JOIN public.rora_post_likes l ON l.post_id = c.post_id AND l.user_id = c.user_id;
  SELECT count(*) INTO n_dupes FROM (SELECT 1 FROM public.rora_post_likes GROUP BY post_id, user_id HAVING count(*) > 1) d;
  IF (n_missing = 0) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_49_verify_missing_likes (%)', n_missing;
  END IF;
  IF (n_dupes = 0) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_49_verify_duplicate_likes (%)', n_dupes;
  END IF;
  RAISE NOTICE 'migration_49_verify_passed carried_likes_with_marker=%', n_marked;
END $$;
ROLLBACK;
