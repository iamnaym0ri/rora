-- Preserve the existing exact-set, owner-only Main deletion contract while
-- making its interaction removal and durable media trigger work atomic.
-- No existing data, table grants, RLS, audit or account-deletion semantics change.
BEGIN;
CREATE OR REPLACE FUNCTION public.delete_owned_main_content_v1(p_user_id bigint, p_post_ids bigint[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  ids bigint[];
  locked_ids bigint[];
  result jsonb;
  deleted_count integer;
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR p_post_ids IS NULL
     OR cardinality(p_post_ids) = 0 OR cardinality(p_post_ids) > 100 THEN
    RETURN NULL;
  END IF;
  SELECT array_agg(DISTINCT id ORDER BY id) INTO ids FROM unnest(p_post_ids) AS id WHERE id > 0;
  IF cardinality(ids) IS DISTINCT FROM cardinality(p_post_ids) THEN RETURN NULL; END IF;

  -- Lock in a stable order before changing dependent rows. A concurrent delete
  -- or ownership change must finish before the exact-set check can succeed.
  SELECT array_agg(id ORDER BY id) INTO locked_ids FROM (
    SELECT p.id FROM public.rora_posts p
    WHERE p.id = ANY(ids) AND p.user_id = p_user_id AND p.verse_type IS NULL
    ORDER BY p.id FOR UPDATE
  ) AS locked;
  IF locked_ids IS DISTINCT FROM ids THEN RETURN NULL; END IF;

  DELETE FROM public.saved_content
    WHERE content_id = ANY(ARRAY(SELECT id::text FROM unnest(ids) AS id))
      AND content_type IN ('main_post','main_tweet','post','tweet','verse_post','verse-post','verse_media');
  DELETE FROM public.rora_post_likes WHERE post_id = ANY(ids);
  DELETE FROM public.rora_comments WHERE post_id = ANY(ids);
  WITH deleted AS (
    DELETE FROM public.rora_posts
      WHERE id = ANY(ids) AND user_id = p_user_id AND verse_type IS NULL
      RETURNING id, post_type, metadata, media
  ) SELECT count(*)::integer, jsonb_agg(to_jsonb(deleted) ORDER BY array_position(p_post_ids, id))
      INTO deleted_count, result FROM deleted;
  IF deleted_count <> cardinality(ids) THEN
    RAISE EXCEPTION 'Main content delete count mismatch';
  END IF;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_owned_main_content_v1(bigint, bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_owned_main_content_v1(bigint, bigint[]) TO service_role;
-- Append within the lead's unapplied atomic Main deletion migration.
CREATE OR REPLACE FUNCTION public.save_main_content_v1(
  p_user_id bigint, p_post_id bigint, p_content_type text,
  p_title_snapshot text, p_media_snapshot jsonb, p_nav_target jsonb)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR p_post_id IS NULL OR p_post_id <= 0
    OR p_content_type IS NULL
    OR p_content_type NOT IN ('main_post','main_tweet','post','tweet','verse_post','verse-post','verse_media') THEN
    RETURN false;
  END IF;
  -- Compatible with another save; conflicts with author deletion's FOR UPDATE.
  -- If deletion wins, PostgreSQL rechecks the row after the lock wait.
  PERFORM p.id FROM public.rora_posts p
    WHERE p.id=p_post_id AND p.verse_type IS NULL FOR KEY SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.saved_content (
    user_id,content_id,content_type,source_verse_key,source_subaccount_id,
    title_snapshot,media_snapshot,author_username,author_pfp,nav_target)
  VALUES (
    p_user_id,p_post_id::text,p_content_type,NULL,NULL,
    p_title_snapshot,p_media_snapshot,NULL,NULL,p_nav_target);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
