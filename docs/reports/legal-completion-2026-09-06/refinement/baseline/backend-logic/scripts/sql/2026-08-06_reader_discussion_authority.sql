-- Reader discussion adapter over the canonical rora_comments store.
--
-- The write function binds the authenticated server actor to the active
-- Verse-scoped membership/subaccount, enforces the immutable per-work
-- discussion flag and two-level nesting, and updates the existing post count
-- in one transaction. The preview function prevents archive N+1 reads.
-- Author and test only in this workstream. Do not apply to a shared database.

BEGIN;

CREATE OR REPLACE FUNCTION public.create_reader_comment_v1(
  p_verse_id bigint,
  p_work_id bigint,
  p_actor_user_id bigint,
  p_text text,
  p_parent_comment_id bigint DEFAULT NULL
)
RETURNS public.rora_comments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_membership public.verse_memberships%ROWTYPE;
  v_post public.rora_posts%ROWTYPE;
  v_parent public.rora_comments%ROWTYPE;
  v_comment public.rora_comments%ROWTYPE;
BEGIN
  IF p_verse_id IS NULL OR p_verse_id <= 0 OR p_work_id IS NULL OR p_work_id <= 0
     OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR COALESCE(length(btrim(p_text)), 0) = 0 OR length(p_text) > 2000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid Reader comment';
  END IF;
  SELECT * INTO v_membership FROM public.verse_memberships
   WHERE verse_id = p_verse_id AND user_id = p_actor_user_id
     AND status = 'active' AND subaccount_id IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Reader work not found'; END IF;
  PERFORM 1 FROM public.verse_sub_accounts
   WHERE id = v_membership.subaccount_id AND user_id = p_actor_user_id
     AND verse_id = p_verse_id AND deactivated_at IS NULL AND purged_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Reader work not found'; END IF;
  SELECT * INTO v_post FROM public.rora_posts
   WHERE id = p_work_id AND verse_id = p_verse_id::text
     AND metadata->'reader'->>'kind' = 'work'
     AND NOT (metadata->'reader' ? 'archivedAt')
   FOR UPDATE;
  IF NOT FOUND OR COALESCE((v_post.metadata->'reader'->>'discussionEnabled')::boolean, false) = false
     OR COALESCE((v_post.metadata->>'allowComments')::boolean, true) = false
  THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Reader discussion not found';
  END IF;
  IF p_parent_comment_id IS NOT NULL THEN
    SELECT * INTO v_parent FROM public.rora_comments
     WHERE id = p_parent_comment_id AND post_id = p_work_id;
    IF NOT FOUND OR v_parent.parent_comment_id IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid Reader reply target';
    END IF;
  END IF;
  INSERT INTO public.rora_comments(post_id,parent_comment_id,user_id,text,verse_subaccount_id)
  VALUES (p_work_id,p_parent_comment_id,p_actor_user_id,btrim(p_text),v_membership.subaccount_id)
  RETURNING * INTO v_comment;
  IF p_parent_comment_id IS NULL THEN
    UPDATE public.rora_posts SET comment_count = COALESCE(comment_count, 0) + 1 WHERE id = p_work_id;
  END IF;
  RETURN v_comment;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reader_discussion_previews_v1(
  p_verse_id bigint,
  p_work_ids bigint[]
)
RETURNS TABLE(post_id bigint, total_count bigint, comments jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT p.id,
         (SELECT count(*) FROM public.rora_comments all_c WHERE all_c.post_id = p.id),
         COALESCE((
           SELECT jsonb_agg(to_jsonb(recent_c) ORDER BY recent_c.created_at DESC, recent_c.id DESC)
             FROM (
               SELECT c.id,c.post_id,c.parent_comment_id,c.user_id,c.text,c.created_at,c.verse_subaccount_id
                 FROM public.rora_comments c
                WHERE c.post_id = p.id
                ORDER BY c.created_at DESC,c.id DESC
                LIMIT 2
             ) recent_c
         ), '[]'::jsonb)
    FROM public.rora_posts p
   WHERE p.id = ANY(COALESCE(p_work_ids, ARRAY[]::bigint[]))
     AND p.verse_id = p_verse_id::text
     AND p.metadata->'reader'->>'kind' = 'work'
     AND NOT (p.metadata->'reader' ? 'archivedAt');
$function$;

REVOKE ALL ON FUNCTION public.create_reader_comment_v1(bigint,bigint,bigint,text,bigint)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reader_discussion_previews_v1(bigint,bigint[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_reader_comment_v1(bigint,bigint,bigint,text,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.reader_discussion_previews_v1(bigint,bigint[]) TO service_role;
COMMENT ON FUNCTION public.create_reader_comment_v1(bigint,bigint,bigint,text,bigint)
  IS 'Reader semantic comment adapter over rora_comments with exact Verse identity and bounded nesting.';
COMMENT ON FUNCTION public.reader_discussion_previews_v1(bigint,bigint[])
  IS 'Batched Reader discussion totals and two latest canonical comments per work.';

NOTIFY pgrst, 'reload schema';
COMMIT;
